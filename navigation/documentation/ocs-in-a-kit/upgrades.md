---
layout: opencs
permalink: /documentation/ocs-in-a-kit/upgrades
title: OCS-in-a-Kit Upgrades
description: The OCS-in-a-Kit Production upgrade tool. It upgrades the Spring and Flask backends from one button, with backups, a rehearsal on a copy of the data, a swap with no downtime, and an automatic rollback if any check fails. How to run it and how it is built.
---

{% raw %}
<div class="api-docs" markdown="1">

<div class="api-header" markdown="1">

## OCS-in-a-Kit Upgrades

Part of [OCS-in-a-Kit](/documentation/ocs-in-a-kit) Production. One button in the cockpit web console upgrades both production backends, **Spring** and **Flask**, to the newest commit on their branch. It backs up both databases, builds and rehearses the new code on a copy of the data, swaps each app in with no downtime, and checks it for 45 seconds. If any check fails, the site stays on the old version: before the swap the run stops, and after the swap it rolls back automatically, database included.

</div>

<div class="api-content" markdown="1">

<div class="info-box info" markdown="1">
**Who this is for.** Whoever deploys the next Spring or Flask change on cockpit. The tool reads every credential from the running containers and `docker compose config`; nothing on this page needs a password. The manual steps it automates are in the [Cockpit Deploy Runbook](/documentation/deploy-runbook), which is now the fallback for the cases the tool hands back to a person.
</div>

**Contents**

1. [Where this fits in OCS-in-a-Kit](#where-this-fits-in-ocs-in-a-kit)
1. [The short version](#the-short-version)
2. [Run an upgrade](#run-an-upgrade)
3. [Read the result](#read-the-result)
4. [When it stops for a decision](#when-it-stops-for-a-decision)
5. [Roll back](#roll-back)
6. [How it is built](#how-it-is-built)
7. [What happens during an upgrade](#what-happens-during-an-upgrade)
8. [The swap with no downtime](#the-swap-with-no-downtime)
9. [Checks, and the incident each one comes from](#checks-and-the-incident-each-one-comes-from)
10. [Files on cockpit](#files-on-cockpit)
11. [Install, update and test the tool](#install-update-and-test-the-tool)
12. [Limits](#limits)

## Where this fits in OCS-in-a-Kit

OCS-in-a-Kit Production promises hosting, backup and recovery. This tool adds the step between them: putting new code into production without taking it down, and undoing it when something is wrong. It runs today on the Open Coding Society's own production server, cockpit, and has not yet been packaged into the kit installer.

| Install | How it upgrades today |
|---|---|
| **Open Coding Society production** (cockpit: `spring`, `flask`) | **App upgrades** button, described on this page. In use since 2026-12-15 |
| **An OCS-in-a-Kit install** (made with `OCS-Kit/install.sh` or `deploy/setup.py`) | Re-run the installer with the new version, or `./backup.py`, `./setup.py --image-tag <version>`, `docker compose pull && docker compose up -d`. The backends restart, so each one is down for up to a minute, and rollback is by hand ([deploy guide](https://github.com/CSA-Admin-OCS/OCS-Kit/blob/main/deploy/DEPLOY.md)) |
| **OCS-in-a-Kit on cockpit** (`~/ocs-kit-deploy`, `kit-*` hostnames) | Not deployed: no `kit-*` DNS records (checked 2026-12-18) and no kit containers running (checked 2026-12-15); only the kit's Docker images have been pulled |

Its source is moving into the `upgrade/` folder of the [OCS-Kit](https://github.com/Open-Coding-Society/OCS-Kit-Vanilla) repository. Bringing it fully into the kit then means having the installer set up the systemd jobs, the nginx upstreams and the cockpit page for each install, with the kit's folders, ports and container names in place of cockpit's.

## The short version

1. Open **https://cockpit.opencodingsociety.com**, log in as `ubuntu`, and click **App upgrades** in the left menu.
2. Click **Check for updates** and read the list of incoming commits for each app.
3. Click **Upgrade now**. You can close the browser; the job runs on the server.
4. Come back in 10 to 20 minutes. The banner says **Upgraded**, or why it stopped and what to do.
5. Add a row to the [upgrade log](/documentation/deploy-runbook#upgrade-log) in the runbook.

Spring builds take 5 to 15 minutes, Flask about 1 minute; the sites keep serving the whole time.

## Run an upgrade

### The App upgrades page

The page shows, for each app, the commit that is running, the newest commit on its branch, the commits in between, and green or red dots for the app's health on the server and on its public URL. It warns when files on the server were edited by hand.

| Control | What it does | Changes production |
|---|---|---|
| **Upgrade now** | Backs up, builds, rehearses, swaps each app with no downtime, verifies; rolls back on any failure | Yes |
| **Rehearse only** | Backs up, builds, and runs the new code on a copy of the data with every check; stops there | No |
| **Check for updates** | `git fetch` in both checkouts, then refreshes the commit lists | No |
| **Nightly automatic upgrade** (switch) | The same upgrade every night at 4:15 AM when there are new commits. Commits that already failed once are not retried until something new lands | Yes |
| **Roll back last upgrade…** | Puts the previous images back, with no downtime. A tick box also restores both databases from the backup taken just before the upgrade | Yes |

While a job runs, the page shows the current phase, a checklist that fills in with PASS or FAIL, and the live log. The history table at the bottom lists every run.

Only one job runs at a time; a second one started while the first runs exits straight away with `another ocs-upgrade run is in progress`.

### From a terminal

Every button starts a systemd user job, so the same jobs run from a shell on cockpit:

```bash
systemctl --user start ocs-upgrade@deploy      # Upgrade now
systemctl --user start ocs-upgrade@rehearse    # Rehearse only
systemctl --user start ocs-upgrade@rollback    # Roll back code only
systemctl --user start ocs-upgrade@rollback-db # Roll back code and databases
systemctl --user start ocs-upgrade@redeploy    # Rebuild and swap the commit that is already deployed
systemctl --user start ocs-upgrade@heal        # Point nginx at healthy containers, clear leftovers

journalctl --user -fu ocs-upgrade@deploy       # follow a job
~/ocs-upgrade/bin/ocs-upgrade status --fetch   # everything the page shows, as JSON
```

Two options exist only on the command line. Run them directly, in the background so a dropped SSH session does not stop them:

```bash
# Upgrade one app only
nohup ~/ocs-upgrade/bin/ocs-upgrade run deploy --only flask > /dev/null 2>&1 &

# A migration deletes rows from a table on purpose (otherwise any lost row stops the run)
nohup ~/ocs-upgrade/bin/ocs-upgrade run deploy --allow-row-loss old_table > /dev/null 2>&1 &
```

The log of every run is in `~/ocs-upgrade/runs/<date_time>/run.log`.

## Read the result

| Banner | Meaning | Production |
|---|---|---|
| **Upgraded** | Every check passed on both apps | On the new commits |
| **Nothing new** | Both apps already run the newest commit | Unchanged |
| **Rehearsal passed** | Rehearse only finished with every check green | Unchanged |
| **Stopped safely** | A check failed before the swap: preflight, backup, build, unit tests or rehearsal. The message names the check | Unchanged |
| **Needs a decision** | The change needs a person; see the next section | Unchanged |
| **Rolled back** | A check failed after the swap; the old image and the database backup are back | On the old commits |
| **Failed** | Something broke after the swap that the tool could not undo cleanly. Read the run log and check the sites now | Check it |
| **Skipped** | Nightly run only: these commits already failed once | Unchanged |

If a run stops after one app is upgraded, that app stays upgraded and the message says so.

## When it stops for a decision

| Message starts with | Why it stops | What to do |
|---|---|---|
| `the checkout is on a detached HEAD` | Someone pinned the app to an older commit by hand | Find out why (see the runbook's 2026-11-26 entry), then `git checkout master` (or `main`) |
| `the checkout is on branch …` / `has no upstream` | The server checkout is not on `master` (Spring) or `main` (Flask) | Check out the right branch |
| `the server has commits that are not upstream` | Someone committed on the server | Push those commits upstream through a PR, or drop them |
| `files edited by hand on the server are also changed upstream` | A local edit would be overwritten | Commit the edit upstream, or `git checkout -- <file>` on the server |
| `flask: new NOT NULL column(s) need a decision` | Existing rows need a value for the new column; the wrong one can, for example, deactivate every account | Pick the value, then upgrade by hand with `db_upgrade.py --fill table.column=value` ([runbook](/documentation/deploy-runbook)) |
| `flask: db_upgrade.py cannot add` / `needs a rebuild` | The schema change cannot be applied in place | Follow the rebuild steps in the runbook |
| `lost rows` in a table | The new code deletes rows, on purpose or by mistake | If on purpose, rerun with `--allow-row-loss <table>`; if not, fix the code |
| `people lost roles` / `no admins left` | A migration broke the roles data | Fix the code; the run stopped on the copy, nothing changed |

Anything else that stops a run (disk, swap, a failing unit test, an app that does not start on the copy) is a plain **Stopped safely**, and the run log has the detail.

## Roll back

**Roll back last upgrade…** on the page, or `ocs-upgrade@rollback`, puts back the images that were running before the last upgrade, through the same no-downtime swap, and returns the checkouts to their old commits. Data is not touched. This is the right choice almost every time: migrations only add tables and columns, and the old code ignores them.

Tick **Also restore the databases** (or run `ocs-upgrade@rollback-db`) only when data was damaged. It restores Spring's SQLite file and Flask's MySQL database from the backup taken right before the upgrade. **Anything users saved since that backup is lost.** Spring's file is swapped while a bridge container serves from a copy, so even this rollback has no downtime.

An automatic rollback (banner **Rolled back**) always restores the database, because it happens within minutes of the backup.

## How it is built

```
  Browser ── cockpit.opencodingsociety.com ── "App upgrades" page
                                                   │  cockpit.spawn, as user ubuntu
                                                   ▼
             systemctl --user start ocs-upgrade@<job>.service      (survives a closed browser)
                                                   │
                                                   ▼
             ~/ocs-upgrade/bin/ocs-upgrade run <job>               (Python 3, standard library only)
                │                 │                   │                        │
                ▼                 ▼                   ▼                        ▼
         git in ~/open/     docker build/run     /etc/nginx/conf.d/      ~/upgrade_backups/<run>/
         spring, flask      compose up -d        ocs-upstreams.conf      ~/ocs-upgrade/state/, runs/
```

| Part | What it is |
|---|---|
| **Cockpit page** | Plain HTML and JavaScript in `~/.local/share/cockpit/ocs-upgrade/`. It runs `ocs-upgrade status` for what it shows, tails the run log, and starts jobs with `systemctl --user`. It never runs an upgrade step itself |
| **systemd units** | `ocs-upgrade@.service` runs one job (`Type=oneshot`, 3 hour limit). `ocs-upgrade-auto.timer` starts `@auto` at 4:15 AM when switched on. `ocs-upgrade-heal.timer` starts `@heal` 3 minutes after every boot. Linger is enabled, so they run with nobody logged in |
| **`ocs-upgrade`** | One Python file. It holds a lock (one job at a time), writes `state/status.json` after every check for the page, and logs to `runs/<run>/run.log` |
| **nginx upstreams** | The site files proxy to named upstreams (`ocs_spring`, `ocs_spring_chat`, `ocs_flask`) instead of fixed ports. The tool rewrites only `ocs-upstreams.conf`, tests it with `nginx -t`, and reloads gracefully |
| **Docker** | Candidate images are tagged `:ocs-candidate` and labelled with their commit. The image that was running is tagged `:ocs-previous` for rollback. Rehearsals run on an internal network named `ocs-rehearsal` that has no internet |

## What happens during an upgrade

Steps 1 to 4 never touch production; a failure there leaves the site exactly as it was. From step 5 on, any failure triggers the automatic rollback.

| Step | Spring | Flask |
|---|---|---|
| **1. Preflight** | 6 GB free disk, swap on, 1.5 GB of memory plus swap free; nginx uses the upstreams; both apps answer; spare ports free. The checkout is on `master`, with no server commits and no hand edits that upstream also changes | The same, for `main` |
| **2. Backup** | SQLite online backup (safe while the app writes), converted so it needs no `-wal` file, `integrity_check`, table and person counts | `mysqldump` of RDS, checked for `Dump completed` and for every table |
| **3. Build** | Fresh clone at the new commit plus the server's untracked files and `.env`; `.dockerignore` always excludes `volumes/` and `backups/`; `docker build` runs the unit tests. The build is cancelled if production stops answering for 90 s. Sidecars (Spring's `code_runner`; Flask's `socketio` and `code_runner`) are rebuilt only when their folder changed | Fresh clone and `docker build` |
| **4. Rehearsal** | The new image boots on a copy of the backup, with no internet. AI grading jobs are held off | The dump is loaded into a scratch MySQL 8.4 (proving the backup restores), then `db_upgrade.py --check` and the upgrade run on it, then the new image boots on it |
| **4. Checks on the copy** | Answers on `/` and `/api/person/get`; no fatal lines in the startup log; every table, column and row kept; nobody lost roles; admins still exist | Answers on `/` and `/api/id`; no fatal lines; schema up to date afterwards; every table, column and row kept |
| **5. Cutover** | Fresh backup, then [the swap](#the-swap-with-no-downtime) | Fresh dump, `db_upgrade.py` on production (with its own backup file), then the swap |
| **6. Verify for 45 s** | Healthy locally and publicly, 0 restarts, no fatal log lines, live data compared with the cutover backup | The same, plus `db_upgrade.py --check` is clean |
| **7. Finish** | Fast-forward the checkout, `docker image prune`, keep the last 10 backup folders | The same |

## The swap with no downtime

Before, a deploy meant `docker compose up -d --build`, and Spring was down for about 40 seconds while its new container started. Now a second copy answers while the live one restarts.

The site files point at an upstream with a backup server on a spare port:

```nginx
upstream ocs_spring {
    server 127.0.0.1:8585  max_fails=0;          # spring-web-1, the live container
    server 127.0.0.1:18585 max_fails=0 backup;   # spare port, empty except during a swap
}
```

For each app, one at a time:

1. Start a **bridge** container from the new image on the spare port (`18585` and `18589` for Spring, `18587` for Flask), with the live container's environment and data, and wait until it is healthy.
2. Swap the two lines in the upstream so the bridge is first, `nginx -t`, graceful reload. Requests in flight finish on the old container; new ones go to the bridge. Check the public URL.
3. Recreate the live container on the new image (`docker compose up -d --no-build --force-recreate web`) and wait until it is healthy.
4. Swap the upstream back, reload, check the public URL, remove the bridge.

A rollback uses the same swap with the old image. If the server reboots in the middle, the heal job puts nginx back on the live containers and removes leftovers.

## Checks, and the incident each one comes from

| Incident | Check that now prevents it |
|---|---|
| 2026-11-20: the Spring build ran the server out of memory; 20 minute outage | Swap and free memory checked first; the build is cancelled if production stops answering |
| 2026-11-17: the build copied 4.7 GB of backups into the image and filled the disk | Builds from a clean clone; `.dockerignore` enforced; 6 GB free required; old images pruned |
| 2026-11-17: roles moved to `person.roles_json` | Every run checks that nobody lost roles and that admins remain, on the copy and live |
| NOT NULL column with an "off" default deactivates every account | New NOT NULL columns stop the run for a person |
| 2026-11-17: an untracked file blocked `git pull` | Untracked files that the update adds are moved into the backup folder |
| 2026-11-26: Spring pinned by hand to an old commit | A detached HEAD stops the run |
| The rollback point was the commit on disk, not the one running | Rollback uses the image that was actually running, tagged `:ocs-previous` |
| `cp` of a SQLite file misses the WAL | SQLite online backup plus `integrity_check` |
| `source .env` broke and exported secrets | The environment comes from `docker compose config` |
| SSH blocked, pastes mangled in the web terminal | One button in the web console; nothing to paste |
| About 40 seconds of Spring downtime on every deploy | The bridge swap |

## Files on cockpit

| Path | What it holds |
|---|---|
| `~/ocs-upgrade/bin/ocs-upgrade` | The tool |
| `~/ocs-upgrade/state/` | `status.json` (current or last run), `history.jsonl`, `last_deploy.json` (what rollback restores), `nginx.json` |
| `~/ocs-upgrade/runs/<run>/` | `run.log`, build logs, rehearsal logs, schema reports; the last 30 runs |
| `~/upgrade_backups/<run>/` | Database backups; the last 10 runs made by the tool are kept |
| `/etc/nginx/conf.d/ocs-upstreams.conf` | The generated upstreams |
| `~/ocs-upgrade/nginx-backup/<date_time>/` | The site files as they were before the switch to upstreams |
| `~/.config/systemd/user/` | `ocs-upgrade@.service`, `ocs-upgrade-auto.timer`, `ocs-upgrade-heal.timer` |
| `~/.local/share/cockpit/ocs-upgrade/` | The App upgrades page |
| `~/ocs-upgrade-src/` | Working copy of the source, tests and installer (from OCS-Kit's `upgrade/`) |

## Install, update and test the tool

The source is in the `upgrade/` folder of [OCS-Kit](https://github.com/Open-Coding-Society/OCS-Kit-Vanilla) (added in [OCS-Kit-Vanilla#3](https://github.com/Open-Coding-Society/OCS-Kit-Vanilla/pull/3)), with a working copy in `~/ocs-upgrade-src/` on cockpit: `bin/ocs-upgrade`, `cockpit/` (the page), `systemd/` (the units), `tests/`, `install.sh` and a README. To change it, edit there and reinstall:

```bash
cd ~/ocs-upgrade-src
python3 -m unittest discover -s tests -v     # 19 tests: data comparison, schema rules, SQLite backup, nginx rewrite
./install.sh --skip-nginx                    # runs the tests, then installs the tool, units and page
```

`install.sh` without `--skip-nginx` also switches the nginx site files to the upstreams. That was done once on 2026-12-15. To see what it would change, or to undo it:

```bash
~/ocs-upgrade/bin/ocs-upgrade setup-nginx --dry-run
~/ocs-upgrade/bin/ocs-upgrade setup-nginx --undo      # restores the files from nginx-backup/
```

A new nginx site that proxies to Spring or Flask should use `proxy_pass http://ocs_spring;` (or `ocs_flask`, `ocs_spring_chat`) rather than a port, or it will go down during swaps.

After a change to the tool, click **Rehearse only** before the next real upgrade.

## Limits

- **A database rollback loses recent writes.** Code-only rollback keeps all data.
- **The checks cannot see every bug.** A page that loads but shows the wrong thing passes. Roll back if you find one after an upgrade.
- **Spring starts twice per deploy** (bridge, then live), so anything Spring does at startup runs twice. Nothing it does today is harmful to repeat; keep it that way.
- **Sidecars are not bridged.** Flask's `socketio` and the code runners restart for a few seconds when their folder changes, and open websocket connections reconnect once.
- **Host changes are still manual:** a new nginx block, a new port, a new `.env` value.
- **The 2 AM cron** that copies `sqlite.db` into `~/open/spring/volumes/backups` is separate from this tool, copies without the WAL, and has no retention (7 GB on 2026-12-15).

## Run history

| Date | Spring | Flask | Result |
|---|---|---|---|
| 2026-12-15 | `e7b05667` → `0a6d57f4` (48 commits): `similarity_flag`, `similarity_scan` | `be513f7` → `8b8117c` (12 commits): `jarvis_events`, `jarvis_state` | Upgraded in 13 minutes; 205 unit tests passed; 285 people, 6 admins, 0 lost roles; 312 of 312 outside probes answered, no downtime |

</div>
</div>
{% endraw %}
