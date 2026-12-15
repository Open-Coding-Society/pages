#!/usr/bin/env python3
"""
toolchain_agent
---------------
Local agent for Toolchain Trail. Works on macOS, Windows, Linux and WSL, using
only the Python standard library (nothing to pip install).

How it fits together (one-time device pairing, once for the whole trail):
  1. At the first station, the signed-in game gets a pairing code from the
     Spring backend. The code works once and expires in 5 minutes.
  2. The student runs this agent and pastes the code. The code is read
     without echoing, like a password.
  3. The agent exchanges the code for an agent token that only works for that
     student's trail session. The token is kept in memory, never written to disk.
  4. The agent then keeps running in the background, so the student can keep
     using the same terminal to install tools. Each time the game asks for a
     station to be checked, the agent runs that station's real commands and
     sends the results with "Authorization: Bearer <agent-token>". The backend
     decides pass/fail.
  5. Before each check the agent re-reads the PATH a new terminal would get, so
     tools installed after it started are found without restarting it.
     If a check fails, the agent re-runs just the failed checks every few seconds
     and reports again when something changed, so a fix shows up in the game by
     itself. It stops after WATCH_LIMIT_SECONDS; turn it off with --no-watch.
  6. The game polls the backend and updates the quest when the station is verified.
  7. After pairing, the student's own shell reopens with a live status bar under it
     (toolchain_terminal.py). It works like any terminal; "exit" leaves it and the
     agent keeps running. Its words and settings come from the backend
     (GET /api/toolchain/terminal). Where that cannot run (Windows outside WSL, piped
     output, an older backend), or with --plain, the agent only prints its messages.

Usage (run it from inside your cloned pages repository):
    Students:             bash scripts/toolchain_agent.sh   (checks for Python first)
    macOS / Linux / WSL:  python3 scripts/toolchain_agent.py
    Windows (PowerShell): py scripts\\toolchain_agent.py
    Local backend:        python3 scripts/toolchain_agent.py --server http://localhost:8585
    Stop the agent:       python3 scripts/toolchain_agent.py --stop
    Reopen the status bar without pairing again: add --terminal
    Keep it in this window instead of the background: add --foreground

The check ids below must match ToolchainStationRules.java in blueprint-spring.
"""

import argparse
import difflib
import getpass
import http.client
import json
import os
import platform
import re
import secrets
import shutil
import ssl
import subprocess
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Callable, Collection, Dict, List, Optional, Tuple
from urllib.parse import urlparse

import toolchain_content
import toolchain_status
import toolchain_terminal

DEFAULT_SERVER = "https://spring.opencodingsociety.com"
COMMAND_TIMEOUT_SECONDS = 30
MAX_OUTPUT_LENGTH = 4000  # the backend keeps at most this much per check
REQUEST_TIMEOUT_SECONDS = 20
DEFAULT_POLL_SECONDS = 2.0  # how often the agent asks which station the game wants checked; --poll-seconds overrides
LOGIN_SHELL_TIMEOUT_SECONDS = 15
MAX_PARALLEL_CHECKS = 8
# After a failed check: how often to re-run the failed checks, and when to give up.
WATCH_SECONDS = 5.0
WATCH_NETWORK_SECONDS = 20.0  # gentler when a failed check contacts GitHub
WATCH_LIMIT_SECONDS = 30 * 60
NETWORK_CHECKS = ("remote-branch",)
# Holds the id of the one background agent that should be running. Starting a new
# agent rewrites it and --stop deletes it; an agent that finds a different id exits.
# Nothing is killed by process id, so a stale file can never stop an unrelated program.
RUN_FILE = Path.home() / ".toolchain-agent-run"
LOG_FILE = Path.home() / ".toolchain-agent.log"
PATH_MARKER = "__TOOLCHAIN_TRAIL_PATH__"
# apt updates this folder's timestamp on every "apt update", even when nothing changed.
# (The list files themselves keep the server's dates, so they can't show when apt last ran.)
APT_LISTS_DIR = Path("/var/lib/apt/lists/partial")
# Systems where the agent reports whether apt is up to date; the backend decides which must be.
APT_SYSTEMS = ("linux", "wsl")
PROJECT_FOLDER = ("opencs", "pages")  # under the home folder; matches toolchain.project-folder in Spring
MAC_VSCODE_APP = "Visual Studio Code.app"

# (exit code, combined stdout + stderr)
CommandResult = Tuple[int, str]


def detect_os() -> str:
    """macos, windows, linux, or wsl (Linux running inside Windows)."""
    system = platform.system()
    if system == "Darwin":
        return "macos"
    if system == "Windows":
        return "windows"
    if os.environ.get("WSL_DISTRO_NAME") or os.environ.get("WSL_INTEROP"):
        return "wsl"
    try:
        if "microsoft" in Path("/proc/version").read_text(errors="replace").lower():
            return "wsl"
    except OSError:
        pass
    return "linux"


def run_command(command: List[str], cwd: Optional[Path] = None) -> CommandResult:
    """Run one read-only command; a missing tool or a hang is a failed check, not a crash."""
    # shutil.which finds code.cmd, gem.bat, etc. on Windows (it applies PATHEXT).
    executable = shutil.which(command[0])
    if executable is None:
        return 127, f"command not found: {command[0]}"
    env = dict(os.environ, GIT_TERMINAL_PROMPT="0")  # never hang on a git password prompt
    try:
        completed = subprocess.run(
            [executable] + command[1:],
            cwd=str(cwd) if cwd else None,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=COMMAND_TIMEOUT_SECONDS,
            env=env,
            stdin=subprocess.DEVNULL,
            # The background agent has no console; without this, Windows flashes one per check.
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
    except subprocess.TimeoutExpired:
        return 124, f"timed out after {COMMAND_TIMEOUT_SECONDS}s"
    except OSError as error:
        return 126, f"could not run {command[0]}: {error}"
    return completed.returncode, (completed.stdout or "") + (completed.stderr or "")


# Addresses copied from the instructions without being changed. They are nobody's real
# email, so they are sent as they are: the backend must see them to refuse them.
PLACEHOLDER_EMAIL = re.compile(r"^(you|your[-._]?(e?mail|name))@|@(example\.(com|org|net)|yourdomain)\b", re.IGNORECASE)
URL_CREDENTIALS = re.compile(r"(://)[^/@\s]+@")


def redact_email(output: str) -> str:
    """Send only enough to show an email is set: 'ada@school.org' -> 'a***@school.org'."""
    value = output.strip()
    if "@" not in value or PLACEHOLDER_EMAIL.search(value):
        return value
    local, _, domain = value.partition("@")
    return f"{local[:1]}***@{domain}"


def redact_url_credentials(output: str) -> str:
    """A remote like https://user:token@github.com/... must not leave the computer with its token."""
    return URL_CREDENTIALS.sub(r"\1", output)


Runner = Callable[[List[str], Optional[Path]], CommandResult]


def check_working_folder() -> CommandResult:
    try:
        return 0, str(Path.cwd())
    except OSError:  # deleted or moved since the agent started
        return 1, "The folder the agent was started in no longer exists."


def check_pages_clone(repo: Path, runner: Runner) -> CommandResult:
    """Where the pages clone is. Also finds one made in the right place after the agent started."""
    command = ["git", "rev-parse", "--show-toplevel"]
    started_in = runner(command, repo)
    in_place = started_in[0] == 0 and Path(started_in[1].strip()).parts[-2:] == PROJECT_FOLDER
    expected = Path.home().joinpath(*PROJECT_FOLDER)
    if not in_place and (expected / ".git").exists():
        return runner(command, expected)
    return started_in


def check_editor(runner: Runner) -> CommandResult:
    code = runner(["code", "--version"], None)
    if code[0] == 0:
        return code
    cursor = runner(["cursor", "--version"], None)
    if cursor[0] == 0:
        return cursor
    app_folders = (Path("/Applications"), Path.home() / "Applications")
    if code[0] == 127 and detect_os() == "macos" and any((folder / MAC_VSCODE_APP).exists() for folder in app_folders):
        return 127, "VS Code is installed, but its code command is not on your PATH yet."
    return code


def check_git_identity(key: str, repo: Path, runner: Runner) -> CommandResult:
    """The global user.name or user.email; when it is missing, look for how the command went wrong."""
    code, output = runner(["git", "config", "--global", key], None)
    if code in (0, 124, 126, 127):  # set, or git itself could not run
        return code, output
    local_code, local = runner(["git", "config", "--local", key], repo)
    if local_code == 0 and local.strip():
        return code, f"{key} is set for one project only. Run the command again with --global."
    # Only setting names are read here, never their values.
    _, names = runner(["git", "config", "--global", "--name-only", "--list"], None)
    misspelled = difflib.get_close_matches(key, names.split(), n=1, cutoff=0.8)
    if misspelled:
        return code, f"You set {misspelled[0]}, but the setting is spelled {key}."
    return code, output


# Stations the boss station runs again; must match FINAL_CHECK_STATIONS in ToolchainStationRules.java.
FINAL_CHECK_STATIONS = ("terminal-town-gate", "compiler-canyon-forge", "editor-isle-tower", "git-village-hall")


def collect_evidence(station_id: str, repo: Path, runner: Optional[Runner] = None,
                     os_name: Optional[str] = None, only: Optional[Collection[str]] = None) -> List[Dict]:
    """Run a station's commands side by side and return [{id, exitCode, output}] in a fixed order.

    os_name adds the apt checks on Linux and WSL; `only` limits the run to those check ids.
    """
    checks = [(check_id, run) for check_id, run in station_checks(station_id, repo, runner or run_command, os_name)
              if only is None or check_id in only]
    if not checks:
        return []
    with ThreadPoolExecutor(max_workers=MAX_PARALLEL_CHECKS) as pool:
        results = list(pool.map(lambda check: check[1](), checks))
    return [{"id": check_id, "exitCode": code, "output": redact_url_credentials(output)[:MAX_OUTPUT_LENGTH]}
            for (check_id, _), (code, output) in zip(checks, results)]


Check = Tuple[str, Callable[[], CommandResult]]


def station_checks(station_id: str, repo: Path, run: Runner, os_name: Optional[str] = None) -> List[Check]:
    """The predefined, read-only checks of one station. The server can only name a station, never a command."""
    python = [sys.executable]  # the Python 3 running this agent; python3 is not on PATH on Windows

    def git_email() -> CommandResult:
        code, email = check_git_identity("user.email", repo, run)
        return code, redact_email(email) if code == 0 else email

    if station_id == "terminal-town-gate":
        checks: List[Check] = [
            ("working-folder", check_working_folder),
            ("pages-clone", lambda: check_pages_clone(repo, run)),  # the backend checks it is opencs/pages
        ]
        if os_name in APT_SYSTEMS:  # the first station also shows whether the system is updated
            checks = system_update_checks(run) + checks
        return checks
    if station_id == "compiler-canyon-forge":
        return [
            ("python", lambda: run(python + ["--version"], None)),
            ("pip", lambda: run(python + ["-m", "pip", "--version"], None)),
            ("ruby", lambda: run(["ruby", "-v"], None)),
            ("bundler", lambda: run(["bundle", "-v"], None)),
            ("rubygems", lambda: run(["gem", "--version"], None)),
        ]
    if station_id == "editor-isle-tower":
        return [("editor", lambda: check_editor(run))]
    if station_id == "git-village-hall":
        return [
            ("git", lambda: run(["git", "--version"], None)),
            ("git-name", lambda: check_git_identity("user.name", repo, run)),
            ("git-email", git_email),
        ]
    if station_id == "github-gateway-arch":
        return [
            ("github-remote", lambda: run(["git", "remote", "-v"], repo)),
            ("remote-branch", lambda: run(["git", "ls-remote", "--heads", "origin"], repo)),
        ]
    if station_id == "build-bridge":
        return [("bundle-check", lambda: run(["bundle", "check"], repo))]
    if station_id == "integration-summit":
        # The finish line re-checks the pages clone and every tool (not apt); it never commits or pushes.
        return [check for station in FINAL_CHECK_STATIONS for check in station_checks(station, repo, run)]
    raise ValueError(f"This agent does not know the station '{station_id}'. Update your pages repository.")


def system_update_checks(run: Runner) -> List[Check]:
    """How long ago apt refreshed its package lists, and how many upgrades are still waiting."""
    def refreshed() -> CommandResult:
        try:
            return 0, str(int(time.time() - APT_LISTS_DIR.stat().st_mtime))
        except OSError:
            return 1, "apt has not refreshed its package lists on this computer. Run: sudo apt update"

    def upgrades() -> CommandResult:
        # LC_ALL=C keeps apt's summary in English whatever language the computer uses.
        code, output = run(["env", "LC_ALL=C", "apt-get", "-s", "upgrade"], None)
        summary = [line for line in output.splitlines() if " upgraded, " in line]
        return (code, summary[-1]) if code == 0 and summary else (code, output)

    return [("apt-lists-refreshed", refreshed), ("apt-upgrades", upgrades)]


def same_answer(before: Dict, after: Dict) -> bool:
    """Whether a re-run check answered as before. apt's age grows every second, so only a refresh counts."""
    if before["id"] == "apt-lists-refreshed" and before["exitCode"] == after["exitCode"] == 0:
        return int(after["output"]) >= int(before["output"])
    return before == after


class AgentError(Exception):
    """A problem to show the student in one line, without a traceback."""

    def __init__(self, message: str, status: Optional[int] = None):
        super().__init__(message)
        self.status = status  # HTTP status when the server refused the request


def require_safe_server(server: str) -> str:
    """Evidence goes over HTTPS; plain http is only allowed to a backend on this computer."""
    parsed = urlparse(server)
    local = parsed.hostname in ("localhost", "127.0.0.1", "::1")
    if parsed.scheme == "https" or (parsed.scheme == "http" and local):
        return server.rstrip("/")
    raise AgentError("The server must use https:// (http:// is only allowed for localhost).")


def post_json(url: str, body: Dict, token: Optional[str] = None) -> Dict:
    return request_json("POST", url, body, token)


def get_json(url: str, token: Optional[str] = None) -> Dict:
    return request_json("GET", url, None, token)


def request_json(method: str, url: str, body: Optional[Dict], token: Optional[str]) -> Dict:
    headers = {"Accept": "application/json", "User-Agent": "toolchain-trail-agent/2"}
    data = None
    if body is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(body).encode("utf-8")
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=REQUEST_TIMEOUT_SECONDS) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        try:
            message = json.loads(error.read().decode("utf-8")).get("error")
        except (ValueError, AttributeError):
            message = None
        raise AgentError(message or f"The server answered HTTP {error.code}.", error.code) from None
    except urllib.error.URLError as error:
        if isinstance(error.reason, ssl.SSLCertVerificationError):
            hint = ""
            if detect_os() == "macos":
                hint = " On macOS with Python from python.org, run 'Install Certificates.command' in your Python folder."
            raise AgentError("Python could not verify the server's HTTPS certificate." + hint) from None
        raise AgentError(f"Could not reach {url}: {error.reason}") from None
    except (OSError, http.client.HTTPException) as error:  # dropped or timed out while answering
        raise AgentError(f"The connection to the server was lost ({type(error).__name__}).") from None
    except ValueError:  # e.g. a Wi-Fi sign-in page instead of the API
        raise AgentError("The server sent an answer the agent could not read. Check your internet connection.") from None


def login_shell_path() -> Optional[str]:
    """The PATH a brand-new terminal would get, or None if it can't be read."""
    if platform.system() == "Windows":
        return windows_registry_path()
    shell = os.environ.get("SHELL") or "/bin/sh"
    # Load the startup files a new terminal window does: macOS Terminal opens login
    # shells (.zprofile and .zshrc), Linux terminals open interactive ones (.bashrc).
    flags = "-ilc" if platform.system() == "Darwin" else "-ic"
    try:
        completed = subprocess.run([shell, flags, f'printf "%s%s" "{PATH_MARKER}" "$PATH"'],
                                   capture_output=True, text=True, errors="replace",
                                   stdin=subprocess.DEVNULL, timeout=LOGIN_SHELL_TIMEOUT_SECONDS)
    except (OSError, subprocess.SubprocessError):
        return None
    _, marker, path = completed.stdout.rpartition(PATH_MARKER)
    return path.strip() if marker and path.strip() else None


def windows_registry_path() -> Optional[str]:
    """System PATH plus user PATH, as Windows hands them to a new terminal."""
    import winreg  # Windows only
    keys = [(winreg.HKEY_LOCAL_MACHINE, r"SYSTEM\CurrentControlSet\Control\Session Manager\Environment"),
            (winreg.HKEY_CURRENT_USER, "Environment")]
    parts = []
    for root, name in keys:
        try:
            with winreg.OpenKey(root, name) as key:
                parts.append(os.path.expandvars(winreg.QueryValueEx(key, "Path")[0]))
        except OSError:
            continue
    return os.pathsep.join(parts) or None


def merge_path(fresh: str, current: str) -> str:
    """Fresh entries first, then any current ones they don't already include."""
    merged: List[str] = []
    for entry in fresh.split(os.pathsep) + current.split(os.pathsep):
        if entry and entry not in merged:
            merged.append(entry)
    return os.pathsep.join(merged)


def refresh_path() -> None:
    """Pick up tools installed since the agent started, without restarting it."""
    fresh = login_shell_path()
    if fresh:
        os.environ["PATH"] = merge_path(fresh, os.environ.get("PATH", ""))


def print_results(view: Dict) -> None:
    for check in view.get("checks") or []:
        mark = "PASS" if check.get("passed") else "FAIL"
        print(f"  {mark}  {check.get('label')}")
        if not check.get("passed"):
            for line in (check.get("reason"), check.get("detail")):
                if line:
                    print(f"        {line}")


class Watch:
    """The failed checks of one station, re-run until the student's fix changes their result."""

    def __init__(self, station_id: str, os_name: str, evidence: List[Dict], view: Dict):
        failed = {check.get("id") for check in view.get("checks") or [] if not check.get("passed")}
        self.station_id = station_id
        self.os_name = os_name
        self.failed = [item for item in evidence if item["id"] in failed]
        self.failed_ids = [item["id"] for item in self.failed]
        network = any(check_id in NETWORK_CHECKS for check_id in self.failed_ids)
        self.interval = WATCH_NETWORK_SECONDS if network else WATCH_SECONDS

    def changed_evidence(self, repo: Path) -> Optional[List[Dict]]:
        """The station's full evidence if a failed check now answers differently, else None."""
        refresh_path()
        again = collect_evidence(self.station_id, repo, os_name=self.os_name, only=self.failed_ids)
        if len(again) == len(self.failed) and all(map(same_answer, self.failed, again)):
            return None
        return collect_evidence(self.station_id, repo, os_name=self.os_name)


def check_station(server: str, session_id: str, token: str, station_id: str, os_name: str, repo: Path) -> Optional[Watch]:
    """Run one station's commands and send them. Returns what to watch when something failed."""
    print(f"\nChecking {station_id}...")
    refresh_path()
    evidence = collect_evidence(station_id, repo, os_name=os_name)
    return send_evidence(server, session_id, token, station_id, os_name, evidence)


def send_evidence(server: str, session_id: str, token: str, station_id: str, os_name: str,
                  evidence: List[Dict]) -> Optional[Watch]:
    """Send results, print what the server decided, and return what to watch when something failed."""
    try:
        view = post_json(f"{server}/api/toolchain/sessions/{session_id}/results",
                         {"os": os_name, "stationId": station_id, "checks": evidence}, token=token)
    except AgentError as error:
        if error.status == 409:  # the student moved to another station while this ran
            print("  The game moved on to another station; skipping these results.")
            return None
        raise
    print_results(view)
    if view.get("status") == "VERIFIED":
        print("  Station verified! Go back to the game.")
        return None
    print("  Fix the FAIL items, then click Check again in the game.")
    if any(item["exitCode"] == 127 for item in evidence):
        print("  (A command was not found. Install it; the agent finds newly installed tools on its own.)")
    watch = Watch(station_id, os_name, evidence, view)
    return watch if watch.failed else None


def serve(server: str, session_id: str, token: str, os_name: str, repo: Path,
          poll_seconds: float = DEFAULT_POLL_SECONDS, sleep: Callable[[float], None] = time.sleep,
          still_wanted: Callable[[], bool] = lambda: True, watch_failures: bool = True,
          clock: Callable[[], float] = time.monotonic,
          on_status: Callable[[str, Optional[Dict]], None] = lambda link, view: None) -> int:
    """Wait for check requests from the game until the token expires or the agent is stopped.

    on_status hears, on every poll, whether the server answered and what it said.
    """
    last_request = None
    offline = False
    watch: Optional[Watch] = None
    watch_until = next_watch = 0.0
    while True:
        if not still_wanted():  # --stop was run, or a newer agent took over
            print("Agent stopped.")
            return 0
        try:
            view = get_json(f"{server}/api/toolchain/sessions/{session_id}/next", token=token)
            if offline:
                print("Connected to the server again.")
                offline = False
            on_status(toolchain_status.CONNECTED, view)
        except AgentError as error:
            if error.status == 401:
                on_status(toolchain_status.ENDED, None)
                print("This pairing has ended. Run the agent again and use Pair a new agent in the game.")
                return 1
            if not offline:  # Wi-Fi blip or server restart: keep trying quietly
                print(f"Lost contact with the server ({error}). Retrying...")
                offline = True
            on_status(toolchain_status.OFFLINE, None)
            sleep(poll_seconds)
            continue

        station_id = view.get("stationId")
        request_id = (station_id, view.get("requestedAt"))
        requested = view.get("status") == "CHECKING" and request_id != last_request
        if watch and (station_id != watch.station_id or view.get("status") == "VERIFIED" or clock() > watch_until):
            watch = None  # the student moved on, passed, or left it for a long time
        try:
            if requested:
                last_request = request_id
                failed = check_station(server, session_id, token, station_id, os_name, repo)
                watch = failed if watch_failures else None
                watch_until = clock() + WATCH_LIMIT_SECONDS
                next_watch = clock() + (watch.interval if watch else 0)
                print("\nWaiting for the next station...")
            elif watch and clock() >= next_watch:
                started = clock()
                evidence = watch.changed_evidence(repo)
                # Rest at least four times as long as the checks took, so a slow computer stays usable.
                next_watch = clock() + max(watch.interval, 4 * (clock() - started))
                if evidence:
                    print(f"\nSomething changed at {station_id}. Checking again...")
                    watch = send_evidence(server, session_id, token, station_id, os_name, evidence)
        except AgentError as error:
            if error.status == 401:
                on_status(toolchain_status.ENDED, None)
                print("This pairing has ended. Run the agent again and use Pair a new agent in the game.")
                return 1
            if error.status is None:  # the network dropped the results, not the server: try again
                if requested:
                    last_request = None
                print(f"Could not send results: {error} Trying again...")
            else:
                print(f"Could not send results: {error} Click Check again in the game to retry.")
        except ValueError as error:  # a station newer than this copy of the agent
            print(f"  {error}")
        sleep(poll_seconds)


def stop_command() -> str:
    python = "py" if platform.system() == "Windows" else "python3"
    return f"{python} scripts/toolchain_agent.py --stop"


def current_run_id() -> Optional[str]:
    """The id of the background agent that should be running, or None."""
    try:
        return RUN_FILE.read_text().strip() or None
    except OSError:
        return None


def is_current_run(run_id: str) -> bool:
    return current_run_id() == run_id


def fetch_terminal_content(server: str) -> Optional[toolchain_content.TerminalContent]:
    """The terminal's words and settings from the backend, or None if it has none (an older server)."""
    try:
        body = get_json(f"{server}/api/toolchain/terminal")
        content = toolchain_content.parse_content(body)
    except (AgentError, ValueError):
        return None
    toolchain_content.save_content(body)
    return content


def open_status_terminal(content: toolchain_content.TerminalContent) -> None:
    toolchain_terminal.open_terminal(
        content, lambda: toolchain_status.read_status(current_run_id(), content.silent_seconds))


def stop_background_agent() -> bool:
    """Tell a background agent to exit. True if one was registered."""
    try:
        RUN_FILE.unlink()
        return True
    except FileNotFoundError:
        return False


def start_in_background(server: str, paired: Dict, repo: Path, poll_seconds: float,
                        watch_failures: bool = True) -> None:
    """Hand the pairing to a detached copy of this agent so the terminal is free again."""
    run_id = secrets.token_hex(16)
    RUN_FILE.write_text(run_id)  # any older background agent sees this and exits
    detach: Dict = {"start_new_session": True}  # survives closing the terminal window
    if platform.system() == "Windows":
        detach = {"creationflags": subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP}
    with open(LOG_FILE, "a", encoding="utf-8") as log:
        child = subprocess.Popen(
            [sys.executable, str(Path(__file__).resolve()), "--serve-paired",
             "--server", server, "--repo", str(repo), "--poll-seconds", str(poll_seconds)]
            + ([] if watch_failures else ["--no-watch"]),
            stdin=subprocess.PIPE, stdout=log, stderr=subprocess.STDOUT, **detach)
    # The token travels over a pipe, never on the command line or on disk.
    child.stdin.write(json.dumps({"runId": run_id, "sessionId": paired["sessionId"],
                                  "agentToken": paired["agentToken"]}).encode("utf-8"))
    child.stdin.close()


def serve_paired(server: str, repo: Path, poll_seconds: float, watch_failures: bool = True) -> int:
    """The background agent: read the pairing from the parent, then serve until stopped."""
    sys.stdout.reconfigure(line_buffering=True)  # so the log file updates as it goes
    handoff = json.loads(sys.stdin.read())
    run_id = handoff["runId"]
    print(f"\n--- Toolchain Trail agent started {time.strftime('%Y-%m-%d %H:%M:%S')} ---")
    try:
        return serve(server, handoff["sessionId"], handoff["agentToken"], detect_os(), repo,
                     poll_seconds=poll_seconds, still_wanted=lambda: is_current_run(run_id),
                     watch_failures=watch_failures,
                     on_status=lambda link, view: toolchain_status.write_status(run_id, link, view))
    finally:
        if is_current_run(run_id):
            stop_background_agent()


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Pair with Toolchain Trail and verify stations as you play.")
    parser.add_argument("--server", default=os.environ.get("TOOLCHAIN_SERVER", DEFAULT_SERVER),
                        help=f"backend URL (default {DEFAULT_SERVER})")
    parser.add_argument("--repo", default=".", help="repository the git and build checks run in (default: current folder)")
    parser.add_argument("--poll-seconds", type=float,
                        default=float(os.environ.get("TOOLCHAIN_POLL_SECONDS", DEFAULT_POLL_SECONDS)),
                        help=f"how often to ask the server for the next station (default {DEFAULT_POLL_SECONDS:g})")
    parser.add_argument("--foreground", action="store_true",
                        help="keep the agent in this window (Ctrl+C stops it) instead of the background")
    parser.add_argument("--no-watch", action="store_true",
                        help="after a failed check, wait for Check again instead of noticing the fix by itself")
    parser.add_argument("--stop", action="store_true", help="stop the background agent")
    parser.add_argument("--plain", action="store_true",
                        help="only print messages; do not open the terminal with the status bar")
    parser.add_argument("--terminal", action="store_true",
                        help="reopen the terminal with the status bar for an agent that is already running")
    parser.add_argument("--serve-paired", action="store_true", help=argparse.SUPPRESS)  # used by the background copy
    args = parser.parse_args(argv)
    repo = Path(args.repo).resolve()

    if args.stop:
        print("Stopping the background agent." if stop_background_agent() else "No background agent is running.")
        return 0

    if args.terminal:
        if current_run_id() is None:
            print("No background agent is running. Pair one first: run this again without --terminal.")
            return 1
        if not toolchain_terminal.can_open():
            print("The status bar is already open, or this terminal cannot show it.")
            return 1
        content = toolchain_content.load_saved_content()
        if content is None:
            print("The status bar has not been set up on this computer yet. Pair an agent first.")
            return 1
        open_status_terminal(content)
        return 0

    os_name = detect_os()
    try:
        server = require_safe_server(args.server)
        if args.serve_paired:
            return serve_paired(server, repo, args.poll_seconds, not args.no_watch)
        print(f"Toolchain Trail agent ({os_name}). Paste the pairing code from the game.", flush=True)  # may be a pipe: show it before the prompt
        code = getpass.getpass("Pairing code (hidden): ").strip()
        if not code:
            raise AgentError("No pairing code entered.")

        paired = post_json(f"{server}/api/toolchain/pair", {"pairingCode": code})
        if args.foreground:
            stop_background_agent()  # one agent at a time
            print("Paired! Leave this window open while you play. Press Ctrl+C to stop the agent.")
            return serve(server, paired["sessionId"], paired["agentToken"], os_name, repo,
                         poll_seconds=args.poll_seconds, watch_failures=not args.no_watch)
        start_in_background(server, paired, repo, args.poll_seconds, not args.no_watch)
        content = fetch_terminal_content(server) if not args.plain and toolchain_terminal.can_open() else None
        if content:
            open_status_terminal(content)
            return 0
        print("Paired! The agent is now running in the background for the rest of Toolchain Trail.")
        print("Keep using this terminal: run your install commands here, and the game updates when a failed check is fixed.")
        print(f"The agent's messages go to {LOG_FILE}. To stop it: {stop_command()}")
        return 0
    except AgentError as error:
        print(f"Error: {error}", file=sys.stderr)
        return 2
    except ValueError as error:
        print(f"Error: {error}", file=sys.stderr)
        return 2
    except (KeyboardInterrupt, EOFError):
        print("\nAgent stopped.")
        return 130


if __name__ == "__main__":
    sys.exit(main())
