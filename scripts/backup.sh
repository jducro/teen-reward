#!/usr/bin/env bash
# Encrypted daily backup of production to the NAS. See docs/backup.md.
# Runs on the server. Settings live outside Git, in /etc/teen-reward-backup/backup.conf.

# Passwords are expanded inside the container, not here.
# shellcheck disable=SC2016

set -Eeuo pipefail
umask 077

CONFIG_FILE=${BACKUP_CONFIG:-/etc/teen-reward-backup/backup.conf}
KEEP_DAILY=7
KEEP_WEEKLY=4
NAME_PATTERN='teen-reward-[0-9]{8}-[0-9]{6}'

# shellcheck source=/dev/null
source "$CONFIG_FILE"
: "${APP_DIR:?}" "${NAS_HOST:?}" "${NAS_USER:?}" "${NAS_DIR:?}" "${SSH_KEY:?}" "${KNOWN_HOSTS:?}" "${AGE_RECIPIENT:?}"
export TZ=${BACKUP_TIMEZONE:-Europe/Paris}

WORK_DIR=
STEP="starting"

log() { echo "$*"; }

# The address is a secret: it goes through stdin, never through the command line.
ping_monitor() {
    [[ -n "${HEALTHCHECK_URL:-}" ]] || return 0
    printf 'url = "%s%s"\n' "$HEALTHCHECK_URL" "$1" \
        | curl --config - --fail --silent --output /dev/null --max-time 15 --retry 3 \
        || log "Warning: the monitoring service could not be reached."
}

finish() {
    local status=$?
    trap - EXIT
    [[ -z "$WORK_DIR" ]] || rm -rf -- "$WORK_DIR"
    if ((status == 0)); then
        log "Backup completed successfully."
        ping_monitor ""
    else
        log "BACKUP FAILED while: $STEP (exit code $status)." >&2
        ping_monitor "/fail"
    fi
    exit "$status"
}
trap finish EXIT
trap 'exit 143' TERM
trap 'exit 130' INT

step() {
    STEP=$1
    log "==> $1"
}

compose() { docker compose -f "$APP_DIR/compose.prod.yaml" --project-directory "$APP_DIR" "$@"; }

# Reads SQL from stdin. The password stays in the container's own environment.
query() {
    compose exec -T mariadb sh -c \
        'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" exec mariadb -uroot --batch --skip-column-names "$MARIADB_DATABASE"'
}

count_rows() {
    local tables sql="" table
    tables=$(query <<< "SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE' ORDER BY table_name;")
    [[ -n "$tables" ]] || { log "The database has no table." >&2; return 1; }
    while IFS= read -r table; do
        sql+="SELECT '$table', COUNT(*) FROM \`$table\`;"
    done <<< "$tables"
    query <<< "$sql"
}

# Runs SFTP commands from stdin and stops at the first one that fails.
nas() {
    sftp -b - -P "${NAS_PORT:-22}" -i "$SSH_KEY" \
        -o IdentitiesOnly=yes -o IdentityAgent=none -o PasswordAuthentication=no \
        -o StrictHostKeyChecking=yes -o UserKnownHostsFile="$KNOWN_HOSTS" -o HostKeyAlias=teen-reward-nas \
        -o LogLevel=ERROR -o ConnectTimeout=20 -o ServerAliveInterval=15 \
        "$NAS_USER@$NAS_HOST"
}

# Prints the names that match exactly, newest first.
list_nas() {
    local listing
    listing=$(nas <<< "ls -1a $NAS_DIR")
    printf '%s\n' "$listing" | sed 's|.*/||' | { grep -xE "$1" || true; } | sort -r
}

remove_from_nas() {
    printf -- '-rm %s/%s/*\nrmdir %s/%s\n' "$NAS_DIR" "$1" "$NAS_DIR" "$1" | nas > /dev/null
}

# Reads names, newest first, and prints those to delete: keeps the latest copy of
# each of the last KEEP_DAILY days, then the latest of each of KEEP_WEEKLY older weeks.
select_expired() {
    local name day week
    local -A days=() weeks=()
    while IFS= read -r name; do
        [[ -n "$name" ]] || continue
        day=${name#teen-reward-}
        day=${day%%-*}
        if [[ -n "${days[$day]:-}" ]]; then
            echo "$name"
            continue
        fi
        if ((${#days[@]} < KEEP_DAILY)); then
            days[$day]=1
            continue
        fi
        week=$(date -d "$day" +%G-%V)
        if [[ -z "${weeks[$week]:-}" ]] && ((${#weeks[@]} < KEEP_WEEKLY)); then
            weeks[$week]=1
        else
            echo "$name"
        fi
    done
}

main() {
    local name partial content status old expired

    exec 9< "$CONFIG_FILE"
    flock -n 9 || { log "Another backup is already running." >&2; exit 1; }

    name="teen-reward-$(date +%Y%m%d-%H%M%S)"
    partial=".partial-$name"
    WORK_DIR=$(mktemp -d)
    content="$WORK_DIR/content"
    mkdir "$content"

    step "exporting the database"
    count_rows > "$content/row-counts-before.tsv"
    compose exec -T mariadb sh -c \
        'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" exec mariadb-dump -uroot --single-transaction --quick --routines --triggers --events --hex-blob "$MARIADB_DATABASE"' \
        < /dev/null | gzip > "$content/database.sql.gz"
    count_rows > "$content/row-counts-after.tsv"
    gzip -dc "$content/database.sql.gz" | tail -n 3 | grep -q "Dump completed" \
        || { log "The database export is incomplete." >&2; exit 1; }

    step "archiving the application files"
    status=0
    compose exec -T app tar -C /var/www/html/storage -czf - . < /dev/null > "$content/app-storage.tar.gz" || status=$?
    # 1 only means that a file, such as a log, changed while it was being read.
    ((status <= 1)) || { log "tar failed with exit code $status." >&2; exit 1; }
    tar -tzf "$content/app-storage.tar.gz" > /dev/null

    step "copying the configuration"
    cp "$APP_DIR/.env" "$content/production.env"
    cp "$APP_DIR/compose.prod.yaml" "$APP_DIR/Caddyfile" "$content/"
    git -C "$APP_DIR" rev-parse HEAD > "$content/revision.txt" 2> /dev/null || echo unknown > "$content/revision.txt"
    (cd "$content" && sha256sum -- * > "$WORK_DIR/SHA256SUMS" && mv "$WORK_DIR/SHA256SUMS" .)

    step "encrypting"
    mkdir "$WORK_DIR/$name"
    tar -C "$content" -cf - . | age --encrypt --recipient "$AGE_RECIPIENT" > "$WORK_DIR/$name/backup.tar.age"
    (cd "$WORK_DIR/$name" && sha256sum backup.tar.age > backup.tar.age.sha256)
    rm -rf -- "$content"

    step "copying to the NAS"
    nas > /dev/null << BATCH
mkdir $NAS_DIR/$partial
put $WORK_DIR/$name/backup.tar.age $NAS_DIR/$partial/backup.tar.age
put $WORK_DIR/$name/backup.tar.age.sha256 $NAS_DIR/$partial/backup.tar.age.sha256
BATCH

    step "reading the copy back and checking it"
    mkdir "$WORK_DIR/readback"
    nas > /dev/null << BATCH
get $NAS_DIR/$partial/backup.tar.age $WORK_DIR/readback/backup.tar.age
get $NAS_DIR/$partial/backup.tar.age.sha256 $WORK_DIR/readback/backup.tar.age.sha256
BATCH
    cmp "$WORK_DIR/$name/backup.tar.age.sha256" "$WORK_DIR/readback/backup.tar.age.sha256"
    (cd "$WORK_DIR/readback" && sha256sum --check --quiet backup.tar.age.sha256)
    nas <<< "rename $NAS_DIR/$partial $NAS_DIR/$name" > /dev/null
    log "Stored $name ($(stat -c %s "$WORK_DIR/$name/backup.tar.age") bytes), checksum verified."

    step "removing expired backups"
    expired=$(list_nas "$NAME_PATTERN" | select_expired)
    expired+=$'\n'$(list_nas "\.partial-$NAME_PATTERN")
    while IFS= read -r old; do
        [[ -n "$old" && "$old" != "$name" ]] || continue
        remove_from_nas "$old"
        log "Removed $old"
    done <<< "$expired"
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
    main
fi
