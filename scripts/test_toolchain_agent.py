"""Tests for toolchain_agent.py (the Toolchain Trail pairing agent).

Run from the repository root:
    python3 -m unittest discover -s scripts -p 'test_toolchain_agent.py' -v
"""
import io
import itertools
import json
import os
import socket
import subprocess
import sys
import tempfile
import threading
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))

import toolchain_agent  # noqa: E402


def fake_runner(outputs):
    def run(command, cwd=None):
        key = " ".join(command[1:]) if command[0] == sys.executable else " ".join(command)
        return outputs.get(key, (127, f"command not found: {command[0]}"))
    return run


class CollectEvidenceTest(unittest.TestCase):
    def test_git_village_redacts_the_email(self):
        runner = fake_runner({
            "git --version": (0, "git version 2.46.0.windows.1\n"),
            "git config --global user.name": (0, "Ada Lovelace\n"),
            "git config --global user.email": (0, "ada@lovelace.dev\n"),
        })
        evidence = toolchain_agent.collect_evidence("git-village-hall", Path("."), runner)
        by_id = {item["id"]: item for item in evidence}
        self.assertEqual(by_id["git-email"]["output"], "a***@lovelace.dev")
        self.assertEqual(by_id["git"]["exitCode"], 0)

    def test_compiler_forge_uses_the_running_python(self):
        runner = fake_runner({"--version": (0, "Python 3.12.4"), "-m pip --version": (0, "pip 24.2 from x")})
        evidence = toolchain_agent.collect_evidence("compiler-canyon-forge", Path("."), runner)
        by_id = {item["id"]: item for item in evidence}
        self.assertEqual(by_id["python"]["output"], "Python 3.12.4")
        self.assertEqual(by_id["ruby"]["exitCode"], 127)
        self.assertEqual([item["id"] for item in evidence], ["python", "pip", "ruby", "bundler", "rubygems"])

    def test_editor_falls_back_to_cursor(self):
        runner = fake_runner({"cursor --version": (0, "0.42.3\nabc\narm64")})
        evidence = toolchain_agent.collect_evidence("editor-isle-tower", Path("."), runner)
        self.assertEqual(evidence[0]["exitCode"], 0)

    def test_terminal_gate_reports_where_pages_is_cloned(self):
        runner = fake_runner({"git rev-parse --show-toplevel": (0, "/home/ada/opencs/pages\n")})
        with mock.patch.object(Path, "cwd", return_value=Path("/home/ada/opencs/pages")):
            evidence = toolchain_agent.collect_evidence("terminal-town-gate", Path("."), runner)
        by_id = {item["id"]: item for item in evidence}
        self.assertEqual([item["id"] for item in evidence], ["working-folder", "pages-clone"])
        self.assertEqual(by_id["pages-clone"], {"id": "pages-clone", "exitCode": 0, "output": "/home/ada/opencs/pages\n"})

    def test_linux_gate_checks_the_system_is_updated_first(self):
        runner = fake_runner({
            "env LC_ALL=C apt-get -s upgrade": (0, "Reading package lists...\nInst tzdata [2024a] (2025b Ubuntu)\n"
                                                   "Conf tzdata (2025b Ubuntu)\n"
                                                   "1 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.\n"),
            "git rev-parse --show-toplevel": (0, "/home/ada/opencs/pages\n"),
        })
        with tempfile.TemporaryDirectory() as lists_dir, \
                mock.patch.object(toolchain_agent, "APT_LISTS_DIR", Path(lists_dir)), \
                mock.patch.object(toolchain_agent.time, "time", return_value=os.stat(lists_dir).st_mtime + 90):
            evidence = toolchain_agent.collect_evidence("terminal-town-gate", Path("."), runner, os_name="linux")
        by_id = {item["id"]: item for item in evidence}
        self.assertEqual([item["id"] for item in evidence][:2], ["apt-lists-refreshed", "apt-upgrades"])
        self.assertEqual(by_id["apt-lists-refreshed"], {"id": "apt-lists-refreshed", "exitCode": 0, "output": "90"})
        # Only apt's summary line goes to the server, so a long upgrade list is never cut off before it
        self.assertEqual(by_id["apt-upgrades"]["output"], "1 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.")

    def test_a_computer_that_never_ran_apt_update_says_so(self):
        with mock.patch.object(toolchain_agent, "APT_LISTS_DIR", Path("/no/such/apt/lists")):
            evidence = toolchain_agent.collect_evidence("terminal-town-gate", Path("."), fake_runner({}), os_name="linux")
        by_id = {item["id"]: item for item in evidence}
        self.assertNotEqual(by_id["apt-lists-refreshed"]["exitCode"], 0)
        self.assertIn("sudo apt update", by_id["apt-lists-refreshed"]["output"])
        self.assertEqual(by_id["apt-upgrades"]["exitCode"], 127)  # no apt-get: not a Debian/Ubuntu system

    def test_macos_and_the_summit_skip_the_system_update(self):
        runner = fake_runner({})
        mac_ids = [item["id"] for item in
                   toolchain_agent.collect_evidence("terminal-town-gate", Path("."), runner, os_name="macos")]
        self.assertEqual(mac_ids, ["working-folder", "pages-clone"])
        summit_ids = [item["id"] for item in
                      toolchain_agent.collect_evidence("integration-summit", Path("."), runner, os_name="linux")]
        self.assertNotIn("apt-upgrades", summit_ids)

    def test_summit_rechecks_pages_and_tools_and_never_commits_or_pushes(self):
        commands = []

        def recording_runner(command, cwd=None):
            commands.append(" ".join(command))
            return 0, "ok"

        evidence = toolchain_agent.collect_evidence("integration-summit", Path("."), recording_runner)
        ids = [item["id"] for item in evidence]
        for check_id in ["pages-clone", "python", "pip", "ruby", "bundler", "rubygems", "editor", "git"]:
            self.assertIn(check_id, ids)
        self.assertNotIn("recent-commit", ids)
        self.assertNotIn("push-dry-run", ids)
        self.assertFalse([c for c in commands if " commit" in c or " push" in c or " add" in c], commands)

    def test_every_station_the_backend_knows_has_checks(self):
        runner = fake_runner({})
        for station in ["terminal-town-gate", "compiler-canyon-forge", "editor-isle-tower", "git-village-hall",
                        "github-gateway-arch", "build-bridge", "integration-summit"]:
            self.assertTrue(toolchain_agent.collect_evidence(station, Path("."), runner), station)

    def test_output_is_capped(self):
        runner = fake_runner({"bundle check": (0, "x" * 10000)})
        evidence = toolchain_agent.collect_evidence("build-bridge", Path("."), runner)
        self.assertEqual(len(evidence[0]["output"]), toolchain_agent.MAX_OUTPUT_LENGTH)


class DetectionTest(unittest.TestCase):
    """The agent says how a command went wrong, not only that a tool is missing."""

    def git_hall(self, outputs):
        outputs = {"git --version": (0, "git version 2.46.0"), **outputs}
        evidence = toolchain_agent.collect_evidence("git-village-hall", Path("."), fake_runner(outputs))
        return {item["id"]: item for item in evidence}

    def test_misspelled_git_setting_is_named(self):
        hall = self.git_hall({
            "git config --global user.name": (1, ""),
            "git config --global user.email": (1, ""),
            "git config --local user.name": (1, ""),
            "git config --local user.email": (1, ""),
            "git config --global --name-only --list": (0, "core.editor\nuser.nmae\nuser.mail\n"),
        })
        self.assertEqual(hall["git-name"]["output"], "You set user.nmae, but the setting is spelled user.name.")
        self.assertEqual(hall["git-email"]["output"], "You set user.mail, but the setting is spelled user.email.")
        self.assertEqual(hall["git-name"]["exitCode"], 1)

    def test_one_set_identity_is_not_called_a_misspelling_of_the_other(self):
        hall = self.git_hall({
            "git config --global user.name": (0, "Ada"),
            "git config --global user.email": (1, ""),
            "git config --local user.email": (1, ""),
            "git config --global --name-only --list": (0, "user.name\n"),
        })
        self.assertEqual(hall["git-email"], {"id": "git-email", "exitCode": 1, "output": ""})

    def test_forgotten_global_flag_is_named_without_sending_the_value(self):
        hall = self.git_hall({
            "git config --global user.email": (1, ""),
            "git config --local user.email": (0, "ada@lovelace.dev"),
        })
        self.assertIn("--global", hall["git-email"]["output"])
        self.assertNotIn("lovelace", hall["git-email"]["output"])
        self.assertEqual(hall["git-email"]["exitCode"], 1)

    def test_placeholder_emails_reach_the_backend_unredacted_so_it_can_refuse_them(self):
        for email in ["your-email@gmail.com", "you@yourdomain", "you@school.org", "ada@example.com"]:
            self.assertEqual(toolchain_agent.redact_email(email), email)
        for email in ["thankyou@gmail.com", "youssef@gmail.com", "ada@lovelace.dev"]:
            self.assertEqual(toolchain_agent.redact_email(email)[1:5], "***@", email)

    def test_tokens_in_a_remote_url_never_leave_the_computer(self):
        remote = "origin\thttps://ada:ghp_secret@github.com/ada/pages.git (fetch)"
        evidence = toolchain_agent.collect_evidence("github-gateway-arch", Path("."), fake_runner({"git remote -v": (0, remote)}))
        self.assertEqual(evidence[0]["output"], "origin\thttps://github.com/ada/pages.git (fetch)")

    def test_a_clone_made_in_the_right_place_later_is_found(self):
        with tempfile.TemporaryDirectory() as home:
            expected = Path(home) / "opencs" / "pages"
            (expected / ".git").mkdir(parents=True)

            def runner(command, cwd=None):
                return 0, str(cwd)

            with mock.patch.object(Path, "home", return_value=Path(home)):
                evidence = toolchain_agent.collect_evidence("terminal-town-gate", Path(home) / "pages", runner)
            self.assertEqual(evidence[1]["output"], str(expected))

    def test_vs_code_without_its_command_is_explained_on_macos(self):
        with tempfile.TemporaryDirectory() as home, \
                mock.patch.object(Path, "home", return_value=Path(home)), \
                mock.patch.object(toolchain_agent, "detect_os", return_value="macos"):
            (Path(home) / "Applications" / toolchain_agent.MAC_VSCODE_APP).mkdir(parents=True)
            evidence = toolchain_agent.collect_evidence("editor-isle-tower", Path("."), fake_runner({}))
        self.assertIn("VS Code is installed", evidence[0]["output"])

    def test_checks_run_side_by_side_and_keep_their_order(self):
        together = threading.Barrier(5, timeout=5)  # breaks unless all five commands are running at once

        def runner(command, cwd=None):
            together.wait()
            return 0, "ok"

        evidence = toolchain_agent.collect_evidence("compiler-canyon-forge", Path("."), runner)
        self.assertEqual([item["id"] for item in evidence], ["python", "pip", "ruby", "bundler", "rubygems"])

    def test_only_runs_the_named_checks(self):
        ran = []

        def runner(command, cwd=None):
            ran.append(command[0])
            return 0, "ok"

        toolchain_agent.collect_evidence("compiler-canyon-forge", Path("."), runner, only=["ruby"])
        self.assertEqual(ran, ["ruby"])


class ServerTest(unittest.TestCase):
    def serve_once(self, reply):
        """A server that answers one request with these raw bytes (or just hangs up) and returns its URL."""
        listener = socket.socket()
        self.addCleanup(listener.close)
        listener.bind(("127.0.0.1", 0))
        listener.listen(1)

        def answer():
            connection, _ = listener.accept()
            connection.recv(4096)
            connection.sendall(reply)
            connection.close()

        threading.Thread(target=answer, daemon=True).start()
        return f"http://127.0.0.1:{listener.getsockname()[1]}/next"

    def test_a_dropped_connection_or_a_wifi_page_is_an_agent_error_not_a_crash(self):
        for reply in [b"", b"HTTP/1.1 200 OK\r\nContent-Length: 6\r\n\r\n<html>"]:
            with self.assertRaises(toolchain_agent.AgentError) as raised:
                toolchain_agent.get_json(self.serve_once(reply))
            self.assertIsNone(raised.exception.status)

    def test_only_https_or_localhost_http(self):
        self.assertEqual(toolchain_agent.require_safe_server("https://spring.opencodingsociety.com/"),
                         "https://spring.opencodingsociety.com")
        self.assertEqual(toolchain_agent.require_safe_server("http://localhost:8585"), "http://localhost:8585")
        with self.assertRaises(toolchain_agent.AgentError):
            toolchain_agent.require_safe_server("http://spring.opencodingsociety.com")

    def test_real_command_runner_reports_missing_tools(self):
        code, output = toolchain_agent.run_command(["definitely-not-a-real-tool-xyz"])
        self.assertEqual(code, 127)
        self.assertIn("command not found", output)


class ServeTest(unittest.TestCase):
    """The agent stays open and checks each station the game asks about, once per request."""

    def run_serve(self, next_views, post=None, still_wanted=lambda: True):
        views = iter(next_views)
        posts = []

        def fake_get(url, token=None):
            self.assertEqual(token, "secret-token")
            item = next(views)
            if isinstance(item, Exception):
                raise item
            return item

        def fake_post(url, body, token=None):
            posts.append((url, body, token))
            return post(body) if post else {"status": "VERIFIED", "checks": []}

        def stop_after_views(_seconds):
            pass

        with mock.patch.object(toolchain_agent, "get_json", side_effect=fake_get), \
                mock.patch.object(toolchain_agent, "post_json", side_effect=fake_post), \
                mock.patch.object(toolchain_agent, "run_command", side_effect=fake_runner({"code --version": (0, "1.94.2")})), \
                mock.patch.object(toolchain_agent, "refresh_path") as self.refresh_path, \
                redirect_stdout(io.StringIO()) as out:
            try:
                code = toolchain_agent.serve("http://localhost:8585", "abc", "secret-token", "linux", Path("."),
                                             sleep=stop_after_views, still_wanted=still_wanted)
            except StopIteration:
                code = None
        return code, posts, out.getvalue()

    def test_checks_each_new_request_once(self):
        editor = {"status": "CHECKING", "stationId": "editor-isle-tower", "requestedAt": 1}
        code, posts, _ = self.run_serve([
            {"status": "CHECKING", "stationId": "build-bridge", "requestedAt": 0},
            editor, editor,
            {"status": "VERIFIED", "stationId": "editor-isle-tower", "requestedAt": 1},
            {"status": "CHECKING", "stationId": "editor-isle-tower", "requestedAt": 2},  # Check again
        ])
        self.assertIsNone(code)
        self.assertEqual([body["stationId"] for _, body, _ in posts],
                         ["build-bridge", "editor-isle-tower", "editor-isle-tower"])
        self.assertTrue(all(url.endswith("/api/toolchain/sessions/abc/results") for url, _, _ in posts))
        self.assertTrue(all(token == "secret-token" for _, _, token in posts))
        self.assertEqual(posts[1][1]["checks"], [{"id": "editor", "exitCode": 0, "output": "1.94.2"}])

    def test_network_blips_do_not_stop_the_agent(self):
        blip = toolchain_agent.AgentError("Could not reach server")
        code, posts, out = self.run_serve([blip, blip, {"status": "CHECKING", "stationId": "editor-isle-tower", "requestedAt": 1}])
        self.assertEqual(len(posts), 1)
        self.assertEqual(out.count("Lost contact"), 1)

    def test_expired_token_ends_the_agent(self):
        code, posts, out = self.run_serve([toolchain_agent.AgentError("expired", 401)])
        self.assertEqual(code, 1)
        self.assertIn("Pair a new agent", out)

    def test_path_is_refreshed_before_each_check(self):
        self.run_serve([{"status": "CHECKING", "stationId": "editor-isle-tower", "requestedAt": 1},
                        {"status": "CHECKING", "stationId": "editor-isle-tower", "requestedAt": 2}])
        self.assertEqual(self.refresh_path.call_count, 2)

    def test_stops_when_no_longer_wanted(self):
        wanted = iter([True, False])
        code, posts, out = self.run_serve([{"status": "CHECKING", "stationId": "editor-isle-tower", "requestedAt": 1}],
                                          still_wanted=lambda: next(wanted))
        self.assertEqual((code, len(posts)), (0, 1))
        self.assertIn("Agent stopped", out)

    def test_results_for_a_station_the_game_left_are_skipped(self):
        def moved_on(_body):
            raise toolchain_agent.AgentError("different station", 409)
        code, posts, out = self.run_serve([{"status": "CHECKING", "stationId": "editor-isle-tower", "requestedAt": 1}], post=moved_on)
        self.assertIn("moved on", out)


class WatchTest(unittest.TestCase):
    """After a failed check the agent notices the fix without another click in the game."""

    MISSING = (127, "command not found: code")
    FIXED = (0, "1.94.2")

    def play(self, code_results, polls=8, post_errors=(), statuses=None, **serve_options):
        """Serve with `code --version` answering code_results in turn; the last one repeats."""
        clock = itertools.count(0, 10).__next__  # every look at the clock is 10 s later
        answers = list(code_results)
        errors = list(post_errors)
        posts, runs = [], []
        state = {"status": "CHECKING", "stationId": "editor-isle-tower", "requestedAt": 1}

        def fake_run(command, cwd=None):
            if command[0] != "code":
                return 127, f"command not found: {command[0]}"
            runs.append(command)
            return answers.pop(0) if len(answers) > 1 else answers[0]

        def fake_post(url, body, token=None):
            posts.append(body)
            if errors:
                raise errors.pop(0)
            passed = body["checks"][0]["exitCode"] == 0
            state["status"] = "VERIFIED" if passed else "FAILED"
            return {"status": state["status"], "checks": [{"id": "editor", "label": "Editor", "passed": passed}]}

        polled = iter(range(polls))

        def fake_get(url, token=None):
            turn = next(polled)
            return {**state, **(statuses or {}).get(turn, {})}

        with mock.patch.object(toolchain_agent, "get_json", side_effect=fake_get), \
                mock.patch.object(toolchain_agent, "post_json", side_effect=fake_post), \
                mock.patch.object(toolchain_agent, "run_command", side_effect=fake_run), \
                mock.patch.object(toolchain_agent, "refresh_path"), redirect_stdout(io.StringIO()):
            with self.assertRaises(StopIteration):
                toolchain_agent.serve("http://localhost:8585", "abc", "t", "linux", Path("."),
                                      sleep=lambda _seconds: None, clock=clock, **serve_options)
        return [post["checks"][0]["exitCode"] for post in posts], len(runs)

    def test_the_fix_is_reported_without_check_again(self):
        sent, _ = self.play([self.MISSING, self.MISSING, self.FIXED], polls=20)
        self.assertEqual(sent, [127, 0])

    def test_nothing_is_sent_while_nothing_changes(self):
        sent, runs = self.play([self.MISSING], polls=20)
        self.assertEqual(sent, [127])
        self.assertGreater(runs, 2)

    def test_watching_ends_after_the_limit(self):
        with mock.patch.object(toolchain_agent, "WATCH_LIMIT_SECONDS", 0):
            _, runs = self.play([self.MISSING], polls=20)
        self.assertEqual(runs, 1)

    def test_watching_ends_when_the_game_moves_on(self):
        elsewhere = {turn: {"stationId": "build-bridge", "status": "FAILED"} for turn in range(1, 20)}
        _, runs = self.play([self.MISSING], polls=20, statuses=elsewhere)
        self.assertEqual(runs, 1)

    def test_no_watch_waits_for_check_again(self):
        sent, runs = self.play([self.MISSING, self.FIXED], polls=20, watch_failures=False)
        self.assertEqual((sent, runs), ([127], 1))

    def test_results_lost_by_the_network_are_sent_again(self):
        sent, _ = self.play([self.FIXED], post_errors=[toolchain_agent.AgentError("connection lost")])
        self.assertEqual(sent, [0, 0])

    def test_results_the_server_refused_are_not_sent_again(self):
        sent, _ = self.play([self.FIXED], post_errors=[toolchain_agent.AgentError("bad request", 400)])
        self.assertEqual(sent, [0])

    def test_apt_getting_older_is_not_a_change_but_apt_update_is(self):
        before = {"id": "apt-lists-refreshed", "exitCode": 0, "output": "90000"}
        self.assertTrue(toolchain_agent.same_answer(before, {**before, "output": "90005"}))
        self.assertFalse(toolchain_agent.same_answer(before, {**before, "output": "3"}))
        self.assertFalse(toolchain_agent.same_answer({**before, "exitCode": 1, "output": "never"}, before))

    def test_an_unknown_station_does_not_end_the_agent(self):
        newer = {0: {"stationId": "station-from-the-future"}}
        sent, _ = self.play([self.FIXED], statuses=newer)
        self.assertEqual(sent, [0])


class MainFlowTest(unittest.TestCase):
    def test_pairs_once_then_serves_with_the_token_in_memory(self):
        calls = []

        def fake_post(url, body, token=None):
            calls.append((url, body, token))
            return {"sessionId": "abc", "stationId": "editor-isle-tower", "agentToken": "secret-token"}

        with mock.patch.object(toolchain_agent.getpass, "getpass", return_value="  the-code  "), \
                mock.patch.object(toolchain_agent, "post_json", side_effect=fake_post), \
                mock.patch.object(toolchain_agent, "serve", return_value=0) as serve, \
                mock.patch.object(toolchain_agent, "stop_background_agent") as stop_background, \
                redirect_stdout(io.StringIO()) as out:
            self.assertEqual(toolchain_agent.main(["--server", "http://localhost:8585", "--foreground"]), 0)
        stop_background.assert_called_once()  # one agent at a time

        self.assertEqual(calls, [("http://localhost:8585/api/toolchain/pair", {"pairingCode": "the-code"}, None)])
        self.assertEqual(serve.call_args.args[:4], ("http://localhost:8585", "abc", "secret-token", toolchain_agent.detect_os()))
        self.assertNotIn("secret-token", out.getvalue())
        self.assertNotIn("the-code", out.getvalue())
        self.assertEqual(serve.call_args.kwargs["poll_seconds"], toolchain_agent.DEFAULT_POLL_SECONDS)

    def test_by_default_the_agent_moves_to_the_background_and_frees_the_terminal(self):
        paired = {"sessionId": "abc", "stationId": "x", "agentToken": "secret-token"}
        with mock.patch.object(toolchain_agent.getpass, "getpass", return_value="the-code"), \
                mock.patch.object(toolchain_agent, "post_json", return_value=paired), \
                mock.patch.object(toolchain_agent, "serve") as serve, \
                mock.patch.object(toolchain_agent, "start_in_background") as background, \
                redirect_stdout(io.StringIO()) as out:
            code = toolchain_agent.main(["--server", "http://localhost:8585", "--poll-seconds", "5"])
        self.assertEqual(code, 0)
        serve.assert_not_called()
        self.assertEqual(background.call_args.args, ("http://localhost:8585", paired, Path(".").resolve(), 5.0, True))
        self.assertIn("Keep using this terminal", out.getvalue())
        self.assertNotIn("secret-token", out.getvalue())

    def test_rejected_code_prints_the_server_message(self):
        error = toolchain_agent.AgentError("Pairing code is invalid, expired, or already used", 401)
        with mock.patch.object(toolchain_agent.getpass, "getpass", return_value="old"), \
                mock.patch.object(toolchain_agent, "post_json", side_effect=error), \
                redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()) as err:
            self.assertEqual(toolchain_agent.main([]), 2)
        self.assertIn("already used", err.getvalue())


class BackgroundAgentTest(unittest.TestCase):
    """One background agent at a time, stopped through a run file rather than by killing a process id."""

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        run_file = mock.patch.object(toolchain_agent, "RUN_FILE", Path(folder.name) / "run")
        log_file = mock.patch.object(toolchain_agent, "LOG_FILE", Path(folder.name) / "log")
        run_file.start(), log_file.start()
        self.addCleanup(run_file.stop), self.addCleanup(log_file.stop)

    def test_the_token_goes_to_the_background_copy_over_a_pipe(self):
        paired = {"sessionId": "abc", "agentToken": "secret-token"}
        with mock.patch.object(toolchain_agent.subprocess, "Popen") as popen:
            toolchain_agent.start_in_background("http://localhost:8585", paired, Path("/repo"), 2.0)
        command = popen.call_args.args[0]
        self.assertIn("--serve-paired", command)
        self.assertNotIn("secret-token", " ".join(command))
        handoff = json.loads(popen.return_value.stdin.write.call_args.args[0])
        self.assertEqual((handoff["sessionId"], handoff["agentToken"]), ("abc", "secret-token"))
        self.assertTrue(toolchain_agent.is_current_run(handoff["runId"]))

    def test_a_newer_agent_takes_over_and_stop_ends_it(self):
        with mock.patch.object(toolchain_agent.subprocess, "Popen") as popen:
            toolchain_agent.start_in_background("http://localhost:8585", {"sessionId": "a", "agentToken": "t"}, Path("."), 2.0)
            first = json.loads(popen.return_value.stdin.write.call_args.args[0])["runId"]
            toolchain_agent.start_in_background("http://localhost:8585", {"sessionId": "b", "agentToken": "t"}, Path("."), 2.0)
            second = json.loads(popen.return_value.stdin.write.call_args.args[0])["runId"]
        self.assertFalse(toolchain_agent.is_current_run(first))
        self.assertTrue(toolchain_agent.is_current_run(second))

        with redirect_stdout(io.StringIO()) as out:
            self.assertEqual(toolchain_agent.main(["--stop"]), 0)
        self.assertIn("Stopping", out.getvalue())
        self.assertFalse(toolchain_agent.is_current_run(second))


class PathRefreshTest(unittest.TestCase):
    def test_fresh_entries_come_first_without_duplicates(self):
        sep = toolchain_agent.os.pathsep
        merged = toolchain_agent.merge_path(sep.join(["/opt/homebrew/bin", "/usr/bin"]), sep.join(["/usr/bin", "/bin"]))
        self.assertEqual(merged.split(sep), ["/opt/homebrew/bin", "/usr/bin", "/bin"])

    def test_reads_the_path_after_the_marker_and_ignores_startup_noise(self):
        output = "Welcome to zsh!\n" + toolchain_agent.PATH_MARKER + "/new/bin:/usr/bin"
        completed = mock.Mock(stdout=output)
        with mock.patch.object(toolchain_agent.platform, "system", return_value="Darwin"), \
                mock.patch.object(toolchain_agent.subprocess, "run", return_value=completed):
            self.assertEqual(toolchain_agent.login_shell_path(), "/new/bin:/usr/bin")
            self.assertEqual(toolchain_agent.subprocess.run.call_args.args[0][1], "-ilc")  # macOS Terminal opens login shells

    def test_a_broken_shell_leaves_the_path_alone(self):
        with mock.patch.object(toolchain_agent.platform, "system", return_value="Linux"), \
                mock.patch.object(toolchain_agent.subprocess, "run", side_effect=OSError("no shell")), \
                mock.patch.dict(toolchain_agent.os.environ, {"PATH": "/usr/bin"}):
            toolchain_agent.refresh_path()
            self.assertEqual(toolchain_agent.os.environ["PATH"], "/usr/bin")


LAUNCHER = Path(__file__).resolve().parent / "toolchain_agent.sh"


class LauncherTest(unittest.TestCase):
    """toolchain_agent.sh starts the agent, or says how to install Python when it is missing."""

    def run_launcher(self, python3_script, uname="Linux", args=()):
        with tempfile.TemporaryDirectory() as fake_bin:
            fakes = {"python3": python3_script, "uname": f'echo "{uname}"'}
            for name, body in fakes.items():
                path = Path(fake_bin) / name
                path.write_text(f"#!/bin/sh\n{body}\n")
                path.chmod(0o755)
            # The fakes come first, so they hide any real python3 on this computer.
            env = {**os.environ, "PATH": f"{fake_bin}:{os.environ['PATH']}"}
            return subprocess.run(["bash", str(LAUNCHER), *args], env=env,
                                  capture_output=True, text=True, timeout=30)

    def test_starts_the_agent_and_passes_options_through(self):
        # A ready python3 passes the version check (-c ...) and then runs the agent.
        result = self.run_launcher('[ "$1" = -c ] && exit 0; echo "ran: $*"',
                                   args=("--server", "http://localhost:8585"))
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("toolchain_agent.py --server http://localhost:8585", result.stdout)

    def test_missing_python_on_linux_shows_the_apt_command(self):
        result = self.run_launcher("exit 127")
        self.assertEqual(result.returncode, 1)
        self.assertIn("sudo apt update && sudo apt install -y python3", result.stdout)
        self.assertNotIn("ran:", result.stdout)

    def test_missing_python_on_macos_shows_the_developer_tools_command(self):
        result = self.run_launcher("exit 1", uname="Darwin")
        self.assertEqual(result.returncode, 1)
        self.assertIn("xcode-select --install", result.stdout)

    def test_too_old_python_counts_as_missing(self):
        # The version check exits 1 when python3 is older than the agent needs.
        result = self.run_launcher('[ "$1" = -c ] && exit 1; echo "ran: $*"')
        self.assertEqual(result.returncode, 1)
        self.assertIn("needs Python 3.7 or newer", result.stdout)
        self.assertNotIn("ran:", result.stdout)


if __name__ == "__main__":
    unittest.main()
