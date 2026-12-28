# Sauvegarde et restauration

Chaque nuit à 03 h 30 (heure de Paris), le serveur envoie une sauvegarde chiffrée sur le NAS.

Ce dépôt est public. N'y mettez jamais d'adresse, de nom d'hôte, de clé, de mot de passe, de `.env` ni d'export.

## Contenu

Chaque sauvegarde est un dossier `teen-reward-AAAAMMJJ-HHMMSS` qui contient :

- `backup.tar.age` : l'archive chiffrée ;
- `backup.tar.age.sha256` : sa somme de contrôle.

L'archive contient :

| Fichier | Rôle |
| --- | --- |
| `database.sql.gz` | Export cohérent de MariaDB |
| `app-storage.tar.gz` | Volume `app-storage` |
| `production.env` | Le `.env` de production |
| `compose.prod.yaml`, `Caddyfile` | Configuration |
| `revision.txt` | Commit installé |
| `row-counts-before.tsv`, `row-counts-after.tsv` | Nombre de lignes avant et après l'export |
| `SHA256SUMS` | Sommes de contrôle de ces fichiers |

`redis-data` et `caddy-data` ne sont pas sauvegardés : Caddy redemande son certificat au démarrage.

Rotation : la dernière copie de chacun des 7 derniers jours, puis la dernière de 4 semaines plus anciennes. Rien n'est supprimé avant qu'une nouvelle copie ait été relue et vérifiée.

## La clé de déchiffrement

Le serveur ne possède que la clé publique : il peut chiffrer, pas déchiffrer. **Sans la clé privée, aucune sauvegarde n'est récupérable.**

Gardez la clé privée dans un gestionnaire de mots de passe, avec une copie hors ligne. Ne la mettez ni sur le serveur, ni sur le NAS, ni dans Git.

Pour créer une paire de clés sur votre ordinateur (seule la clé publique s'affiche) :

```bash
mkdir -p -m 700 ~/.config/teen-reward-backup
age-keygen -pq=false -o ~/.config/teen-reward-backup/identity.txt
```

`-pq=false` crée une clé classique, que l'`age` de Debian 12 sait utiliser. Les versions anciennes d'`age` ne connaissent pas cette option : retirez-la si elle est refusée.

## Installation

1. Sur le NAS, créez un dossier partagé dédié et un compte non administrateur qui n'a accès qu'à ce dossier et au service SFTP.
2. Sur le serveur, créez un fichier de réglages hors du dépôt :

   ```bash
   APP_DIR=/chemin/vers/teen-reward
   NAS_HOST=adresse-du-nas
   NAS_PORT=22
   NAS_USER=compte-dedie
   NAS_DIR=/dossier-partage
   SSH_KEY=/etc/teen-reward-backup/id_ed25519
   KNOWN_HOSTS=/etc/teen-reward-backup/known_hosts
   AGE_RECIPIENT=age1...
   HEALTHCHECK_URL=https://...
   ```

   `NAS_DIR` ne doit pas contenir d'espace. `HEALTHCHECK_URL` est facultatif.

3. Lancez `scripts/backup-install.sh <fichier de réglages>`, puis supprimez ce fichier : il est copié dans `/etc/teen-reward-backup/backup.conf`.
4. Ajoutez la clé publique affichée au fichier `.ssh/authorized_keys` du compte du NAS.
5. Ajoutez la clé d'hôte du NAS, après avoir vérifié son empreinte, dans `/etc/teen-reward-backup/known_hosts`, sous le nom `teen-reward-nas` :

   ```
   teen-reward-nas ssh-ed25519 AAAA...
   ```

6. Lancez une première sauvegarde, puis activez le timer :

   ```bash
   sudo systemctl start teen-reward-backup.service
   sudo systemctl enable --now teen-reward-backup.timer
   ```

Le script est copié dans `/usr/local/lib/teen-reward-backup` : un déploiement ne le met pas à jour. Après une modification, relancez l'installateur avec une copie de `/etc/teen-reward-backup/backup.conf`.

## Surveillance

Si la sauvegarde échoue ou n'a pas lieu, le service de surveillance envoie un e-mail.

```bash
systemctl list-timers teen-reward-backup.timer
systemctl status teen-reward-backup.service
journalctl -u teen-reward-backup.service -n 50
```

## Tester une restauration sans toucher à la production

Sur un ordinateur avec Docker et `age`, copiez les deux fichiers d'une sauvegarde dans un même dossier, puis :

```bash
scripts/backup-verify.sh /chemin/backup.tar.age ~/.config/teen-reward-backup/identity.txt
```

Le script vérifie les sommes de contrôle, restaure la base dans un conteneur temporaire sans réseau, compare le nombre de lignes, puis supprime le conteneur et les fichiers déchiffrés. À faire tous les quelques mois.

## Restaurer la production

> Ces étapes remplacent les données actuelles. N'utilisez jamais `docker compose down -v` : cette commande supprime les volumes.

1. Sur votre ordinateur, vérifiez la sauvegarde avec `scripts/backup-verify.sh`.
2. Déchiffrez-la, puis copiez le dossier `restore` sur le serveur, à côté du dépôt :

   ```bash
   mkdir -m 700 restore
   age --decrypt --identity ~/.config/teen-reward-backup/identity.txt backup.tar.age | tar -C restore -xf -
   ```

3. Sur le serveur, placez-vous dans le dépôt. Sur une machine neuve, clonez-le d'abord, revenez au commit de `revision.txt`, puis copiez `production.env` vers `.env` avec les droits `600`.

   ```bash
   RESTORE=../restore
   dc() { docker compose -f compose.prod.yaml "$@"; }
   ```

4. Arrêtez ce qui écrit dans la base, sans supprimer de volume, et démarrez la base :

   ```bash
   dc stop caddy app queue scheduler
   dc up -d --wait mariadb redis
   ```

5. Si la base actuelle est encore lisible, gardez-en une copie :

   ```bash
   (umask 077; dc exec -T mariadb sh -c 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" exec mariadb-dump -uroot --single-transaction --routines --triggers --events "$MARIADB_DATABASE"' < /dev/null | gzip > ../before-restore.sql.gz)
   ```

6. Remplacez la base :

   ```bash
   dc exec -T mariadb sh -c 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" exec mariadb -uroot -e "DROP DATABASE \`$MARIADB_DATABASE\`; CREATE DATABASE \`$MARIADB_DATABASE\`;"' < /dev/null
   gzip -dc "$RESTORE/database.sql.gz" | dc exec -T mariadb sh -c 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" exec mariadb -uroot "$MARIADB_DATABASE"'
   ```

7. Restaurez les fichiers. Ceux qui ont été ajoutés depuis la sauvegarde sont conservés :

   ```bash
   dc run --rm --no-deps -T --entrypoint tar app -C /var/www/html/storage -xzf - < "$RESTORE/app-storage.tar.gz"
   ```

8. Redémarrez, videz le cache et vérifiez l'application :

   ```bash
   dc up -d
   dc exec -T app php artisan cache:clear
   dc exec -T app php artisan optimize
   dc ps
   ```

   Sur une machine neuve, lancez plutôt `./deploy.sh`, qui construit aussi les images.

9. Connectez-vous à l'application et contrôlez les soldes et les dernières tâches. Supprimez ensuite le dossier `restore` et `before-restore.sql.gz` : ils contiennent des secrets en clair.
