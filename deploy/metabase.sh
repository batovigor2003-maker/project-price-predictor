#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
project="$HOME/checkbilet-deploy"
release=$(cd "$(dirname "$0")" && pwd)
export APP_IMAGE="ghcr.io/batovigor2003-maker/project-price-predictor:$(head -n1 "$project/successful-releases")"
compose=(docker compose -p prod --project-directory "$project" --env-file "$project/.env" -f "$release/compose.yaml" --profile analytics)
exec 9>"$project/release.lock"
flock -w 120 9
if [[ ${1:-} == stop ]]; then
  "${compose[@]}" stop metabase
  exit
fi
[[ ${1:-} == start ]]
if (( $(awk '/MemTotal/ {print $2}' /proc/meminfo) < 3500000 )); then
  echo "Metabase requires a server with at least 4 GB RAM." >&2
  exit 1
fi
for variable in METABASE_PASSWORD METABASE_ENCRYPTION_KEY METABASE_SESSION_KEY ANALYTICS_PASSWORD; do
  grep -Eq "^$variable=[a-f0-9]{64}$" "$project/.env"
done
psql=("${compose[@]}" exec -T postgres psql -X -v ON_ERROR_STOP=1 -U checkbilet -d checkbilet)
"${psql[@]}" <<'SQL'
SELECT 'CREATE ROLE metabase LOGIN' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname='metabase') \gexec
SELECT 'CREATE ROLE analytics_reader LOGIN' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname='analytics_reader') \gexec
SELECT 'CREATE DATABASE metabase OWNER metabase' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname='metabase') \gexec
GRANT SELECT ON public.price_checks, public.api_calls TO analytics_reader;
ALTER ROLE analytics_reader SET default_transaction_read_only = on;
SQL
for role in metabase analytics_reader; do
  variable=METABASE_PASSWORD
  if [[ $role == analytics_reader ]]; then variable=ANALYTICS_PASSWORD; fi
  password=$(sed -n "s/^$variable=//p" "$project/.env")
  [[ $password =~ ^[a-f0-9]{64}$ ]]
  printf '%s\n%s\n' "$password" "$password" | "${psql[@]}" -c "\\password $role"
  unset password
done
"${compose[@]}" up -d --no-deps metabase
deadline=$((SECONDS + 240))
until curl -fs --max-time 4 http://127.0.0.1:3200/api/health; do
  if (( SECONDS >= deadline )); then
    "${compose[@]}" logs --tail 12 metabase >&2
    "${compose[@]}" stop metabase
    exit 1
  fi
  sleep 4
done
printf '\n'
if [[ ${2:-} == setup ]]; then
  read -rp "Metabase administrator email: " email
  read -rsp "New Metabase administrator password: " admin
  printf '\n'
  [[ -n $email && ${#admin} -ge 10 ]]
  ANALYTICS_PASSWORD=$(sed -n "s/^ANALYTICS_PASSWORD=//p" "$project/.env")
  export ANALYTICS_PASSWORD
  printf '%s\n%s\n' "$email" "$admin" | "${compose[@]}" run --rm --no-deps -T -e ANALYTICS_PASSWORD app node -e '
    const rl = require("node:readline").createInterface({input:process.stdin});
    const lines=[];
    rl.on("line",line=>lines.push(line));
    rl.on("close",async()=>{
      const [email,password]=lines;
      const base="http://metabase:3000/api/";
      const settings=await (await fetch(base+"session/properties")).json();
      const post=async(path,body,id)=>{
        const headers={"Content-Type":"application/json"};
        if(id) headers["X-Metabase-Session"]=id;
        const response=await fetch(base+path,{method:"POST",headers,body:JSON.stringify(body)});
        if(!response.ok) throw new Error(path+" failed: "+response.status);
        return response.json();
      };
      const token=settings["setup-token"] ?? settings.setup_token;
      const session=token ? await post("setup",{token,
        prefs:{site_name:"Checkbilet",site_locale:"ru"},
        user:{first_name:"Checkbilet",last_name:"Admin",email,password}
      }) : await post("session",{username:email,password});
      const databases=await fetch(base+"database",{headers:{"X-Metabase-Session":session.id}});
      const existing=(await databases.json()).data.find(db=>db.name==="Checkbilet");
      const db=existing ?? await post("database",{
        name:"Checkbilet",engine:"postgres",details:{
          host:"postgres",port:5432,dbname:"checkbilet",user:"analytics_reader",
          password:process.env.ANALYTICS_PASSWORD,ssl:false
        }
      },session.id);
      const query=await post("dataset",{database:db.id,type:"native",native:{
        query:"select (select count(*) from price_checks), (select count(*) from api_calls)"
      }},session.id);
      if(query.status!=="completed")throw new Error("Analytics query failed");
      console.log("Price checks and API calls:",query.data.rows[0]);
      console.log("Metabase connected to Checkbilet");
    });
  '
fi
