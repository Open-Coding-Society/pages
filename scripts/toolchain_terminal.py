"""The Toolchain Trail terminal: the student's own shell with a live status bar under it.

This file only picks what to show. The words and settings come from the Spring backend
(toolchain_content.py), colors from _sass/open-coding/elements/terminal/_tokens.scss, and
terminal_ui/ draws them and runs the shell.
"""

import os
import shlex
import time
from pathlib import Path
from typing import Callable, List, Optional

from terminal_ui import pinned_shell
from terminal_ui.theme import Theme, load_theme
from terminal_ui.widgets import Line, Span, panel, rule, split_line, text_width
from toolchain_content import Message, TerminalContent, WelcomeLine, fill
from toolchain_status import CONNECTED, ENDED, SILENT, STOPPED, AgentStatus

INSIDE_VARIABLE = "TOOLCHAIN_TERMINAL"  # set for everything run inside this terminal
# The live setup helpers (linux_setup_agent_live.sh, mac_setup_agent.zsh) export their own path here.
# They copy the shell's output through a pipe, and a new shell needs them turned on again.
HELPER_VARIABLE = "TOOLCHAIN_LIVE_HELPER"
FOOTER_ROWS = 3  # how many lines footer_lines() returns


def describe(status: AgentStatus, content: TerminalContent) -> Message:
    """What the status bar says."""
    message = content.station_statuses.get(status.station_status)
    if status.link != CONNECTED or message is None:
        return content.links.get(status.link, content.links[CONNECTED])
    failed = [check for check in status.checks if not check.passed]
    values = {
        "station": content.station_names.get(status.station_id, status.station_id),
        "passed": len(status.checks) - len(failed),
        "total": len(status.checks),
        "label": failed[0].label if failed else "",
        "reason": failed[0].reason if failed else "",
    }
    return message.filled(values)


def footer_lines(status: AgentStatus, content: TerminalContent, width: int, theme: Theme,
                 now: float = 0.0) -> List[str]:
    message = describe(status, content)
    frames = content.spinner_frames
    icon = message.icon or frames[int(now * content.spins_per_second) % len(frames)]
    return [
        rule(width, theme),
        split_line([Span(f" {icon} {message.headline}", message.role, True)],
                   [Span(f"{content.title} ", "accent")], width, theme),
        split_line([Span(f"   {message.hint}", "muted")], [Span(f"{content.leave_hint} ", "muted")], width, theme),
    ]


def short_path(folder: Path) -> str:
    try:
        return str(Path("~") / folder.relative_to(Path.home()))
    except ValueError:
        return str(folder)


def welcome_lines(folder: Path, shell: str, content: TerminalContent, width: int, theme: Theme) -> List[str]:
    values = {"folder": short_path(folder), "shell": Path(shell).name}
    label_width = max((text_width(line.label) for line in content.welcome), default=0)

    def to_line(line: WelcomeLine) -> Line:
        text = Span(fill(line.text, values), line.role, line.bold)
        if not line.label:
            return [text]
        return [Span(line.label + " " * (label_width - text_width(line.label) + 2), "muted"), text]

    return panel(content.title, [to_line(line) for line in content.welcome],
                 min(width, content.max_panel_width), theme)


def goodbye(status: AgentStatus, content: TerminalContent) -> str:
    return content.goodbye_gone if status.link in (STOPPED, ENDED, SILENT) else content.goodbye_running


def is_inside() -> bool:
    """True when this already runs in a Toolchain Trail terminal; a second one would stack two bars."""
    return os.environ.get(INSIDE_VARIABLE) == "1"


def live_helper() -> str:
    """The setup helper turned on in the student's shell, or ""."""
    script = os.environ.get(HELPER_VARIABLE, "")
    return script if os.path.isfile(script) else ""


def can_open() -> bool:
    return not is_inside() and pinned_shell.is_supported(output_is_copied=bool(live_helper()))


def open_terminal(content: TerminalContent, get_status: Callable[[], AgentStatus],
                  theme: Optional[Theme] = None) -> None:
    """Show the welcome panel, then the student's shell with the status bar, until they type exit."""
    theme = theme or load_theme()
    shell = pinned_shell.user_shell()
    helper = live_helper()
    with pinned_shell.open_screen() as screen:
        width = os.get_terminal_size(screen.fileno()).columns
        welcome = welcome_lines(Path.cwd(), shell, content, width, theme)
        print("", *welcome, "", sep="\n", file=screen, flush=True)
        pinned_shell.PinnedShell(
            screen,
            footer=lambda columns: footer_lines(get_status(), content, columns, theme, time.monotonic()),
            footer_rows=FOOTER_ROWS, env={INSIDE_VARIABLE: "1"}, shell=shell,
            first_command=f"source {shlex.quote(helper)}" if helper else "").run()
        print(goodbye(get_status(), content), file=screen)
