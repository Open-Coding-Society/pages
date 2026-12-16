"""What the Toolchain Trail agent is doing, shared between its processes through a small file.

The background agent writes it on every poll; the terminal (toolchain_terminal.py) reads it.
It stays on this computer, is readable only by its owner, and never holds the agent token.
"""

import json
import os
import time
from pathlib import Path
from typing import Dict, Mapping, NamedTuple, Optional, Tuple

STATUS_FILE = Path.home() / ".toolchain-agent-status.json"

# Link between the agent and the game.
STARTING, CONNECTED, OFFLINE, ENDED, STOPPED, SILENT = (
    "starting", "connected", "offline", "ended", "stopped", "silent")


class CheckStatus(NamedTuple):
    label: str
    passed: bool
    reason: str


class AgentStatus(NamedTuple):
    link: str
    station_id: str = ""
    station_status: str = ""  # the backend's: CHECKING, FAILED, VERIFIED...
    checks: Tuple[CheckStatus, ...] = ()


def write_private_json(target: Path, body: Mapping) -> None:
    """Save JSON only its owner can read. Never raises: a full disk must not stop the agent."""
    draft = target.with_name(target.name + ".new")
    try:
        with open(os.open(str(draft), os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as out:
            json.dump(body, out)
        os.replace(str(draft), str(target))  # in one step, so a reader never sees half a file
    except OSError:
        pass


def write_status(run_id: str, link: str, view: Optional[Dict] = None, file: Optional[Path] = None) -> None:
    view = view or {}
    write_private_json(file or STATUS_FILE, {
        "runId": run_id, "link": link, "stationId": view.get("stationId"),
        "status": view.get("status"), "checks": view.get("checks")})


def read_status(current_run_id: Optional[str], silent_seconds: float, file: Optional[Path] = None) -> AgentStatus:
    """The status of the agent that should be running now (no run id when there is none).

    An agent that wrote nothing for silent_seconds counts as lost.
    """
    target = file or STATUS_FILE
    try:
        body = json.loads(target.read_text(encoding="utf-8"))
        age = time.time() - target.stat().st_mtime
    except (OSError, ValueError):
        body, age = {}, 0.0
    if current_run_id is None:
        return AgentStatus(ENDED if body.get("link") == ENDED else STOPPED)
    if body.get("runId") != current_run_id:
        return AgentStatus(STARTING)
    if age > silent_seconds:
        return AgentStatus(SILENT)
    checks = tuple(CheckStatus(str(check.get("label") or ""), bool(check.get("passed")),
                               str(check.get("reason") or check.get("detail") or ""))
                   for check in body.get("checks") or [])
    return AgentStatus(body.get("link") or STARTING, body.get("stationId") or "", body.get("status") or "", checks)
