#!/usr/bin/env bash
set -Eeuo pipefail

[[ $EUID == 0 ]]
config=/etc/nginx/sites-available/checkbilet.conf
python3 - "$config" <<'NGINX'
from pathlib import Path
import sys

path = Path(sys.argv[1])
config = path.read_text()
old = """    server_name checkbilet.ru;
    root /var/www/checkbilet-landing/current;
    include /etc/nginx/checkbilet-privacy.conf;
    location / { try_files $uri $uri/ =404; }"""
new = old.replace("    location / { try_files $uri $uri/ =404; }", """    location = /release-sha.txt { try_files $uri =404; }
    location / { return 302 https://app.checkbilet.ru/; }""")
if config.count(old) == 1:
    path.write_text(config.replace(old, new))
elif config.count(new) != 1:
    raise SystemExit("Unexpected Checkbilet landing configuration")
NGINX
nginx -t
systemctl reload nginx

redirect=$(curl -fsS --max-time 10 --output /dev/null --write-out '%{http_code} %{redirect_url}' https://checkbilet.ru/)
test "$redirect" = '302 https://app.checkbilet.ru/'
curl -fsS --max-time 10 https://app.checkbilet.ru/health
