# Running T3adi in production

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
   Compose plugin, and Git.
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

The server must have the commit's `deploy` folder before its first release, so
clone the repository after this setup is on the default branch.

## Look at the server

```bash
cd /opt/t3adi && export RELEASE=$(cat deploy/.current-release)
docker compose --env-file deploy/.env -f deploy/compose.yml ps
docker compose --env-file deploy/.env -f deploy/compose.yml logs --tail 100 api
```
