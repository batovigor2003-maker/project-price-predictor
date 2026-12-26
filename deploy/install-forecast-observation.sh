#!/usr/bin/env bash
set -Eeuo pipefail

if [[ $EUID != 0 ]]; then
  printf 'Run this installer as root.\n' >&2
  exit 1
fi

source_dir=$(cd "$(dirname "$0")/nginx" && pwd)
nginx_dir=/etc/nginx
site="$nginx_dir/sites-available/checkbilet.conf"
http_config=checkbilet-forecast-observation.conf
server_config="$nginx_dir/checkbilet-forecast-observation.conf"
privacy_config="$nginx_dir/checkbilet-privacy.conf"

exec 9>/run/lock/checkbilet-forecast-observation.lock
flock -w 30 9
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT

python3 - "$nginx_dir" "$source_dir" "$stage" "$site" "$http_config" "$server_config" <<'PY'
from pathlib import Path
import sys

nginx, source, stage, site = map(Path, sys.argv[1:5])
http_name, server_path = sys.argv[5:]
include = f"    include {server_path};\n"
app = "    server_name app.checkbilet.ru;\n"
proxy = "    location / {\n        proxy_pass http://127.0.0.1:3100;\n"
site_text = site.read_text()
if site_text.count(app + proxy) == 1 and include not in site_text:
    site_text = site_text.replace(app + proxy, app + include + proxy, 1)
elif site_text.count(app + include + proxy) != 1 or site_text.count(include) != 1:
    raise SystemExit("Unexpected Checkbilet application virtual host")

(staged_server := stage / "forecast-observation-server.conf").write_bytes(
    (source / "forecast-observation-server.conf").read_bytes()
)
privacy = "    include /etc/nginx/checkbilet-privacy.conf;\n"
landing = "    root /var/www/checkbilet-landing/current;\n"
if site_text.count(landing) != 1:
    raise SystemExit("Unexpected Checkbilet landing configuration")
if privacy not in site_text:
    site_text = site_text.replace(landing, landing + privacy, 1)
elif site_text.count(landing + privacy) != 1 or site_text.count(privacy) != 1:
    raise SystemExit("Unexpected Checkbilet privacy configuration")
(stage / "checkbilet.conf").write_text(site_text)
staged_privacy = stage / "privacy.conf"
staged_privacy.write_bytes((source / "privacy.conf").read_bytes())
staged_server.write_text(staged_server.read_text().replace("/etc/nginx/checkbilet-privacy.conf", str(staged_privacy)))

main_config = (nginx / "nginx.conf").read_text()
for folder, pattern, replaced in [
    ("conf.d", "*.conf", http_name),
    ("sites-enabled", "*", site.name),
]:
    original_dir = nginx / folder
    staged_dir = stage / folder
    staged_dir.mkdir()
    directive = f"include {original_dir}/{pattern};"
    if main_config.count(directive) != 1:
        raise SystemExit(f"Expected Nginx include: {directive}")
    main_config = main_config.replace(directive, f"include {staged_dir}/{pattern};", 1)
    for entry in original_dir.glob(pattern):
        if entry.name != replaced:
            (staged_dir / entry.name).symlink_to(entry.resolve(strict=True))

(stage / "conf.d" / http_name).write_bytes((source / "forecast-observation-http.conf").read_bytes())
(stage / "sites-enabled" / site.name).write_text(site_text.replace(include, f"    include {staged_server};\n").replace(privacy, f"    include {staged_privacy};\n"))
(stage / "nginx.conf").write_text(main_config)
PY

nginx -t -c "$stage/nginx.conf"
install -m 644 "$source_dir/forecast-observation-http.conf" "$nginx_dir/conf.d/$http_config"
install -m 644 "$source_dir/privacy.conf" "$privacy_config"
install -m 644 "$source_dir/forecast-observation-server.conf" "$server_config"
install -m 644 "$stage/checkbilet.conf" "$site"
nginx -t
systemctl reload nginx
