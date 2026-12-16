"""Runs the user's real shell with a few lines pinned to the bottom of the window.

The shell gets its own pseudo-terminal that is a few rows shorter than the window, and every
byte passes straight through in both directions. So colors, Tab, Ctrl+C, history, password
prompts and full-screen programs (vim, less, nano) work exactly as they normally do.

macOS, Linux and WSL only: is_supported() is False where Python has no pseudo-terminals.
"""

import os
import re
import select
import shutil
import signal
import sys
from typing import Callable, Dict, List, Optional, TextIO

try:
    import fcntl
    import pty
    import struct
    import termios
    import tty
except ImportError:  # Windows outside WSL
    pty = None  # type: ignore

Footer = Callable[[int], List[str]]  # window width -> the pinned lines

TICK_SECONDS = 0.2
CHUNK_BYTES = 65536
MAX_HELD_BYTES = 8192
MIN_SHELL_ROWS = 8  # in a shorter window the shell gets every row
MIN_COLUMNS = 40

SAVE_CURSOR, RESTORE_CURSOR = b"\x1b7", b"\x1b8"
CLEAR_BELOW = b"\x1b[J"
FULL_REGION = b"\x1b[r"

# "Scroll the whole window" from a program must mean the shell's part of it only.
RESET_REGION = re.compile(rb"\x1b\[[01]?;?r")
# Full reset, soft reset, and switching to or from the full-screen buffer: set the region again.
LOSES_REGION = re.compile(rb"\x1bc|\x1b\[!p|\x1b\[\?(?:47|1047|1049)[hl]")
# Clearing below the cursor or the whole screen also clears the pinned lines.
CLEARS_SCREEN = re.compile(rb"\x1b\[[0-3]?J")
# A control sequence or UTF-8 character cut off at the end of a read. Drawing in the middle
# of one would garble it, so it waits for the rest.
UNFINISHED = re.compile(
    rb"(?:\x1b(?:\[[0-?]*[ -/]*|\][^\x07\x1b]*\x1b?|[PX^_][^\x1b]*\x1b?|[ -/]*)?"
    rb"|[\xc2-\xdf]|[\xe0-\xef][\x80-\xbf]?|[\xf0-\xf4][\x80-\xbf]{0,2})\Z")


def is_supported(output_is_copied: bool = False) -> bool:
    """True in a real, interactive terminal that can show the interface.

    output_is_copied: standard output is a pipe only because a helper in the user's shell
    copies it (tee) on its way to the terminal, so the terminal is still there.
    """
    return (pty is not None and sys.stdin.isatty() and (sys.stdout.isatty() or output_is_copied)
            and os.environ.get("TERM", "dumb") != "dumb"
            and (sys.stdout.encoding or "").lower().replace("-", "") == "utf8")


def open_screen() -> TextIO:
    """The terminal window itself, even when standard output is a pipe."""
    device = os.open(os.ttyname(sys.stdin.fileno()), os.O_WRONLY | os.O_NOCTTY)
    return os.fdopen(device, "w", encoding="utf-8")


def user_shell() -> str:
    for shell in (os.environ.get("SHELL"), "bash", "sh"):
        path = shutil.which(shell) if shell else None
        if path:
            return path
    return "/bin/sh"


def split_unfinished(data: bytes) -> "tuple[bytes, bytes]":
    """(bytes safe to show now, bytes to hold until the rest arrives)."""
    match = UNFINISHED.search(data)
    if match is None or len(data) - match.start() > MAX_HELD_BYTES:
        return data, b""
    return data[:match.start()], data[match.start():]


def write_all(fd: int, data: bytes) -> None:
    while data:
        data = data[os.write(fd, data):]


class PinnedShell:
    """One shell with pinned lines, drawn on `screen` (see open_screen).

    `footer_rows` must match how many lines `footer` returns. `first_command` is typed into
    the shell for the user once it is ready.
    """

    def __init__(self, screen: TextIO, footer: Footer, footer_rows: int, env: Optional[Dict[str, str]] = None,
                 shell: Optional[str] = None, first_command: str = ""):
        self.screen = screen
        self.first_input = f"{first_command}\r".encode("utf-8") if first_command else b""
        self.footer = footer
        self.footer_rows = footer_rows
        self.env = dict(os.environ, **(env or {}))
        self.shell = shell or user_shell()
        self.rows = self.columns = 0
        self.drawn: Optional[List[str]] = None
        self.resized = False
        self.master = -1

    @property
    def pinned_rows(self) -> int:
        fits = self.rows - self.footer_rows >= MIN_SHELL_ROWS and self.columns >= MIN_COLUMNS
        return self.footer_rows if fits else 0

    @property
    def shell_rows(self) -> int:
        return self.rows - self.pinned_rows

    def run(self) -> None:
        """Run the shell until it exits, then give the window back as it was."""
        self._measure()
        pid, self.master = pty.fork()
        if pid == 0:
            self._become_shell()
        os.set_blocking(self.master, False)
        stdin, stdout = sys.stdin.fileno(), self.screen.fileno()
        self.screen.flush()
        normal_mode = termios.tcgetattr(stdin)
        previous_handler = signal.signal(signal.SIGWINCH, self._on_resize)
        try:
            tty.setraw(stdin)
            self._set_shell_size(self.master)
            write_all(stdout, self._reserve())
            self._relay(pid, stdin, stdout)
        finally:
            signal.signal(signal.SIGWINCH, previous_handler)
            write_all(stdout, SAVE_CURSOR + FULL_REGION + RESTORE_CURSOR + CLEAR_BELOW)
            termios.tcsetattr(stdin, termios.TCSADRAIN, normal_mode)
            os.close(self.master)

    def _become_shell(self) -> None:
        """In the new process: turn into the shell. Never returns."""
        try:
            self._set_shell_size(0)
            # Python ignores these two signals, and a program it becomes would too.
            for name in ("SIGPIPE", "SIGXFSZ"):
                if hasattr(signal, name):
                    signal.signal(getattr(signal, name), signal.SIG_DFL)
            os.execve(self.shell, [self.shell], self.env)
        finally:
            os._exit(127)

    def _on_resize(self, _signal, _frame) -> None:
        self.resized = True

    def _measure(self) -> None:
        self.columns, self.rows = os.get_terminal_size(self.screen.fileno())

    def _set_shell_size(self, fd: int) -> None:
        fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack("HHHH", self.shell_rows, self.columns, 0, 0))

    def _region(self) -> bytes:
        return b"\x1b[1;%dr" % self.shell_rows

    def _reserve(self) -> bytes:
        """Make room under the cursor for the pinned lines, then draw them."""
        room = b"\n" * self.pinned_rows + (b"\x1b[%dA" % self.pinned_rows if self.pinned_rows else b"")
        # Setting a region moves the cursor, so it is saved around each change.
        return (CLEAR_BELOW + SAVE_CURSOR + FULL_REGION + RESTORE_CURSOR + room
                + SAVE_CURSOR + self._region() + RESTORE_CURSOR + self._draw(force=True))

    def _draw(self, force: bool = False) -> bytes:
        """The pinned lines, or nothing when they already look right."""
        if not self.pinned_rows:
            return b""
        lines = self.footer(self.columns)[:self.pinned_rows]
        if lines == self.drawn and not force:
            return b""
        self.drawn = lines
        placed = "".join(f"\x1b[{self.shell_rows + row};1H\x1b[0m\x1b[2K{line}" for row, line in enumerate(lines, 1))
        return SAVE_CURSOR + b"\x1b[?6l" + placed.encode("utf-8") + RESTORE_CURSOR

    def _show(self, output: bytes) -> bytes:
        """Shell output, adjusted so the pinned lines survive it."""
        shown = RESET_REGION.sub(lambda _match: self._region(), output)
        if LOSES_REGION.search(output):
            return shown + SAVE_CURSOR + self._region() + RESTORE_CURSOR + self._draw(force=True)
        return shown + (self._draw(force=True) if CLEARS_SCREEN.search(output) else b"")

    def _read_shell(self) -> Optional[bytes]:
        """New output, or None once the shell's side is closed."""
        try:
            return os.read(self.master, CHUNK_BYTES) or None
        except BlockingIOError:
            return b""
        except OSError:  # how Linux reports a closed pseudo-terminal
            return None

    def _send_to_shell(self, data: bytes) -> bytes:
        """Send what fits now and return the rest, so a long paste cannot lock both sides."""
        try:
            return data[os.write(self.master, data):]
        except BlockingIOError:
            return data

    def _relay(self, pid: int, stdin: int, stdout: int) -> None:
        held = typed = b""
        inputs = [self.master, stdin]
        exited = shown = False
        while True:
            if self.resized:
                self.resized = False
                self._measure()
                write_all(stdout, self._reserve())
                self._set_shell_size(self.master)  # after the redraw, so the program repaints last
            ready, writable, _ = select.select(inputs, [self.master] if typed else [], [],
                                               0 if exited else TICK_SECONDS)
            if stdin in ready:
                data = os.read(stdin, CHUNK_BYTES)
                typed += data
                if not data:
                    inputs.remove(stdin)
            if writable:
                typed = self._send_to_shell(typed)
            if self.master in ready:
                output = self._read_shell()
                if output is None:
                    break
                shown = True
                output, held = split_unfinished(held + output)
                write_all(stdout, self._show(output))
                continue
            if exited:  # and nothing is left to read; a program it left running may hold the terminal open
                break
            if shown and not ready and self.first_input:  # the shell printed its prompt and is waiting
                typed, self.first_input = self.first_input + typed, b""
            if not ready and held:
                write_all(stdout, held)  # the rest is not coming
                held = b""
            elif not held:
                write_all(stdout, self._draw())
            exited = os.waitpid(pid, os.WNOHANG)[0] == pid
        write_all(stdout, held)
        if not exited:
            os.waitpid(pid, 0)
