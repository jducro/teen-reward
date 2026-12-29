#!/usr/bin/env bash
#
# Checks a built image the way Home Assistant uses it: options in /data, restart, cold backup, restore.
# No network access and no UniFi settings, so it cannot reach a real controller.
#
#   home-assistant/test.sh teen-reward-home-assistant:test

set -Eeuo pipefail

IMAGE=${1:?Usage: test.sh IMAGE}
NAME=teen-reward-ha-test-$$
WORK=$(mktemp -d)
HOST=teen.example.com
PASSWORD=$(head -c 32 /dev/urandom | shasum -a 256 | cut -c1-24)

clean() {
    local code=$?
    if [[ $code != 0 ]]; then docker logs --tail 40 "$NAME" 2>&1 || true; fi
    docker rm -f "$NAME" >/dev/null 2>&1 || true
    docker volume rm "$NAME-a" "$NAME-b" "$NAME-config" >/dev/null 2>&1 || true
    rm -rf "$WORK"
    exit "$code"
}
trap clean EXIT

pass() { printf 'ok    %s\n' "$*"; }
die() { printf 'FAIL  %s\n' "$*" >&2; exit 1; }
same() { [[ $2 == "$3" ]] || die "$1: expected '$2', got '$3'"; pass "$1"; }
inside() { docker exec "$NAME" "$@"; }
query() { inside mariadb --defaults-file=/etc/teen-reward/mariadb.cnf -N teen_reward -e "$1"; }
request() { inside curl -sk -m 20 --resolve "$HOST:443:127.0.0.1" --resolve "$HOST:80:127.0.0.1" "$@"; }
status() { request -o /dev/null -w '%{http_code}' "$@"; }

options() { # volume, JSON
    docker run --rm -i --network none -v "$1:/data" --entrypoint /bin/sh "$IMAGE" -c 'cat > /data/options.json' <<< "$2"
}
start() { # volume
    docker rm -f "$NAME" >/dev/null 2>&1 || true
    docker run -d --init --name "$NAME" --network none -e TZ=Europe/Paris -v "$1:/data" \
        -v "$NAME-config:/config" "$IMAGE" >/dev/null
    for _ in {1..60}; do
        if [[ $(docker logs "$NAME" 2>&1) == *'Ready at'* ]] && [[ $(status "https://$HOST/up") == 200 ]]; then return; fi
        [[ $(docker inspect -f '{{.State.Running}}' "$NAME") == true ]] || die "the container stopped"
        sleep 1
    done
    die "the app did not start"
}
stop() {
    docker stop -t 60 "$NAME" >/dev/null
    same "$1" 0 "$(docker inspect -f '{{.State.ExitCode}}' "$NAME")"
}
post() { # path, JSON: with the session and CSRF token of a browser
    inside bash -c '
        site="https://$1"; curl=(curl -sk -m 20 --resolve "$1:443:127.0.0.1" -b /tmp/jar -c /tmp/jar)
        "${curl[@]}" -o /dev/null "$site/login"
        token=$(awk "\$6 == \"XSRF-TOKEN\" {print \$7}" /tmp/jar | sed "s/%3D/=/g; s/%2B/+/g; s/%2F/\//g")
        "${curl[@]}" -o /dev/null -w "%{http_code}" -H "X-XSRF-TOKEN: $token" -H "Accept: application/json" \
            -H "Content-Type: application/json" -d "$3" "$site$2"' _ "$HOST" "$1" "$2"
}

TRIAL="{\"public_url\":\"https://$HOST/\",\"certificate\":\"internal\",\"scheduled_tasks\":false}"

# Kept in variables: the old Bash of macOS damages JSON nested in "$(...)".
REGISTER="{\"name\":\"Parent\",\"email\":\"parent@example.com\",\"password\":\"$PASSWORD\",\"password_confirmation\":\"$PASSWORD\",\"role\":\"parent\"}"
LOGIN="{\"email\":\"parent@example.com\",\"password\":\"$PASSWORD\"}"

echo "# First start"
options "$NAME-a" "$TRIAL"
start "$NAME-a"
same "login page over HTTPS" 200 "$(status "https://$HOST/login")"
same "first parent account" 201 "$(post /api/register "$REGISTER")"
same "signed-in session" 200 "$(inside curl -sk -b /tmp/jar --resolve "$HOST:443:127.0.0.1" -H 'Accept: application/json' -o /dev/null -w '%{http_code}' "https://$HOST/api/claims")"
same "health check" 200 "$(inside curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8080/up)"

echo "# UniFi portal and network"
same "portal redirect" "302 https://$HOST/guest/s/default/?id=aa" \
    "$(inside curl -s -o /dev/null -w '%{http_code} %{redirect_url}' 'http://127.0.0.1/guest/s/default/?id=aa')"
same "nothing else on port 80" 404 "$(inside curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1/login)"
same "UniFi is not configured" "" "$(inside php -r '$c = require "/var/www/html/bootstrap/cache/config.php"; echo $c["services"]["unifi"]["host"];')"
same "ban task off" 1 "$(docker logs "$NAME" 2>&1 | grep -c 'The ban task is off')"

echo "# Secrets and accounts"
# Laravel also sets the owner's execute bit, which is harmless here.
same "configuration closed to others" "700 www-data" "$(inside stat -c '%a %U' /var/www/html/bootstrap/cache/config.php)"
same "app key closed to others" 600 "$(inside stat -c %a /data/app_key)"
same "no database port" 0 "$(inside sh -c 'cat /proc/net/tcp /proc/net/tcp6 | grep -c ":0CEA "' || true)"
same "only PHP's parent process runs as root" "" \
    "$(inside sh -c 'for p in /proc/[0-9]*; do [ "$(awk "/^Uid:/ {print \$2}" $p/status 2>/dev/null)" = 0 ] && cat $p/comm; done' | grep -E '^(caddy|mariadbd)$' || true)"

echo "# Restart"
key=$(inside sha256sum /data/app_key)
stop "clean stop"
start "$NAME-a"
same "account kept" 1 "$(query 'SELECT COUNT(*) FROM users')"
same "app key kept" "$key" "$(inside sha256sum /data/app_key)"
same "no database repair after a stop" 0 "$(docker logs "$NAME" 2>&1 | grep -ci 'crash recovery' || true)"

echo "# Cold backup, restored on another machine"
stop "clean stop before the backup"
docker run --rm --network none -v "$NAME-a:/data:ro" --entrypoint tar "$IMAGE" -C /data -cf - . > "$WORK/backup.tar"
docker run --rm -i --network none -v "$NAME-b:/data" --entrypoint tar "$IMAGE" -C /data -xpf - < "$WORK/backup.tar"
start "$NAME-b"
same "account restored" parent@example.com "$(query 'SELECT email FROM users')"
same "password still works" 200 "$(post /api/login "$LOGIN")"

echo "# A service dies"
inside sh -c 'kill -9 "$(cat /run/teen-reward/mariadb.pid)"'
for _ in {1..20}; do [[ $(docker inspect -f '{{.State.Running}}' "$NAME") == false ]] && break; sleep 1; done
same "the container stops with an error" "false 1" "$(docker inspect -f '{{.State.Running}} {{.State.ExitCode}}' "$NAME")"
start "$NAME-b"
same "account kept after a crash" 1 "$(query 'SELECT COUNT(*) FROM users')"

echo "# Ban task on"
stop "clean stop"
options "$NAME-b" "${TRIAL/false/true}"
start "$NAME-b"
same "ban task on" 1 "$(docker logs "$NAME" 2>&1 | grep -c 'The ban task runs every minute')"
same "ban command" 0 "$(inside setpriv --reuid=www-data --regid=www-data --init-groups php artisan schedule:run --quiet >/dev/null 2>&1; echo $?)"

echo "# Import of a production backup"
# The same content as scripts/backup.sh, made from fictitious data that this start must bring back.
query "INSERT INTO rewards (name, points_cost, type, created_at, updated_at) VALUES ('Été à la plage 🏖️', 50, 'physical', NOW(), NOW())"
backup="$WORK/backup"
mkdir "$backup"
OLD_KEY="base64:$(head -c 32 /dev/urandom | base64)"
printf 'APP_NAME=Old\nAPP_KEY=%s\nUNIFI_HOST=https://unifi.invalid\n' "$OLD_KEY" > "$backup/production.env"
inside mariadb-dump --defaults-file=/etc/teen-reward/mariadb.cnf --single-transaction --quick --routines --triggers \
    --events --hex-blob teen_reward | gzip > "$backup/database.sql.gz"
for table in $(query 'SHOW TABLES'); do printf '%s\t%s\n' "$table" "$(query "SELECT COUNT(*) FROM \`$table\`")"; done \
    > "$backup/row-counts-before.tsv"
cp "$backup/row-counts-before.tsv" "$backup/row-counts-after.tsv"
# Files kept by the app, plus some that only make sense on the old server.
files="$WORK/files"
mkdir -p "$files/app/private/proofs" "$files/app/public" "$files/framework/sessions" "$files/logs"
echo 'imported proof' > "$files/app/private/proofs/Été 1.txt"
echo 'imported avatar' > "$files/app/public/avatar.txt"
echo old > "$files/framework/sessions/old-session"
echo old > "$files/logs/laravel.log"
chmod 600 "$files/app/public/avatar.txt"
pack_files() { COPYFILE_DISABLE=1 tar -C "$files" -czf "$1/app-storage.tar.gz" .; }
pack_files "$backup"
pack() { # folder: writes import.tar the way backup.sh does
    (cd "$1" && rm -f SHA256SUMS && shasum -a 256 -- * > "$WORK/SHA256SUMS" && mv "$WORK/SHA256SUMS" .)
    send "$1"
}
send() { COPYFILE_DISABLE=1 tar -C "$1" -cf - . | on_config 'cat > /config/import.tar'; }
on_config() { docker run --rm -i --network none -v "$NAME-config:/config" --entrypoint /bin/sh "$IMAGE" -c "$1"; }
refused() { # description, expected message
    local output code=0
    docker rm -f "$NAME" >/dev/null
    output=$(docker run --init --name "$NAME" --network none -v "$NAME-b:/data" -v "$NAME-config:/config" "$IMAGE" 2>&1) || code=$?
    [[ $code == 1 && $output == *"nothing was changed: $2"* ]] || die "$1: exit code $code, $output"
    pass "$1"
}

query "DELETE FROM rewards; UPDATE users SET name = 'Trial'"
inside setpriv --reuid=www-data --regid=www-data --init-groups sh -c 'echo trial > /data/storage/app/private/trial.txt'
key=$(inside sha256sum /data/app_key)
stop "clean stop"

cp -R "$backup" "$WORK/bad"
pack "$WORK/bad"
echo x >> "$WORK/bad/production.env"
send "$WORK/bad"
refused "damaged backup" "a checksum does not match"
sed -i.old $'s/^users\t.*/users\t99/' "$WORK/bad/row-counts-before.tsv" && rm "$WORK/bad/row-counts-before.tsv.old"
cp "$WORK/bad/row-counts-before.tsv" "$WORK/bad/row-counts-after.tsv"
pack "$WORK/bad"
refused "missing rows" "table users has 1 rows instead of 99"
gzip -dc "$backup/database.sql.gz" | head -c 3000 | gzip > "$WORK/bad/database.sql.gz"
pack "$WORK/bad"
refused "truncated export" ""
cp "$backup/database.sql.gz" "$backup"/row-counts-*.tsv "$WORK/bad/"
head -c 60 "$backup/app-storage.tar.gz" > "$WORK/bad/app-storage.tar.gz"
pack "$WORK/bad"
refused "truncated files" "the application files cannot be read"
ln -s /data/options.json "$files/app/public/link"
pack_files "$WORK/bad"
rm "$files/app/public/link"
pack "$WORK/bad"
refused "link among the files" "the application files contain a link"
rm "$WORK/bad/app-storage.tar.gz"
pack "$WORK/bad"
refused "backup without files" "it is not a complete decrypted backup"
echo hello | on_config 'cat > /config/import.tar'
refused "not a backup" "it is not a complete decrypted backup"
on_config 'rm /config/import.tar'
start "$NAME-b"
same "current data untouched" Trial "$(query 'SELECT name FROM users')"
same "current files untouched" trial "$(inside cat /data/storage/app/private/trial.txt)"
same "app key untouched" "$key" "$(inside sha256sum /data/app_key)"
stop "clean stop"

pack "$backup"
start "$NAME-b"
same "account imported" Parent "$(query 'SELECT name FROM users')"
same "accents and emoji imported" 'Été à la plage 🏖️' "$(query 'SELECT name FROM rewards')"
same "private file imported" "imported proof" "$(inside cat '/data/storage/app/private/proofs/Été 1.txt')"
same "public file imported" "imported avatar" "$(inside cat /data/storage/app/public/avatar.txt)"
same "file owner and rights" "www-data:www-data 644" "$(inside stat -c '%U:%G %a' /data/storage/app/public/avatar.txt)"
same "folder owner and rights" "www-data:www-data 755" "$(inside stat -c '%U:%G %a' /data/storage/app/private/proofs)"
same "everything belongs to the app" "" "$(inside find /data/storage ! -user www-data)"
same "old sessions and logs ignored" "" "$(inside find /data/storage -name old-session -o -name laravel.log)"
same "previous files replaced" "" "$(inside find /data/storage -name trial.txt)"
same "previous files saved" "600 trial" "$(inside sh -c 'stat -c %a /config/before-import-*-files.tar.gz; tar -xzOf /config/before-import-*-files.tar.gz ./app/private/trial.txt' | xargs)"
same "app key imported" "$OLD_KEY" "$(inside cat /data/app_key)"
same "old password works" 200 "$(post /api/login "$LOGIN")"
same "old UniFi settings ignored" "" "$(inside php -r '$c = require "/var/www/html/bootstrap/cache/config.php"; echo $c["services"]["unifi"]["host"];')"
same "import.tar removed" "" "$(inside sh -c 'ls /config/import.tar /data/import.work 2>/dev/null' || true)"
same "previous data saved" "600 1" "$(inside sh -c 'stat -c %a /config/before-import-*.sql.gz; zcat /config/before-import-*.sql.gz | grep -c Trial' | xargs)"
same "no leftover database" 0 "$(inside mariadb --defaults-file=/etc/teen-reward/mariadb.cnf -N -e "SHOW DATABASES LIKE 'teen_reward_import'" | grep -c . || true)"
stop "clean stop"
start "$NAME-b"
same "data kept after a restart" Parent "$(query 'SELECT name FROM users')"
same "files kept after a restart" "imported avatar" "$(inside cat /data/storage/app/public/avatar.txt)"

echo "# Wrong settings"
docker rm -f "$NAME" >/dev/null
options "$NAME-b" "{\"public_url\":\"https://$HOST\",\"certificate\":\"ovh\"}"
same "OVH without keys is refused" 1 "$(docker run --name "$NAME" --network none -v "$NAME-b:/data" "$IMAGE" >/dev/null 2>&1; echo $?)"

echo "All checks passed."
