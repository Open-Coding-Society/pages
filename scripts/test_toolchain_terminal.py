"""Tests for the Toolchain Trail terminal: terminal_ui/, toolchain_status.py and toolchain_terminal.py.

Run from the repository root:
    python3 -m unittest discover -s scripts -p 'test_toolchain_terminal.py' -v
"""
import os
import select
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock

SCRIPTS = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS))

import toolchain_agent  # noqa: E402
import toolchain_content  # noqa: E402
import toolchain_status as agent_status  # noqa: E402
import toolchain_terminal  # noqa: E402
from terminal_ui import pinned_shell, theme, widgets  # noqa: E402
from terminal_ui.widgets import Span  # noqa: E402

PLAIN = theme.Theme(enabled=False)
SILENT_SECONDS = 120


def message(headline, hint="", role="accent", icon="*"):
    return {"role": role, "icon": icon, "headline": headline, "hint": hint}


# A small stand-in for what Spring serves from data/toolchain-terminal.json.
BODY = {
    "title": "Trail", "maxPanelWidth": 60, "silentSeconds": SILENT_SECONDS,
    "spinner": {"frames": "ab", "perSecond": 1}, "leaveHint": "exit to leave",
    "welcome": [{"text": "Hello", "bold": True}, {}, {"label": "Folder", "text": "{folder}"}, {"label": "Sh", "text": "{shell}"}],
    "goodbye": {"running": "still running", "gone": "agent gone"},
    "links": {link: message(f"link {link}") for link in toolchain_content.REQUIRED_LINKS},
    "stationStatuses": {"FAILED": message("{station}: {passed}/{total}", "{label}: {reason}"),
                        "CHECKING": message("Checking {station}", icon="")},
    "stationNames": {"git-village-hall": "Git Village Hall"},
}
CONTENT = toolchain_content.parse_content(BODY)


class ThemeTest(unittest.TestCase):
    def test_every_color_the_terminal_uses_comes_from_the_sass(self):
        loaded = theme.load_theme(environ={})
        self.assertLessEqual({"accent", "border", "muted", "success", "warning", "error"}, set(loaded.codes))

    def test_tokens_follow_sass_variables(self):
        with tempfile.TemporaryDirectory() as folder:
            sass = Path(folder) / "tokens.scss"
            sass.write_text("$blue: #00f;\n$terminal-accent: $blue;\n$terminal-odd: lighten($blue, 5%);\n")
            self.assertEqual(theme.load_theme([sass], {"COLORTERM": "truecolor"}).codes, {"accent": "38;2;0;0;255"})
            self.assertEqual(theme.load_theme([sass], {}).codes, {"accent": "38;5;21"})

    def test_no_color_and_missing_files_give_plain_text(self):
        self.assertEqual(theme.load_theme(environ={"NO_COLOR": "1"}).paint("hi", "accent", bold=True), "hi")
        self.assertEqual(theme.load_theme([Path("/missing.scss")], {}).paint("hi", "accent"), "hi")


class WidgetsTest(unittest.TestCase):
    def test_panel_lines_all_have_the_same_width(self):
        lines = widgets.panel("Title", [[Span("short")], [], [Span("long " * 30)], [Span("日本語")]], 40, PLAIN)
        self.assertEqual({widgets.text_width(line) for line in lines}, {40})

    def test_split_line_fills_the_width_and_drops_the_right_side_first(self):
        self.assertEqual(widgets.split_line([Span("left")], [Span("right")], 12, PLAIN), "left   right")
        self.assertEqual(widgets.split_line([Span("left")], [Span("right")], 6, PLAIN), "left")
        self.assertEqual(widgets.split_line([Span("left")], [], 3, PLAIN), "le…")

    def test_clean_removes_control_characters(self):
        self.assertEqual(widgets.clean("a\x1b[2Jb\nc"), "a [2Jb c")


class StatusFileTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.file = Path(folder.name) / "status.json"

    def test_round_trip_is_private_to_the_owner(self):
        view = {"stationId": "build-bridge", "status": "FAILED",
                "checks": [{"label": "Gems", "passed": False, "reason": None, "detail": "Run bundle install"}]}
        agent_status.write_status("run", agent_status.CONNECTED, view, self.file)
        status = agent_status.read_status("run", SILENT_SECONDS, self.file)
        self.assertEqual((status.link, status.station_id), ("connected", "build-bridge"))
        self.assertEqual(status.checks[0].reason, "Run bundle install")
        self.assertEqual(self.file.stat().st_mode & 0o777, 0o600)

    def test_an_old_run_a_silent_agent_and_a_stopped_agent_are_not_called_connected(self):
        self.assertEqual(agent_status.read_status("run", SILENT_SECONDS, self.file).link, agent_status.STARTING)
        agent_status.write_status("old", agent_status.CONNECTED, {}, self.file)
        self.assertEqual(agent_status.read_status("new", SILENT_SECONDS, self.file).link, agent_status.STARTING)
        self.assertEqual(agent_status.read_status(None, SILENT_SECONDS, self.file).link, agent_status.STOPPED)
        long_ago = time.time() - SILENT_SECONDS - 10
        os.utime(str(self.file), (long_ago, long_ago))
        self.assertEqual(agent_status.read_status("old", SILENT_SECONDS, self.file).link, agent_status.SILENT)

    def test_an_ended_pairing_is_remembered_after_the_agent_exits(self):
        agent_status.write_status("run", agent_status.ENDED, None, self.file)
        self.assertEqual(agent_status.read_status(None, SILENT_SECONDS, self.file).link, agent_status.ENDED)

    def test_the_agent_reports_each_poll(self):
        error = toolchain_agent.AgentError
        polls = [{"status": "VERIFIED", "stationId": "build-bridge"}, error("no network"), error("expired", 401)]
        seen = []
        with mock.patch.object(toolchain_agent, "get_json", side_effect=polls), mock.patch("builtins.print"):
            toolchain_agent.serve("http://localhost", "s", "t", "linux", Path("."), sleep=lambda _seconds: None,
                                  on_status=lambda link, _view: seen.append(link))
        self.assertEqual(seen, ["connected", "offline", "ended"])


class ContentTest(unittest.TestCase):
    def test_incomplete_data_is_refused(self):
        for broken in ({}, [], {**BODY, "links": {}}, {**BODY, "maxPanelWidth": "wide"},
                       {**BODY, "spinner": {"frames": "", "perSecond": 1}}):
            with self.assertRaises(ValueError):
                toolchain_content.parse_content(broken)

    def test_server_text_cannot_control_the_terminal(self):
        content = toolchain_content.parse_content({**BODY, "title": "Trail\x1b[2J"})
        self.assertNotIn("\x1b", content.title)
        self.assertEqual(toolchain_content.fill("{a} {b}", {"a": "x\x1by"}), "x y {b}")

    def test_the_agent_keeps_a_copy_for_reopening(self):
        with tempfile.TemporaryDirectory() as folder, \
                mock.patch.object(toolchain_content, "CONTENT_FILE", Path(folder) / "content.json"), \
                mock.patch.object(toolchain_agent, "get_json", return_value=BODY) as get:
            self.assertIsNone(toolchain_content.load_saved_content())
            self.assertEqual(toolchain_agent.fetch_terminal_content("http://localhost:8585"), CONTENT)
            self.assertEqual(get.call_args.args, ("http://localhost:8585/api/toolchain/terminal",))
            self.assertEqual(toolchain_content.load_saved_content(), CONTENT)

    def test_an_older_server_means_plain_messages(self):
        with mock.patch.object(toolchain_agent, "get_json", side_effect=toolchain_agent.AgentError("no", 404)):
            self.assertIsNone(toolchain_agent.fetch_terminal_content("http://localhost:8585"))


class StatusBarTest(unittest.TestCase):
    def test_a_failed_check_fills_in_the_backend_message(self):
        checks = (agent_status.CheckStatus("Git", True, ""), agent_status.CheckStatus("Git name", False, "Not set."))
        shown = toolchain_terminal.describe(
            agent_status.AgentStatus("connected", "git-village-hall", "FAILED", checks), CONTENT)
        self.assertEqual((shown.headline, shown.hint), ("Git Village Hall: 1/2", "Git name: Not set."))

    def test_an_unknown_status_is_just_connected_and_an_unknown_station_keeps_its_id(self):
        status = agent_status.AgentStatus("connected", "new-station", "SOMETHING_NEW")
        self.assertEqual(toolchain_terminal.describe(status, CONTENT).headline, "link connected")
        checking = toolchain_terminal.describe(status._replace(station_status="CHECKING"), CONTENT)
        self.assertEqual(checking.headline, "Checking new-station")

    def test_footer_has_the_reserved_rows_and_fits(self):
        for link in toolchain_content.REQUIRED_LINKS:
            lines = toolchain_terminal.footer_lines(agent_status.AgentStatus(link), CONTENT, 50, PLAIN)
            self.assertEqual(len(lines), toolchain_terminal.FOOTER_ROWS)
            self.assertLessEqual(max(map(widgets.text_width, lines)), 50)

    def test_welcome_lines_up_its_labels(self):
        lines = toolchain_terminal.welcome_lines(Path("/repo"), "/bin/zsh", CONTENT, 80, PLAIN)
        self.assertEqual({widgets.text_width(line) for line in lines}, {60})
        self.assertIn("Folder  /repo", lines[3])
        self.assertIn("Sh      zsh", lines[4])

    def test_goodbye_depends_on_the_agent(self):
        goodbye = toolchain_terminal.goodbye
        self.assertEqual(goodbye(agent_status.AgentStatus("connected"), CONTENT), "still running")
        self.assertEqual(goodbye(agent_status.AgentStatus("stopped"), CONTENT), "agent gone")


class LiveHelperTest(unittest.TestCase):
    """The Mission Briefing turns on a setup helper first; it must not keep the terminal from opening."""

    def test_both_helpers_say_where_they_are(self):
        for name in ("linux_setup_agent_live.sh", "mac_setup_agent.zsh"):
            self.assertIn(f"export {toolchain_terminal.HELPER_VARIABLE}=", (SCRIPTS / name).read_text(encoding="utf-8"))

    def test_only_an_existing_helper_counts(self):
        with mock.patch.dict(os.environ, {toolchain_terminal.HELPER_VARIABLE: "/missing"}):
            self.assertEqual(toolchain_terminal.live_helper(), "")
        with mock.patch.dict(os.environ, {toolchain_terminal.HELPER_VARIABLE: __file__}):
            self.assertEqual(toolchain_terminal.live_helper(), __file__)


class FilterTest(unittest.TestCase):
    def test_unfinished_sequences_and_characters_wait(self):
        for tail in (b"\x1b", b"\x1b[3", b"\x1b]0;title", b"\x1b]0;title\x1b", "é".encode()[:1], "─".encode()[:2]):
            self.assertEqual(pinned_shell.split_unfinished(b"ok" + tail), (b"ok", tail))
        for done in (b"ok", b"\x1b[31m", b"\x1b]0;title\x07", "─".encode()):
            self.assertEqual(pinned_shell.split_unfinished(done), (done, b""))

    def test_programs_cannot_scroll_the_pinned_lines_away(self):
        shell = pinned_shell.PinnedShell(sys.stdout, lambda _width: ["bar"], 1, shell="/bin/sh")
        shell.rows, shell.columns = 24, 80
        self.assertEqual(shell._show(b"\x1b[r"), b"\x1b[1;23r")
        self.assertEqual(shell._show(b"\x1b[2;9r"), b"\x1b[2;9r")
        self.assertIn(b"bar", shell._show(b"\x1b[2J"))
        self.assertEqual(shell._show(b"plain"), b"plain")

    def test_a_tiny_window_gives_the_shell_every_row(self):
        shell = pinned_shell.PinnedShell(sys.stdout, lambda _width: ["bar"] * 3, 3, shell="/bin/sh")
        shell.rows, shell.columns = 9, 80
        self.assertEqual((shell.pinned_rows, shell.shell_rows), (0, 9))


@unittest.skipIf(pinned_shell.pty is None, "needs a pseudo-terminal")
class RealShellTest(unittest.TestCase):
    """Runs the pinned shell inside a pseudo-terminal, the way a terminal window would."""

    PROGRAM = ("import sys; sys.path.insert(0, sys.argv[1]);"
               "from terminal_ui.pinned_shell import PinnedShell, open_screen;"
               "screen = open_screen();"
               "PinnedShell(screen, lambda width: ['rule', 'STATUS BAR'], 2, shell='/bin/sh',"
               " first_command='echo first-$((1+1))').run(); print('BACK', file=screen, flush=True)")

    def test_it_is_a_real_shell_with_a_shorter_window(self):
        import fcntl, pty, struct, termios  # noqa: E401
        outer, inner = pty.openpty()
        fcntl.ioctl(inner, termios.TIOCSWINSZ, struct.pack("HHHH", 24, 80, 0, 0))
        process = subprocess.Popen([sys.executable, "-c", self.PROGRAM, str(SCRIPTS)], stdin=inner,
                                   stdout=subprocess.DEVNULL, stderr=inner,  # as if a helper took standard output
                                   env={**os.environ, "PS1": "$ ", "TERM": "xterm"}, start_new_session=True)
        self.addCleanup(process.wait)
        self.addCleanup(process.kill)
        self.addCleanup(os.close, outer)
        os.close(inner)
        self.read_until(outer, b"STATUS BAR")
        self.read_until(outer, b"first-2")
        os.write(outer, b"stty size; echo sum-$((40+2))\r")
        output = self.read_until(outer, b"sum-42")
        self.assertIn(b"22 80", output)
        os.write(outer, b"exit 3\r")
        self.read_until(outer, b"BACK")

    def read_until(self, fd, wanted):
        output, deadline = b"", time.monotonic() + 15
        while wanted not in output:
            if not select.select([fd], [], [], max(0, deadline - time.monotonic()))[0]:
                self.fail(f"{wanted!r} never appeared in {output!r}")
            output += os.read(fd, 65536)
        return output


if __name__ == "__main__":
    unittest.main()
