---
layout: opencs
permalink: /documentation/deploy-runbook
title: Cockpit Deploy Runbook
description: How to upgrade and deploy the Spring and Flask backends on cockpit, from reviewing what is coming to verifying it in production, with the one script that does it, how to roll back, and every pitfall we have hit.
---

{% raw %}
<div class="api-docs" markdown="1">

<div class="api-header" markdown="1">

## Cockpit Deploy Runbook

How a merged Spring or Flask change gets to production on cockpit: what to check first, the script that backs up, pulls, rebuilds and verifies both apps, how to tell it worked, and how to undo it. Every step here has been run against production; the runs are listed in the [upgrade log](#upgrade-log).

</div>

<div class="api-content" markdown="1">

<div class="info-box info" markdown="1">
**Who this is for.** Whoever deploys the next Spring or Flask change. It contains no credentials: every step that needs one reads it from the `.env` files or the running containers on cockpit. Never paste a password into a command, a chat, or this page.
</div>

<div class="info-box success" markdown="1">
**Upgrades now run from a button.** Since 2026-12-15, use **App upgrades** in the cockpit web console: it does everything on this page automatically, swaps the apps in with no downtime, and rolls back on any failed check. See [OCS-in-a-Kit Upgrades](/documentation/ocs-in-a-kit/upgrades). Use this runbook when the tool stops for a decision that has to be made by hand, or when the tool is unavailable.
</div>

**Contents**

1. [The short version](#the-short-version)
2. [What runs where](#what-runs-where)
3. [How schema changes reach production](#how-schema-changes-reach-production)
4. [Before you start](#before-you-start)
5. [Review what is coming](#review-what-is-coming)
6. [Run the upgrade](#run-the-upgrade)
7. [Verify](#verify)
8. [If the server stops answering](#if-the-server-stops-answering)
9. [Roll back](#roll-back)
10. [Features that need configuration](#features-that-need-configuration)
11. [Pitfalls we have hit](#pitfalls-we-have-hit)
12. [Upgrade log](#upgrade-log)

## The short version

1. **Get a shell** on cockpit (`ssh cockpit`, or the web console terminal if SSH is blocked).
2. **Check the server can take a build:** swap on, at least 5 GB free on `/`.
3. **Check git state** in `~/open/spring` and `~/open/flask`: on a branch, no surprise local edits, nothing untracked that the update adds.
4. **Review the incoming commits** for schema, build and configuration changes, and anything that changes who can do what.
5. **Run the [upgrade script](#the-upgrade-script)**. It backs up both databases, then pulls, rebuilds and verifies Spring, then Flask, and stops at the first problem.
6. **Verify** in production and watch the logs for a few minutes.
7. **Add a row** to the [upgrade log](#upgrade-log).

Deploy at a quiet time. Spring is unavailable for about 40 seconds while its container restarts, Flask for a few seconds. The build before that takes 5 to 15 minutes and the sites stay up during it.

## What runs where

Cockpit is one EC2 instance (t3.medium: 2 vCPUs, **4 GB of memory**, 78 GB disk), reached as `cockpit.opencodingsociety.com` with the user `ubuntu`. Everything runs in Docker Compose and restarts on its own after a reboot (`restart: unless-stopped`).

| | Spring | Flask |
|---|---|---|
| **Checkout** | `~/open/spring`, branch `master` | `~/open/flask`, branch `main` |
| **Pulls from** | `Open-Coding-Society/spring` | `Open-Coding-Society/flask` |
| **Containers** | `spring-web-1`, `spring-code_runner-1` | `flask-web-1`, `flask-socketio-1`, `flask-code_runner-1` |
| **Ports** | 8585 (HTTP), 8589 (chat socket) | 8587 |
| **Database** | SQLite file `volumes/sqlite.db` (WAL mode), mounted into the container | MySQL on RDS, database `user_management` |
| **Configuration** | `~/open/spring/.env` (passed in by `env_file`) | `~/open/flask/.env` (passed in by `env_file`) |
| **Public URL** | `spring.opencodingsociety.com` (answers 302) | `flask.opencodingsociety.com` (answers 200) |

Nginx on the host terminates TLS and proxies to the ports above. The separate websocket service in `~/open/flask/websocket` and anything else in `~/open` are not part of this upgrade.

## How schema changes reach production

The two apps get new tables and columns in different ways, and this decides how careful a deploy needs to be.

**Spring** runs Hibernate with `ddl-auto=none`, so Hibernate never changes the schema. Instead, every new table or column ships with a `*TableInitializer` or `*Migration` class that runs when the app starts: `CREATE TABLE IF NOT EXISTS`, or `ALTER TABLE ... ADD COLUMN` when the column is missing. They are idempotent and only ever add. **A Spring deploy is therefore pull and rebuild:** the new code brings its own schema with it, and existing rows are untouched.

- Some migrations also move data. For example `PersonRolesJsonMigration` copied every person's roles into `person.roles_json` (the old `person_roles` table is kept). The script checks that no one lost their roles.
- A change no initializer can express (renaming or dropping a column, changing its type) needs a plan from the PR author. The old wipe-and-reload path (`scripts/db_migrate.py backup`, `init`, `restore`) still exists as a last resort, but it takes Spring down for the whole run, and starting Spring between `init` and `restore` serves the seeded demo accounts as production. Do not use it for anything an initializer handles.

**Flask** uses SQLAlchemy, whose `create_all()` adds missing **tables** but never columns. `scripts/db_upgrade.py` compares the models with the database and decides:

| `db_upgrade.py --check` exit code | Meaning | What to do |
|---|---|---|
| 0 | Up to date | Nothing |
| 2, and only `Tables to create` | New tables | Run it without `--check` (the script does this for you) |
| 2, with `Column to add` | New columns on existing tables | **Stop and decide** what existing rows should hold (below) |
| 3 | `Rebuild needed` | Stop: the change needs the full rebuild the tool prints |

A new column gets its model default on every existing row. That is dangerous when the default means "off": `users.active` defaults to false, so adding it plainly would have deactivated every account. Pass the value existing rows should get, for example `--fill users.active=1`. This is why the script applies new tables on its own but stops on any new column.

## Before you start

### Get a shell

```bash
ssh cockpit        # Host cockpit → cockpit.opencodingsociety.com, user ubuntu
```

If it fails with `Connection timed out during banner exchange`, find out which side is wrong before doing anything else:

```bash
timeout 10 bash -c 'exec 3<>/dev/tcp/github.com/22; head -c 20 <&3' || echo "no SSH banner from GitHub either"
```

- **GitHub's SSH times out too:** your network blocks SSH (school and guest networks do). Use a different network, or the **cockpit web console** at `cockpit.opencodingsociety.com` → Terminal, which runs over HTTPS.
- **Only cockpit times out and the sites still load:** sshd on the server is stuck. Restart it from the web console with `sudo systemctl restart ssh`.
- **Only cockpit times out and the sites time out too:** the server itself is stuck. See [If the server stops answering](#if-the-server-stops-answering).

<div class="info-box warning" markdown="1">
**Pasting into the web console mangles long lines.** It joins lines, drops characters and expands aliases. Keep every line under about 70 characters, avoid `\` line continuations, wrap scripts in `bash <<'EOF' ... EOF`, and if a long paste goes wrong, paste it in halves. Running the script from your own machine over SSH (below) avoids the problem entirely.
</div>

### Check the server can take a build

```bash
swapon --show            # must list /swapfile (4G)
df -h /                  # at least 5 GB available
free -m
docker system df         # images and build cache
```

**Swap is required.** Building Spring runs Maven inside Docker next to the live apps, and that does not fit in 4 GB. Without swap the server runs out of memory and stops answering for everything, including SSH (this happened on 2026-11-20). Swap was added then and persists across reboots:

```bash
# Only if swapon --show lists nothing:
sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo "/swapfile none swap sw 0 0" | sudo tee -a /etc/fstab
echo vm.swappiness=10 | sudo tee /etc/sysctl.d/99-swappiness.conf
sudo sysctl -p /etc/sysctl.d/99-swappiness.conf
```

**Disk:** if less than 5 GB is free, clear Docker's build cache (`docker builder prune -f`; the next build downloads its dependencies again) and old images that nothing uses (`docker image prune -f`; never `-a`, which also deletes tagged images other projects need). Spring's `COPY . /app` would copy the database backups in `volumes/backups/` into the image and fill the disk; the untracked `~/open/spring/.dockerignore` stops that and must stay:

```text
volumes/
backups/
target/
venv/
/sqlite.db
*.log
```

### Check git state

```bash
for r in spring flask; do cd ~/open/$r; git fetch -q
  echo "== $r: $(git log --oneline -1)"
  git status -sb | head -1           # "## HEAD (no branch)" means pinned
  git status --porcelain | grep -v '^??'
  echo "behind: $(git rev-list --count HEAD..@{u} 2>/dev/null)"
done
```

- **Modified tracked files** are edits someone made on the server. Find out why before pulling. Flask's `websocket/requirements.txt` is a known local edit and is fine as long as the incoming commits do not touch it.
- **A detached HEAD** (`HEAD (no branch)`) means someone pinned the app to a commit on purpose, usually after rolling back. Find out why before moving it. The script saves any local edits as a patch and a named `git stash`, then switches back to the branch.
- **An untracked file the update adds** makes `git pull` refuse ("untracked working tree files would be overwritten"). The script moves `scripts/remove_user.py`, the one case we have hit, into the backup folder.

## Review what is coming

Read the incoming changes before deploying. This is where you find out whether the [schema rules](#how-schema-changes-reach-production) above cover them.

**Spring** (run in `~/open/spring` after `git fetch`):

```bash
R=HEAD..@{u}
git log --oneline $R
# Build and configuration
git diff --name-only $R | grep -E '^(Dockerfile|docker-compose|pom.xml|src/main/resources/application.*properties)'
# New schema code: every new table or column should come with one of these
git diff --name-only --diff-filter=A $R | grep -E 'Migration|TableInitializer'
git diff --name-only --diff-filter=M $R | grep -E 'Migration|TableInitializer|TableSchema|ModelInit'
# The SQL they will run
git diff $R -- 'src/main/java/**' | grep -E '^\+.*(CREATE TABLE|ADD COLUMN|addColumns|ALTER TABLE|DROP |DELETE FROM|UPDATE [a-z_]+ SET)'
```

**Flask** (run in `~/open/flask`):

```bash
R=HEAD..@{u}
git log --oneline $R
git diff --name-only $R | grep -E '^(model/|Dockerfile|docker-compose|requirements|__init__.py|main.py|websocket/)'
git diff $R -- model/ | grep -E '^[-+].*(db\.Column|__tablename__)'
git diff $R -- requirements.txt
```

What to look for:

| Look for | Why it matters |
|---|---|
| A new entity or model with no initializer | Spring would start with a missing table and fail at runtime |
| A migration on `person` or `users` | Every account depends on it; check what it does to existing rows |
| A data migration (`UPDATE ... SET`, copying between tables) | Add a check that it moved everything, as the script does for roles |
| A new Flask column | The script stops; decide the `--fill` value first |
| New environment variables | Find out whether the app starts without them (most features stay off until set) |
| A new required setting checked at startup | Flask refuses to start in production without a real `SECRET_KEY`, for example |
| New dependencies (`pom.xml`, `requirements.txt`) | The build downloads them; a major version can change behaviour |
| Access rules (`permissions.json`, `SecurityConfig`) | Can refuse requests that worked yesterday; measure before and after (see [Verify](#verify)) |
| Host changes (an nginx block, a new port) | Not deployed by `docker compose`; do them by hand afterwards. Proxy to `http://ocs_spring`, `http://ocs_spring_chat` or `http://ocs_flask`, not to a port, so the site stays up during [App upgrades](/documentation/ocs-in-a-kit/upgrades) swaps |

## Run the upgrade

### Running it

Save [the upgrade script](#the-upgrade-script) on your own machine as `upgrade.sh` and run it on cockpit over SSH. It keeps going if your laptop sleeps only as long as the SSH session lives, so run it in the background and keep an eye on the sites:

```bash
ssh -o ServerAliveInterval=15 cockpit 'bash -s' < upgrade.sh | tee upgrade-$(date +%Y%m%d).log
```

From the web console instead, paste the script inside `bash <<'EOF'` ... `EOF`, in halves if the paste gets mangled.

In a second terminal, watch that both sites stay up:

```bash
while true; do
  printf '%s spring %s flask %s\n' "$(date +%T)" \
    "$(curl -s -o /dev/null -m 10 -w '%{http_code}' https://spring.opencodingsociety.com/)" \
    "$(curl -s -o /dev/null -m 10 -w '%{http_code}' https://flask.opencodingsociety.com/)"
  sleep 20
done
```

Expect `302`/`200` throughout, a 502 for Spring for about 40 seconds while its new container starts, and the same briefly for Flask. If both show `000` for minutes, see [If the server stops answering](#if-the-server-stops-answering).

### What the script does

| Step | What happens | Stops if |
|---|---|---|
| 0. Prechecks | Records the commits to roll back to; Flask's production `SECRET_KEY` is set; 5 GB free; swap on | Any check fails |
| 1. Backups | Spring: SQLite online backup (safe while the app runs), integrity check, person count. Flask: `mysqldump` of RDS with credentials read from the running container, copied into `instance/backups/` so the container can see it | The integrity check or the dump fails |
| 2. Spring | Saves local edits if pinned, back to `master`, `git pull --ff-only`, build and restart, wait for port 8585 | Pull or build fails |
| 2. Spring checks | Expected tables and columns exist, no one lost their roles, admins still exist | A check fails |
| 3. Flask | `git pull --ff-only`, build and restart, wait for port 8587, `db_upgrade.py --check` | Pull or build fails |
| 3. Flask schema | Applies new tables only; stops on new columns or a rebuild | Anything but new tables |

Backups go to `~/upgrade_backups/<timestamp>/` (`spring_sqlite.db`, `flask.sql`, the build logs, and any saved patch).

### The upgrade script

Update the Spring checks (the table names in the second Python block) to match what you found in [Review what is coming](#review-what-is-coming).

```bash
die() { echo; echo "== STOPPED: $*"; exit 1; }
TS=$(date +%Y%m%d_%H%M%S)
BK=~/upgrade_backups/$TS; mkdir -p $BK
S=~/open/spring; F=~/open/flask
echo "== 0. prechecks"
SOLD=$(git -C $S rev-parse --short HEAD)
FOLD=$(git -C $F rev-parse --short HEAD)
echo "rollback points: spring $SOLD  flask $FOLD"
K=$(docker exec flask-web-1 sh -c \
  '[ -n "$SECRET_KEY" ] && [ "$SECRET_KEY" != SECRET_KEY ] && echo ok')
[ "$K" = ok ] || die "flask SECRET_KEY missing in prod env"
FREE=$(df --output=avail -BG / | tail -1 | tr -dc 0-9)
[ "$FREE" -ge 5 ] || die "only ${FREE}G free on /"
swapon --show | grep -q swapfile || die "no swap: the spring build can freeze the server"
echo "== 1. backups -> $BK"
cd $S || die "no $S"
python3 - $BK <<'PY' || die "spring backup failed"
import sqlite3, sys, os
dst = os.path.join(sys.argv[1], 'spring_sqlite.db')
d = sqlite3.connect(dst)
sqlite3.connect('volumes/sqlite.db').backup(d)
ok = d.execute('pragma integrity_check').fetchone()[0]
n = d.execute('select count(*) from person').fetchone()[0]
print('spring:', os.path.getsize(dst) // 1024, 'KB', ok, n, 'persons')
sys.exit(0 if ok == 'ok' else 1)
PY
E() { docker exec flask-web-1 printenv "$1"; }
OUT=$BK/flask.sql
export MYSQL_PWD=$(E DB_PASSWORD)
H=$(E DB_ENDPOINT); U=$(E DB_USERNAME)
O="--single-transaction --no-tablespaces"
mysqldump -h "$H" -u "$U" $O --set-gtid-purged=OFF \
  user_management >$OUT 2>$BK/dump.err
tail -1 $OUT | grep -q 'Dump completed' ||
  mysqldump -h "$H" -u "$U" $O user_management >$OUT 2>$BK/dump.err
unset MYSQL_PWD
tail -1 $OUT | grep -q 'Dump completed' || { cat $BK/dump.err
  tail -c 300 $OUT; die "flask dump failed (error above)"; }
echo "flask: $(du -h $OUT | cut -f1)," \
  "$(grep -c '^CREATE TABLE' $OUT) tables"
DUMP=instance/backups/predeploy_$TS.sql
mkdir -p $F/instance/backups 2>/dev/null ||
  sudo mkdir -p $F/instance/backups
cp $OUT $F/$DUMP 2>/dev/null || sudo cp $OUT $F/$DUMP ||
  die "cannot copy dump into flask/instance/backups"
waitport() {
  for i in $(seq 1 72); do
    c=$(curl -s -o /dev/null -w '%{http_code}' localhost:$1/)
    [ "$c" != 000 ] && break; sleep 5
  done; echo "$2 http: $c"
}
echo "== 2. spring"
if ! git symbolic-ref -q HEAD >/dev/null; then
  echo "spring is pinned at $SOLD: saving local edits, back to master"
  { git diff --cached; git diff; } > $BK/spring_pinned_edits.patch
  [ -s $BK/spring_pinned_edits.patch ] &&
    echo "saved hand edits: $BK/spring_pinned_edits.patch"
  git stash push -q -m "pinned-handfix-$TS" -- src || true
  git checkout -q master || die "could not switch spring to master"
fi
git pull -q --ff-only || die "spring pull failed"
git log --oneline -1
echo "building spring (5-15 min, quiet)..."
docker compose up -d --build >$BK/spring_build.log 2>&1 ||
  { tail -20 $BK/spring_build.log; die "spring build failed"; }
waitport 8585 spring; sleep 25
python3 - <<'PY' || die "spring schema check failed - see above"
import sqlite3, sys
d = sqlite3.connect('volumes/sqlite.db')
one = lambda q: d.execute(q).fetchone()[0]
def cols(t):
    return [r[1] for r in d.execute('pragma table_info(%s)' % t)]
for t in ('lesson_feedback', 'push_subscription', 'message_reaction'):
    q = "select count(*) from sqlite_master where name='%s'" % t
    print(t + ':', 'YES' if one(q) else 'NO')
cap = 'capstone_mentoring' in cols('person')
print('person.capstone_mentoring:', 'YES' if cap else 'NO')
lost = one("select count(*) from person p where exists"
           " (select 1 from person_roles r where r.person_id=p.id)"
           " and (p.roles_json is null or p.roles_json='[]')")
adm = one("select count(*) from person where roles_json like '%ADMIN%'")
print('roles_json: people who lost roles:', lost, ' admins:', adm)
sys.exit(1 if lost or not adm or not cap else 0)
PY
docker logs --since 20m spring-web-1 2>&1 | grep -E 'Added|Web push| ERROR |Exception' |
  grep -vE 'SQLITE_BUSY|content_url' | cut -c1-200 | head -8
echo "== 3. flask"
cd $F || die "no $F"
X=scripts/remove_user.py
if [ -f $X ] && ! git ls-files --error-unmatch $X >/dev/null 2>&1
then mv $X $BK/ && echo "moved untracked $X to $BK"; fi
git pull -q --ff-only || die "flask pull failed"
git log --oneline -1
docker compose up -d --build >$BK/flask_build.log 2>&1 ||
  { tail -20 $BK/flask_build.log; die "flask build failed"; }
waitport 8587 flask
UP="docker exec -w /app flask-web-1 python scripts/db_upgrade.py"
$UP --check >$BK/check.txt 2>&1; rc=$?
grep -E '^(Database|Tables|Column|CANNOT|Rebuild)' $BK/check.txt
if [ $rc = 0 ]; then echo "flask schema already up to date"
elif [ $rc = 2 ] && ! grep -qE '^(Column to add|CANNOT)' $BK/check.txt
then $UP --backup-file $DUMP 2>&1 | tail -8
  [ ${PIPESTATUS[0]} = 0 ] || die "flask db_upgrade failed"
else tail -15 $BK/check.txt
  die "flask schema needs a decision (rc=$rc)"
fi
docker logs --since 20m flask-web-1 2>&1 |
  grep -E 'RuntimeError|Traceback' | head -5
echo "== done"
docker ps --format '{{.Names}}\t{{.Status}}'
df -h / | tail -1; free -m | sed -n '3p'
echo "backups: $BK"
echo "rollback: spring $SOLD / flask $FOLD"
```

## Verify

The script's own output is the first check: it must end with `== done` and contain no `== STOPPED` line. Then:

**Both apps answer** (from anywhere):

```bash
curl -s -o /dev/null -w 'spring %{http_code}\n' https://spring.opencodingsociety.com/   # 302
curl -s -o /dev/null -w 'flask %{http_code}\n'  https://flask.opencodingsociety.com/    # 200
```

**A new route is live.** A route added by the update answers 401 or 403 when you are not signed in, and 404 when the old code is still running. This is the quickest outside proof that the new code is serving. (Spring answers 401 for every unknown `/api` path too, so for Spring compare with a made-up path.)

**Logs are clean:**

```bash
docker logs --since 15m spring-web-1 2>&1 | grep -E ' ERROR |Exception' | grep -v SQLITE_BUSY | tail
docker logs --since 15m flask-web-1 2>&1 | grep -E 'Traceback|RuntimeError' | tail
```

**Refused requests did not jump.** Measure this before and after any change to access rules (Flask's `permissions.json`, Spring's `SecurityConfig`):

```bash
L=$(docker logs --since 60m flask-web-1 2>/dev/null)
echo "$L" | grep -oE '" [0-9]{3} ' | sort | uniq -c | sort -rn
echo "$L" | grep -E '" (401|403) ' | grep -oE '"[A-Z]+ [^ ?"]+' | sed -E 's#/[0-9]+#/N#g' | sort | uniq -c | sort -rn | head
```

Normal is a few percent of 401s, almost all on `GET /api/id` (the "am I signed in?" check every page makes). New 403s, refusals on new routes, or `not in permissions.json` in the log mean the rules refuse something they should not.

**Known noise you can ignore:**

- `SQLITE_BUSY` / `database is locked` in Spring's log. SQLite takes one writer at a time and Spring's pool has 5 connections, so busy class periods produce a few a minute, and a burst at every start (the migrations and the daily bank-interest job run then). Worth fixing in the code, not a deploy problem.
- `Could not backfill content_url for assignment N` at every Spring start: those assignments point at the same lesson as another one. A teacher can fix the duplicate links.

**Then use the site:** sign in, open a page the update changed, and send a direct message.

After a successful deploy, remove the images the old version used, which no container needs any more: `docker image prune -f`.

## If the server stops answering

**What it looks like:** both sites and SSH time out (`000`, `banner exchange`) while other sites load fine, usually during a build. The server has run out of memory. The AWS console still says "3/3 checks passed"; those checks only see that the machine is on.

1. Wait a few minutes: the build may finish or be killed and the server recover by itself. Sites flapping between up and down means it is close to the limit.
2. If it does not recover, **reboot** the instance: AWS console → EC2 → Instances → the instance named **NCS** (public IP 3.233.212.71) → **Instance state → Reboot instance**.

<div class="info-box warning" markdown="1">
**Reboot only.** **Terminate** deletes the server and everything on it. **Stop** followed by Start gives it a new public IP address, and every domain that points at cockpit breaks until DNS is changed.
</div>

After the reboot every container starts again on its own, on whatever image it had: an unfinished build never replaced it, so production comes back on the old version. Check the sites, add swap if it was missing, and run the script again (it takes fresh backups and continues).

## Roll back

The script prints the commits it started from (`rollback: spring ... / flask ...`), and `~/upgrade_backups/<timestamp>/` holds the backups taken just before.

**Code only** (enough in almost every case, because migrations only add: the old code ignores new tables and columns):

```bash
cd ~/open/spring        # or ~/open/flask
git checkout <commit the script printed>
docker compose up -d --build
```

This leaves the checkout on a detached HEAD. Note why somewhere the next person will see it, and `git checkout master` (or `main`) when the fix is out.

**Spring database** (only if data was damaged): stop Spring, restore the file, remove the WAL so it does not replay on top, start:

```bash
cd ~/open/spring
docker compose down
cp ~/upgrade_backups/<timestamp>/spring_sqlite.db volumes/sqlite.db
rm -f volumes/sqlite.db-wal volumes/sqlite.db-shm
docker compose up -d
```

Everything written since the backup is lost, so this is a last resort.

**Flask database:** load the dump back into RDS from the host (credentials from the running container, never typed):

```bash
cd ~/open/flask
E() { docker exec flask-web-1 printenv "$1"; }
MYSQL_PWD=$(E DB_PASSWORD) mysql -h "$(E DB_ENDPOINT)" -u "$(E DB_USERNAME)" user_management \
  < ~/upgrade_backups/<timestamp>/flask.sql
```

**Pinned local edits:** if the script found Spring pinned, the edits it set aside are in `spring_pinned_edits.patch` in the backup folder and in `git stash list` as `pinned-handfix-<timestamp>`.

## Features that need configuration

Some features arrive switched off and need a setting on cockpit. Adding a setting to `.env` needs only a restart, not a rebuild: `docker compose up -d` recreates the container with the new environment (about 40 seconds down for Spring).

**Phone notifications for direct messages (Spring, Web Push).** Off until a key pair is set. Make it once, on cockpit, and keep the private key secret; changing the pair later means everyone has to turn notifications on again.

```bash
cd ~/open/spring
grep -q '^PUSH_VAPID' .env && echo "already set: stop, do not replace the keys"
cp .env ~/spring.env.before-push && chmod 600 ~/spring.env.before-push
python3 scripts/push_vapid_keys.py | grep -E '^PUSH_VAPID_' >> .env   # prints nothing; the private key stays in .env
docker compose up -d
docker logs spring-web-1 2>&1 | grep -c 'Web push is off'             # 0 = push is on
```

The keys are generated on cockpit so the private key never leaves the server or appears in a terminal.

Then the "Notify my phone" button appears on `/dm`. Android: tap it and allow. iPhone (iOS 16.4+): Share → Add to Home Screen, open the site from the Home Screen, then tap it.

**Video calls (Spring).** `calls.enabled=false` until a Galène server exists (Spring's `calls-deployment.md` guide sets one up); then set `GALENE_URL` and `GALENE_KEY` (the same key as in Galène's `groups/ocs.json`) and turn it on.

**Event file uploads up to 10 MB (Flask).** Needs the `location /api/event/files` block from Flask's `nginx_flask_8587.conf` (`client_max_body_size 14m`) in the host's nginx site, then `sudo nginx -t && sudo systemctl reload nginx`. Without it, larger uploads are refused and everything else works.

## Pitfalls we have hit

| Impact | What happened | Avoid it by |
|---|---|---|
| Outage | The Spring build ran the server out of memory; sites and SSH were down for 20 minutes until a reboot | Swap on before every build (the script checks) |
| Outage | Disk filled during the build: `COPY . /app` copied 4.7 GB of database backups into the image | The `.dockerignore` above; 5 GB free before starting |
| Data loss | `cp` of a SQLite database in WAL mode misses everything still in `sqlite.db-wal` | SQLite's online backup API (the script's Python block) |
| Data loss | Starting Spring between `db_migrate.py init` and `restore` serves the seeded demo users as production | Pull and rebuild instead; the initializers add the schema |
| Data loss | Adding a NOT NULL column whose default means "off" (`users.active`) deactivates every account | `db_upgrade.py --fill table.column=value`; the script stops on new columns |
| Breaks prod | Flask refuses to start in production without a real `SECRET_KEY` | The script's precheck |
| Risk | A migration that moves data fails quietly and everyone loses their roles | The script's roles check |
| Risk | Access rules enforced straight to production, without the shadow period, refuse legitimate requests | Measure 401/403 before and after |
| Risk | `source .env` breaks on unquoted values and exports every secret into your shell | Read credentials from the running container (`docker exec ... printenv`) |
| Risk | `mysqldump` on RDS: `FLUSH TABLES WITH READ LOCK ... Access denied` | `--set-gtid-purged=OFF` |
| Stuck | `git pull` refuses: an untracked file the update adds | Move it aside (the script handles `scripts/remove_user.py`) |
| Stuck | `git pull` fails on a detached HEAD after someone pinned a rollback | Find out why; the script saves the edits and returns to the branch |
| Stuck | Writing the dump into `instance/backups/` fails: the folder is root-owned (mounted into the container) | Dump into your backup folder first, then copy (with `sudo` if needed) |
| Stuck | SSH hangs at banner exchange | Network check above; the web console terminal |
| Stuck | Long pastes into the web console get mangled | Short lines, a heredoc, or run the script over SSH |

## Upgrade log

Add a row every time: date, commits, what changed in the schema, and the result.

| Date | App | Change | Result |
|---|---|---|---|
| 2026-09-21 | Spring | Peer and self assessment tables (`init` + `restore`) | 63,698 rows preserved |
| 2026-09-28 | Spring | Direct messages, 157 → 160 tables (`init` + `restore`) | 71,360 rows preserved |
| 2026-10-21 | Spring | `1f9fb561` → `e5a7650b`: `assignment.hack_weights`, `assignment_submission.graded_at` (`init` + `restore`) | 101,548 of 101,548 rows restored, 162 tables |
| 2026-10-21 | Flask | `dac2786` → `b58c2f6`: 9 presence tables | 19 → 28 tables, all 676 users still active, ids unchanged |
| 2026-11-17 | Spring | `9a0ed60f` → `712b847b`: `lesson_feedback`, `assignment.team_teach`, roles moved to `person.roles_json` (pull and rebuild) | 0 people lost roles, 6 admins; first build failed on a full disk → `.dockerignore` |
| 2026-11-17 | Flask | `08d1c0a` → `861b7df`: `user_preferences` (`db_upgrade.py`) | 29 tables; untracked `scripts/remove_user.py` moved aside |
| 2026-11-20 | Spring | `712b847b` → `d3ed75ed`: `push_subscription` | First attempt froze the server (no swap), 20 min outage, reboot; 4 GB swap added; second run clean |
| 2026-11-20 | Flask | `861b7df` → `b828f05`: `permissions.json` enforced for anonymous, Guest, User, Mentor | No schema change; no new 403s |
| 2026-11-26 | Spring | Pulled `2454cf87`, then pinned back to `d3ed75ed` with a hand-staged sign-up fix (no notes left) | Found on 2026-11-28; edits saved as a patch and a stash |
| 2026-11-28 | Spring | `d3ed75ed` (pinned) → `dfb88a2b`: `person.capstone_mentoring`, `message_reaction`, call tables (calls off); upstream now carries the sign-up fix | 0 people lost roles, 6 admins, 283 persons; about 40 s down; swap kept the server responsive |
| 2026-11-28 | Flask | `b828f05` → `4a32dbc`: Event Service tables (`events`, `event_participants`, `event_files`) | Created 3 tables; all 26 existing tables kept their rows (827 users) |
| 2026-11-28 | Spring | Phone notifications turned on: `PUSH_VAPID_*` added to `.env`, `docker compose up -d` (no rebuild) | `.env` backed up first; about 40 s down |
| 2026-12-15 | Spring | `e7b05667` → `0a6d57f4` (48 commits): `similarity_flag`, `similarity_scan`; bank, stocks, RPG, games, crypto and casino features removed. First run of [App upgrades](/documentation/ocs-in-a-kit/upgrades) | 205 unit tests; 285 people, 6 admins, 0 lost roles; no downtime. Startup warns that assignments 214, 262 and 270 duplicate 260, 261 and 265 (270 holds 8 submissions) |
| 2026-12-15 | Flask | `be513f7` → `8b8117c` (12 commits): `jarvis_events`, `jarvis_state` (`db_upgrade.py`, applied by App upgrades) | Created 2 tables; all 29 existing tables kept their rows; no downtime |

</div>
</div>
{% endraw %}
