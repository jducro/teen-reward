#!/usr/bin/env bash
# Installs or updates the backup on the server. Run it there, as the user who runs Docker.
# Usage: scripts/backup-install.sh <settings file>   (see docs/backup.md)

set -Eeuo pipefail
umask 077

[[ $# -eq 1 && -f "$1" ]] || { echo "Usage: $0 <settings file>" >&2; exit 2; }
[[ $EUID -ne 0 ]] || { echo "Run this as the user who runs Docker, not as root." >&2; exit 1; }
settings=$1
source_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
user=$(id -un)
group=$(id -gn)
config_dir=/etc/teen-reward-backup

if ! command -v age > /dev/null; then
    sudo apt-get update -qq
    sudo apt-get install -y -qq age
fi

# The server's age can be older than the one that made the key.
recipient=$(sed -n 's/^AGE_RECIPIENT=//p' "$settings")
if ! age --encrypt --recipient "$recipient" < /dev/null > /dev/null; then
    echo "This server's age cannot encrypt for AGE_RECIPIENT. Create the key with: age-keygen -pq=false" >&2
    exit 1
fi

sudo install -d -m 755 /usr/local/lib/teen-reward-backup
sudo install -m 755 "$source_dir/backup.sh" /usr/local/lib/teen-reward-backup/backup.sh
sudo install -d -m 700 -o "$user" -g "$group" "$config_dir"
install -m 600 "$settings" "$config_dir/backup.conf"
touch "$config_dir/known_hosts"

if [[ ! -f "$config_dir/id_ed25519" ]]; then
    ssh-keygen -q -t ed25519 -N '' -C teen-reward-backup -f "$config_dir/id_ed25519"
fi

sed "s|@USER@|$user|" "$source_dir/systemd/teen-reward-backup.service" \
    | sudo tee /etc/systemd/system/teen-reward-backup.service > /dev/null
sudo install -m 644 "$source_dir/systemd/teen-reward-backup.timer" /etc/systemd/system/teen-reward-backup.timer
sudo chmod 644 /etc/systemd/system/teen-reward-backup.service
sudo systemctl daemon-reload

echo "Installed. The timer is not started yet."
echo "Public key to authorize on the NAS:"
cat "$config_dir/id_ed25519.pub"
