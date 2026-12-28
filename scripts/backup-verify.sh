#!/usr/bin/env bash
# Restores a backup into a throwaway MariaDB container and compares the row counts.
# Never touches production: run it on any computer with Docker and age.
# Usage: scripts/backup-verify.sh <backup.tar.age> <age identity file>

# Passwords are expanded inside the container, not here.
# shellcheck disable=SC2016

set -Eeuo pipefail
umask 077

[[ $# -eq 2 ]] || { echo "Usage: $0 <backup.tar.age> <age identity file>" >&2; exit 2; }
archive=$1
identity=$2

work=$(mktemp -d)
container="teen-reward-restore-test-$$"
cleanup() {
    docker rm --force "$container" > /dev/null 2>&1 || true
    rm -rf -- "$work"
}
trap cleanup EXIT

if [[ -f "$archive.sha256" ]]; then
    (cd "$(dirname "$archive")" && shasum -a 256 -c "$(basename "$archive").sha256")
fi

echo "==> Decrypting"
mkdir "$work/content"
age --decrypt --identity "$identity" "$archive" | tar -C "$work/content" -xf -
(cd "$work/content" && shasum -a 256 -c SHA256SUMS)
tar -tzf "$work/content/app-storage.tar.gz" > /dev/null

echo "==> Restoring into the temporary container $container"
printf 'MARIADB_ROOT_PASSWORD=%s\nMARIADB_DATABASE=restore_test\n' "$(openssl rand -hex 16)" > "$work/env"
# The data stays in memory, so that no Docker volume is created.
docker run --detach --name "$container" --network none --tmpfs /var/lib/mysql --env-file "$work/env" mariadb:11 > /dev/null
for _ in $(seq 60); do
    if docker exec "$container" healthcheck.sh --connect --innodb_initialized > /dev/null 2>&1; then
        ready=1
        break
    fi
    sleep 2
done
[[ -n "${ready:-}" ]] || { echo "The temporary database did not start." >&2; exit 1; }

query() {
    docker exec -i "$container" sh -c \
        'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" exec mariadb -uroot --batch --skip-column-names "$MARIADB_DATABASE"'
}
gzip -dc "$work/content/database.sql.gz" | query

echo "==> Comparing row counts (production before and after the export, then restored)"
query <<< "SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE' ORDER BY table_name;" \
    | while IFS= read -r table; do printf "SELECT '%s', COUNT(*) FROM \`%s\`;" "$table" "$table"; done > "$work/count.sql"
query < "$work/count.sql" > "$work/restored.tsv"

awk -F '\t' '
    FILENAME == ARGV[1] { before[$1] = $2; next }
    FILENAME == ARGV[2] { after[$1] = $2; next }
    { restored[$1] = $2 }
    END {
        printf "%-45s %8s %8s %8s\n", "table", "before", "after", "restored"
        for (t in before) names[t]; for (t in restored) names[t]
        for (t in names) {
            ok = (t in restored) && (t in before) && (restored[t] == before[t] || restored[t] == after[t])
            if (!ok) bad++
            printf "%-45s %8s %8s %8s %s\n", t, before[t], after[t], restored[t], ok ? "" : "DIFFERENT" | "sort"
        }
        close("sort")
        exit bad > 0
    }' "$work/content/row-counts-before.tsv" "$work/content/row-counts-after.tsv" "$work/restored.tsv" \
    || { echo "Some tables do not match." >&2; exit 1; }

echo "Restore test passed. The temporary container and the decrypted files are now removed."
