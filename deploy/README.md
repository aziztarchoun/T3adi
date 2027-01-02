# Running T3adi on your own server

T3adi itself runs on Render: see [render.md](render.md). This page is for
trying the production setup on your computer, or for running it all on a server.

One server runs everything: a web server with automatic HTTPS, the API and the
database. The reasons are in
[ADR 0003](../docs/adr/0003-everything-on-one-ovh-server.md).

## Try it on your computer

```bash
npm run prod:local
```

Open <http://localhost:8088>. In another terminal, check that it answers:

```bash
bash deploy/smoke.sh http://localhost:8088
```

To stop it and delete its database:

```bash
docker compose --env-file deploy/local.env -f deploy/compose.yml down --volumes
```

## How a release works

Merging into `main` starts the **Release** workflow. To release another branch,
such as `dev` for a phone test, open Actions → Release → Run workflow and
choose the branch.

1. GitHub runs all the checks, then builds the website and API images.
2. The server downloads them and applies new migrations.
3. It starts the new API next to the running one. If it isn't ready within a
   minute, the release stops and nothing changes for visitors.
4. It switches over, which interrupts the site for a few seconds.
5. It checks the website, database and report list. If one fails, it goes back
   to the previous release.

Migrations are not undone. The previous version must keep working after a new
migration, so remove a column or a value one release after the code stops
using it.

Until `DEPLOY_HOST` is set on GitHub, the workflow only builds the images.

## Set up the server

You need a server with Debian or Ubuntu, and a domain whose DNS points to it.
Ports 80 and 443 must be open.

1. Install [Docker Engine](https://docs.docker.com/engine/install/) with the
   Compose plugin, and Git. Then [protect the server](#protect-the-server).
2. Create the user that releases will use. Being in the `docker` group gives it
   full control of the server, so its key may only start releases (step 5).

   ```bash
   sudo adduser --disabled-password --gecos "" deploy
   sudo usermod -aG docker deploy
   sudo install -d -o deploy -g deploy /opt/t3adi
   sudo -u deploy git clone https://github.com/aziztarchoun/T3adi.git /opt/t3adi
   ```

3. Fill in the settings. They stay on the server.

   ```bash
   sudo -u deploy cp /opt/t3adi/deploy/.env.example /opt/t3adi/deploy/.env
   sudo -u deploy chmod 600 /opt/t3adi/deploy/.env
   sudo -u deploy nano /opt/t3adi/deploy/.env
   ```

4. On your own computer, create a key used only for releases:

   ```bash
   ssh-keygen -t ed25519 -N "" -C t3adi-release -f t3adi-release
   ```

5. On the server, add the public key to `/home/deploy/.ssh/authorized_keys` on
   one line, with this in front:

   ```
   restrict,command="bash /opt/t3adi/deploy/receive.sh" ssh-ed25519 AAAA...
   ```

6. On GitHub, open Settings → Environments → `production` and add:

   | Kind     | Name                 | Value                                        |
   | -------- | -------------------- | -------------------------------------------- |
   | Secret   | `DEPLOY_SSH_KEY`     | The private key file from step 4             |
   | Variable | `DEPLOY_HOST`        | The server's address                         |
   | Variable | `DEPLOY_KNOWN_HOSTS` | What `ssh-keyscan <server address>` prints   |
   | Variable | `DEPLOY_DOMAIN`      | The domain, without `https://`               |
   | Variable | `VITE_MAPTILER_KEY`  | The map key that is restricted to the domain |

   Compare the `ssh-keyscan` result with the server's own
   `/etc/ssh/ssh_host_ed25519_key.pub`. Then delete the private key from your
   computer.

7. Start the Release workflow.
8. Turn on [backups](#backups), the [downtime alert](#downtime-alert) and the
   [daily summary](#daily-summary).

The server must have the commit's `deploy` folder before its first release, so
clone the repository after this setup is on the default branch.

## Protect the server

Allow only SSH and the website from outside:

```bash
sudo apt install ufw unattended-upgrades
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443
sudo ufw enable
```

Docker opens the ports of its containers itself, without asking this firewall.
Only the `web` service may have `ports` in `compose.yml`.

Once you can log in with your own SSH key, turn off passwords. Keep this
session open and check that a second login works before closing it:

```bash
echo "PasswordAuthentication no" | sudo tee /etc/ssh/sshd_config.d/00-t3adi.conf
sudo systemctl reload ssh
```

Install security updates automatically, restarting at 04:30 when needed:

```bash
sudo install -m 644 /opt/t3adi/deploy/52t3adi-updates /etc/apt/apt.conf.d/
sudo systemctl enable --now unattended-upgrades
sudo unattended-upgrade --dry-run --debug
```

This covers the system and Docker. The website and API images get their updates
with each release. The database image stays as it is until you run
`docker compose pull db` and release again. It can't be reached from outside.

## Backups

Every night at 02:30 the database is encrypted and saved outside the server.
The last 14 daily and 8 weekly copies are kept.

1. On [Backblaze B2](https://www.backblaze.com/cloud-storage), which has 10 GB
   free, create a private bucket. Set its lifecycle to keep only the last
   version of each file, or deleted copies will still use space. Create an
   application key limited to this bucket, with read and write access.
2. On [Healthchecks.io](https://healthchecks.io), create a check with the
   schedule `30 2 * * *` in the server's time zone and one hour of grace. It
   emails you when a backup fails, and also when none arrives, for example
   because the server is down.
3. Fill in the settings:

   ```bash
   sudo -u deploy cp /opt/t3adi/deploy/backup.env.example /opt/t3adi/deploy/backup.env
   sudo -u deploy chmod 600 /opt/t3adi/deploy/backup.env
   sudo -u deploy nano /opt/t3adi/deploy/backup.env
   ```

   **Save `RESTIC_PASSWORD` and the bucket settings in your password manager.**
   If the server is lost, no backup can be opened without them.

4. After the first release, make a backup now, then every night:

   ```bash
   sudo install -m 644 /opt/t3adi/deploy/systemd/t3adi-backup.* /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl start t3adi-backup.service
   sudo systemctl enable --now t3adi-backup.timer
   ```

   If it fails, see why with `journalctl -u t3adi-backup`.

### Restore a backup

Check a backup without touching the live site. Do this before launch, and from
time to time after:

```bash
sudo -u deploy bash /opt/t3adi/deploy/restore.sh
```

It restores the latest backup into a separate database, `t3adi_restored`, and
prints how many reports it holds.

To make a backup the live database:

```bash
sudo -u deploy bash /opt/t3adi/deploy/restore.sh --replace
```

The site can't show or receive reports for a few seconds. Everything added
since the backup leaves the live site, but the old database is kept as
`t3adi_before_restore`. Once you no longer need it, delete it:

```bash
cd /opt/t3adi && export RELEASE=$(cat deploy/.current-release)
docker compose --env-file deploy/.env -f deploy/compose.yml exec db \
  dropdb --username t3adi t3adi_before_restore
```

If the backup is older than the current release, start the Release workflow
again afterwards, so that missing migrations are applied.

**If the server is lost:** set up a new one with the steps above, using the same
`backup.env`. After its first release, run `restore.sh --replace`.

## Downtime alert

On [UptimeRobot](https://uptimerobot.com), which is free for this, create a
keyword monitor:

- Address: `https://<your domain>/api/health/ready`
- Alert when the keyword `"ready"` does not exist
- Every 5 minutes, by email

This also notices when the database is down. Test it once by stopping the
database for ten minutes before launch:

```bash
cd /opt/t3adi && export RELEASE=$(cat deploy/.current-release)
docker compose --env-file deploy/.env -f deploy/compose.yml stop db
docker compose --env-file deploy/.env -f deploy/compose.yml start db
```

## Restore a hidden report

Flags hide reports without anyone checking them, so a true one can disappear.
The website has no page to undo that. On the server, list the flagged and hidden
reports:

```bash
sudo -u deploy bash -c '. /opt/t3adi/deploy/.env
  curl -s -H "Authorization: Bearer $MODERATOR_TOKEN" \
    "https://$SITE_ADDRESS/api/moderation/flags"'
```

Copy the `reportId` of the report, and put it in place of `REPORT_ID`:

```bash
sudo -u deploy bash -c '. /opt/t3adi/deploy/.env
  curl -s -X POST -H "Authorization: Bearer $MODERATOR_TOKEN" \
    "https://$SITE_ADDRESS/api/moderation/reports/REPORT_ID/unhide"'
```

## Daily summary

At 20:00 in Tunisia, a Telegram message in French lists the reports that flags
hid since the last one. There is no message when nothing was hidden. If the server or Telegram is down at 20:00, the message
leaves once both are back.

1. In Telegram, open [@BotFather](https://t.me/BotFather), send `/newbot` and
   answer its two questions. It gives you a token. Anyone who has it can use
   the bot, so only put it in the next step.
2. On the server, write the token after `TELEGRAM_BOT_TOKEN=`:

   ```bash
   sudo -u deploy nano /opt/t3adi/deploy/.env
   ```

3. In Telegram, open your new bot, press **Start** and send it any message.
   Then get the chat id, which is the number this prints:

   ```bash
   sudo -u deploy bash -c '. /opt/t3adi/deploy/.env
     curl -s "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/getUpdates"' |
     grep -o '"chat":{"id":-\?[0-9]*'
   ```

   If it prints nothing, send the bot another message and try again.

4. Write the number after `TELEGRAM_CHAT_ID=` in the same file, then send
   yourself a test message:

   ```bash
   sudo -u deploy bash -c '. /opt/t3adi/deploy/.env
     curl -s "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/sendMessage" \
       -d chat_id="$TELEGRAM_CHAT_ID" -d text="T3adi: test"'
   ```

5. Restart the API with the new settings, and check that it says
   `Daily summaries are on`:

   ```bash
   cd /opt/t3adi && export RELEASE=$(cat deploy/.current-release)
   docker compose --env-file deploy/.env -f deploy/compose.yml up --detach --wait api
   docker compose --env-file deploy/.env -f deploy/compose.yml logs api | grep summar
   ```

If the token leaks, send `/revoke` to @BotFather and repeat steps 2 and 5. To
turn summaries off, empty both settings and repeat step 5.

## Look at the server

```bash
cd /opt/t3adi && export RELEASE=$(cat deploy/.current-release)
docker compose --env-file deploy/.env -f deploy/compose.yml ps
docker compose --env-file deploy/.env -f deploy/compose.yml logs --tail 100 api
```
