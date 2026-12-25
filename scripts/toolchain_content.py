"""The words and settings of the Toolchain Trail terminal.

They live in the Spring backend (src/main/resources/data/toolchain-terminal.json) and arrive as
JSON. This file only checks their shape and cleans the text, so nothing the server sends can move
the cursor or run. The last copy is kept on this computer for reopening the terminal.
"""

import json
import re
from pathlib import Path
from typing import Dict, Mapping, NamedTuple, Optional, Tuple

from terminal_ui.widgets import clean
from toolchain_status import CONNECTED, ENDED, OFFLINE, SILENT, STARTING, STOPPED, write_private_json

CONTENT_FILE = Path.home() / ".toolchain-agent-terminal.json"
REQUIRED_LINKS = (STARTING, CONNECTED, OFFLINE, ENDED, STOPPED, SILENT)
PLACEHOLDER = re.compile(r"\{(\w+)\}")


class Message(NamedTuple):
    """What the status bar says. Without an icon it shows the spinner."""
    role: str
    icon: str
    headline: str
    hint: str

    def filled(self, values: Mapping[str, object]) -> "Message":
        return self._replace(headline=fill(self.headline, values), hint=fill(self.hint, values))


class WelcomeLine(NamedTuple):
    label: str
    text: str
    role: str
    bold: bool


class TerminalContent(NamedTuple):
    title: str
    max_panel_width: int
    silent_seconds: float
    spinner_frames: str
    spins_per_second: float
    leave_hint: str
    welcome: Tuple[WelcomeLine, ...]
    goodbye_running: str
    goodbye_gone: str
    links: Dict[str, Message]
    station_statuses: Dict[str, Message]
    station_names: Dict[str, str]


def fill(text: str, values: Mapping[str, object]) -> str:
    """Replace {name} with its value; an unknown name stays as written."""
    return PLACEHOLDER.sub(lambda match: clean(str(values.get(match.group(1), match.group(0)))), text)


def _message(body: Mapping) -> Message:
    return Message(clean(body.get("role", "")), clean(body.get("icon", "")),
                   clean(body["headline"]), clean(body.get("hint", "")))


def _welcome_line(body: Mapping) -> WelcomeLine:
    return WelcomeLine(clean(body.get("label", "")), clean(body.get("text", "")),
                       clean(body.get("role", "")), bool(body.get("bold")))


def parse_content(body: Mapping) -> TerminalContent:
    """Raises ValueError when the data is not usable."""
    try:
        content = TerminalContent(
            title=clean(body["title"]),
            max_panel_width=int(body["maxPanelWidth"]),
            silent_seconds=float(body["silentSeconds"]),
            spinner_frames=clean(body["spinner"]["frames"]),
            spins_per_second=float(body["spinner"]["perSecond"]),
            leave_hint=clean(body["leaveHint"]),
            welcome=tuple(map(_welcome_line, body["welcome"])),
            goodbye_running=clean(body["goodbye"]["running"]),
            goodbye_gone=clean(body["goodbye"]["gone"]),
            links={link: _message(body["links"][link]) for link in REQUIRED_LINKS},
            station_statuses={status: _message(item) for status, item in body["stationStatuses"].items()},
            station_names={station: clean(name) for station, name in body["stationNames"].items()},
        )
    except (KeyError, TypeError, AttributeError) as error:
        raise ValueError(f"The terminal data is incomplete ({error}).") from None
    if not content.spinner_frames:
        raise ValueError("The terminal data has no spinner frames.")
    return content


def save_content(body: Mapping, file: Optional[Path] = None) -> None:
    write_private_json(file or CONTENT_FILE, body)


def load_saved_content(file: Optional[Path] = None) -> Optional[TerminalContent]:
    try:
        return parse_content(json.loads((file or CONTENT_FILE).read_text(encoding="utf-8")))
    except (OSError, ValueError):
        return None
