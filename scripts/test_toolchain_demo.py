"""Tests for toolchain_demo.sh (hide tools for a Toolchain Trail demo, then restore).

Each test runs the real script with HOME set to a throwaway folder, so no real
settings are touched. Run from the repository root:
    python3 -m unittest discover -s scripts -p 'test_toolchain_demo.py' -v
"""

import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent / "toolchain_demo.sh"
STARTUP_LINES = "# my own settings\nexport PATH=\"/opt/gems/bin:$PATH\"\n"


class ToolchainDemoTest(unittest.TestCase):
    def setUp(self):
        self.home = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.home)
        # Pretend tools: a "real" ruby, bundle, code and so on that print a version,
        # and a "real" pip module (the container's own pip may be missing).
        self.tools = self.home / "real-tools"
        self.tools.mkdir()
        for name in ("python", "pip", "ruby", "bundle", "gem", "code"):
            tool = self.tools / name
            tool.write_text(f"#!/bin/sh\necho real {name}\n")
            tool.chmod(0o755)
        self.real_python = self.home / "real-python"
        (self.real_python / "pip").mkdir(parents=True)
        (self.real_python / "pip" / "__init__.py").write_text("")
        (self.real_python / "pip" / "__main__.py").write_text('print("pip 24.0 real")\n')
        (self.home / ".bashrc").write_text(STARTUP_LINES)
        self.pages = self.home / "opencs" / "pages"
        self.pages.mkdir(parents=True)
        (self.pages / "my-work.txt").write_text("unpushed work")
        self.git("config", "--global", "user.name", "Hope Demo")
        self.git("config", "--global", "user.email", "hope@school.org")
        self.git("config", "--global", "credential.helper", "store")

    def env(self):
        return {"HOME": str(self.home), "SHELL": "/bin/bash",
                "PATH": f"{self.tools}:/usr/bin:/bin", "PYTHONPATH": str(self.real_python), "LANG": "C"}

    def git(self, *args):
        return subprocess.run(["git", *args], env=self.env(), capture_output=True, text=True)

    def demo(self, *args, script=SCRIPT, cwd=None, stdin=None):
        return subprocess.run(["bash", str(script), *args], env=self.env(), cwd=cwd or self.home,
                              input=stdin, capture_output=True, text=True)

    def fresh_terminal(self, command):
        """Run a command the way the agent does: an interactive bash that reads ~/.bashrc."""
        return subprocess.run(["bash", "-ic", command], env=self.env(), cwd=self.home,
                              capture_output=True, text=True, stdin=subprocess.DEVNULL)

    def test_hide_all_makes_each_station_fail_like_a_new_student(self):
        result = self.demo("hide", "all")
        self.assertEqual(result.returncode, 0, result.stderr)

        self.assertFalse(self.pages.exists())
        hidden_copy = self.home / ".toolchain-demo" / "folders" / "opencs_pages"
        self.assertTrue((hidden_copy / "my-work.txt").exists())  # not ending in opencs/pages, so it fails too
        self.assertEqual(self.fresh_terminal("ruby -v").returncode, 127)
        self.assertEqual(self.agent_runs(["code", "--version"]).returncode, 127)
        self.assertNotEqual(self.git("config", "--global", "user.name").returncode, 0)
        self.assertNotEqual(self.git("config", "--global", "user.email").returncode, 0)
        self.assertNotEqual(self.git("config", "--global", "credential.helper").returncode, 0)
        self.assertEqual(self.agent_started_from_a_terminal("python3", "-m", "pip", "--version").returncode, 1)

    def agent_started_from_a_terminal(self, *command):
        """An agent started in a new terminal, so it has that terminal's PYTHONPATH, running one check."""
        agent = self.home / "agent" / "toolchain_agent.py"
        agent.parent.mkdir(exist_ok=True)
        agent.write_text("import subprocess, sys\n"
                         "sys.exit(subprocess.run(sys.argv[1:]).returncode)\n")
        quoted = " ".join(f"'{part}'" for part in command)
        return self.fresh_terminal(f"python3 {agent} {quoted}")

    def test_the_agents_pip_check_fails_like_on_a_fresh_ubuntu(self):
        self.demo("hide", "compiler-canyon-forge")

        result = self.agent_started_from_a_terminal("python3", "-m", "pip", "--version")

        self.assertEqual(result.returncode, 1)
        self.assertTrue(result.stderr.strip().endswith(": No module named pip"), result.stderr)
        self.assertNotIn("demo", result.stderr.lower())
        self.assertEqual(self.fresh_terminal("python --version").returncode, 127)
        self.assertEqual(self.fresh_terminal("pip --version").returncode, 127)
        self.assertNotEqual(self.fresh_terminal("python3 -c 'import pip'").returncode, 0)

    def test_forge_setup_brings_back_python_and_pip(self):
        self.demo("hide", "compiler-canyon-forge")
        script = self.setup_script("activate_ubuntu.sh", "gem --version\npython --version\npip --version")

        self.assertEqual(self.fresh_terminal(f"{script}").returncode, 0)

        check = self.agent_started_from_a_terminal("python3", "-m", "pip", "--version")
        self.assertEqual(check.stdout.strip(), "pip 24.0 real")
        self.assertEqual(self.fresh_terminal("python --version").stdout.strip(), "real python")
        self.assertEqual(self.hidden_now(), [])

    def test_an_older_block_is_replaced_so_pip_is_hidden_too(self):
        bashrc = self.home / ".bashrc"
        bashrc.write_text(STARTUP_LINES + "# >>> toolchain-demo: hides tools for a Toolchain Trail demo "
                          "(undo: bash ~/.toolchain-demo/toolchain_demo.sh restore) >>>\n"
                          'export PATH="$HOME/.toolchain-demo/bin:$PATH"\n# <<< toolchain-demo <<<\n')

        self.demo("hide", "compiler-canyon-forge")

        self.assertEqual(bashrc.read_text().count("toolchain-demo <<<"), 1)
        self.assertEqual(self.agent_started_from_a_terminal("python3", "-m", "pip", "--version").returncode, 1)

    def test_restore_puts_everything_back_exactly(self):
        self.demo("hide", "all")
        result = self.demo("restore")
        self.assertEqual(result.returncode, 0, result.stderr)

        self.assertEqual((self.pages / "my-work.txt").read_text(), "unpushed work")
        self.assertEqual(self.fresh_terminal("ruby -v").stdout.strip(), "real ruby")
        self.assertEqual(self.git("config", "--global", "user.name").stdout.strip(), "Hope Demo")
        self.assertEqual(self.git("config", "--global", "user.email").stdout.strip(), "hope@school.org")
        self.assertEqual(self.git("config", "--global", "credential.helper").stdout.strip(), "store")
        self.assertEqual(self.agent_started_from_a_terminal("python3", "-m", "pip", "--version").stdout.strip(),
                         "pip 24.0 real")
        self.assertEqual((self.home / ".bashrc").read_text(), STARTUP_LINES)
        self.assertFalse((self.home / ".toolchain-demo" / "python").exists())
        self.assertIn("nothing", self.demo("status").stdout)

    def test_restore_keeps_a_clone_made_during_the_demo(self):
        self.demo("hide", "terminal-town-gate")
        self.pages.mkdir(parents=True)
        (self.pages / "live.txt").write_text("cloned live")

        self.demo("restore")

        self.assertEqual((self.pages / "my-work.txt").read_text(), "unpushed work")
        kept = list((self.home / "opencs").glob("pages-demo-*"))
        self.assertEqual(len(kept), 1)
        self.assertEqual((kept[0] / "live.txt").read_text(), "cloned live")

    def test_shared_command_stays_hidden_until_both_stations_are_restored(self):
        self.demo("hide", "compiler-canyon-forge", "build-bridge")

        self.demo("restore", "compiler-canyon-forge")
        self.assertEqual(self.fresh_terminal("ruby -v").stdout.strip(), "real ruby")
        self.assertEqual(self.fresh_terminal("bundle check").returncode, 127)

        self.demo("restore", "build-bridge")
        self.assertEqual(self.fresh_terminal("bundle check").stdout.strip(), "real bundle")
        self.assertEqual((self.home / ".bashrc").read_text(), STARTUP_LINES)

    def test_only_chosen_stations_are_hidden(self):
        self.demo("hide", "git-village-hall")

        self.assertTrue(self.pages.exists())
        self.assertEqual(self.fresh_terminal("ruby -v").stdout.strip(), "real ruby")
        self.assertNotEqual(self.git("config", "--global", "user.name").returncode, 0)

    def test_stations_can_be_picked_by_number(self):
        result = self.demo("hide", stdin="4\n")  # 4 = git-village-hall in the items file

        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.demo("status").stdout.split(), ["Hidden", "for", "the", "demo:", "git-village-hall"])

    def test_dry_run_changes_nothing(self):
        result = self.demo("hide", "all", "--dry-run")

        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("would move ~/opencs/pages", result.stdout)
        self.assertTrue(self.pages.exists())
        self.assertEqual((self.home / ".bashrc").read_text(), STARTUP_LINES)
        self.assertFalse((self.home / ".toolchain-demo").exists())

    def test_refuses_to_move_the_folder_you_are_standing_in(self):
        result = self.demo("hide", "terminal-town-gate", cwd=self.pages)

        self.assertEqual(result.returncode, 2)
        self.assertTrue(self.pages.exists())

    def test_restore_copy_works_while_the_checkout_is_moved_aside(self):
        checkout_scripts = self.pages / "scripts"
        checkout_scripts.mkdir()
        for name in ("toolchain_demo.sh", "toolchain_demo_items.txt"):
            shutil.copy(SCRIPT.parent / name, checkout_scripts / name)
        self.demo("hide", "all", script=checkout_scripts / "toolchain_demo.sh")
        self.assertFalse(self.pages.exists())

        result = self.demo("restore", script=self.home / ".toolchain-demo" / "toolchain_demo.sh")

        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue((checkout_scripts / "toolchain_demo.sh").exists())

    def setup_script(self, name, body):
        """A stand-in for a briefing's setup script, such as scripts/activate_ubuntu.sh."""
        script = self.home / "setup" / name
        script.parent.mkdir(exist_ok=True)
        script.write_text(f"#!/bin/bash\nset -e\n{body}\n")
        script.chmod(0o755)
        return script

    def hidden_now(self):
        stations = self.demo("status").stdout.split()[4:]
        return [] if stations == ["nothing"] else stations

    def test_hidden_command_looks_like_a_normal_missing_command(self):
        self.demo("hide", "compiler-canyon-forge")

        result = self.fresh_terminal("ruby -v")

        self.assertEqual(result.returncode, 127)
        self.assertEqual(result.stderr.strip().splitlines()[-1], "ruby: command not found")
        self.assertNotIn("demo", result.stderr.lower())

    def test_running_the_briefing_setup_script_brings_the_ruby_tools_back(self):
        self.demo("hide", "compiler-canyon-forge", "build-bridge", "git-village-hall")
        script = self.setup_script("activate_ubuntu.sh", "gem --version\nruby -v\nbundle -v")

        result = self.fresh_terminal(f"{script}")

        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.split("\n")[:3], ["real gem", "real ruby", "real bundle"])
        self.assertEqual(self.fresh_terminal("ruby -v").stdout.strip(), "real ruby")
        self.assertEqual(self.fresh_terminal("bundle check").stdout.strip(), "real bundle")
        self.assertEqual(self.hidden_now(), ["git-village-hall"])

    def test_a_setup_script_only_brings_back_its_own_stations(self):
        self.demo("hide", "build-bridge", "editor-isle-tower")
        script = self.setup_script("venv.sh", "bundle install")

        self.assertEqual(self.fresh_terminal(f"{script}").returncode, 0)

        self.assertEqual(self.fresh_terminal("bundle check").stdout.strip(), "real bundle")
        self.assertEqual(self.agent_runs(["code", "--version"]).returncode, 127)
        self.assertEqual(self.hidden_now(), ["editor-isle-tower"])

    def test_bundle_waits_for_ruby_like_it_would_for_a_student(self):
        self.demo("hide", "compiler-canyon-forge", "build-bridge")
        venv = self.setup_script("venv.sh", "bundle install")

        self.assertEqual(self.fresh_terminal(f"{venv}").returncode, 127)  # no Ruby yet, so no bundle
        self.fresh_terminal(str(self.setup_script("activate_ubuntu.sh", "gem --version")))

        self.assertEqual(self.fresh_terminal(f"{venv}").stdout.strip(), "real bundle")
        self.assertEqual(self.hidden_now(), [])

    def test_other_scripts_do_not_bring_tools_back(self):
        self.demo("hide", "compiler-canyon-forge")
        script = self.setup_script("something_else.sh", "ruby -v")

        self.assertEqual(self.fresh_terminal(f"{script}").returncode, 127)
        self.assertEqual(self.hidden_now(), ["compiler-canyon-forge"])

    def agent_runs(self, command):
        """Run a command the way the agent's check does: from a program named toolchain_agent.py."""
        agent = self.home / "agent" / "toolchain_agent.py"
        agent.parent.mkdir(exist_ok=True)
        agent.write_text("import subprocess, sys\n"
                         "sys.exit(subprocess.run(sys.argv[1:]).returncode)\n")
        path = f"{self.home}/.toolchain-demo/bin:{self.tools}:/usr/bin:/bin"
        return subprocess.run(["python3", str(agent), *command], env={**self.env(), "PATH": path},
                              capture_output=True, text=True)

    def test_the_agent_checking_code_does_not_bring_the_editor_back(self):
        self.demo("hide", "editor-isle-tower")

        self.assertEqual(self.agent_runs(["code", "--version"]).returncode, 127)
        self.assertEqual(self.hidden_now(), ["editor-isle-tower"])

    def test_typing_the_fix_step_code_version_brings_the_editor_back(self):
        self.demo("hide", "editor-isle-tower")

        typed = self.fresh_terminal("code --version")

        self.assertEqual(typed.stdout.strip(), "real code")
        self.assertEqual(self.agent_runs(["code", "--version"]).stdout.strip(), "real code")
        self.assertEqual(self.hidden_now(), [])

    def test_opening_a_folder_with_code_brings_the_editor_back(self):
        self.demo("hide", "editor-isle-tower")

        opened = self.fresh_terminal("code .")

        self.assertEqual(opened.stdout.strip(), "real code")
        self.assertEqual(self.hidden_now(), [])

    def test_forge_setup_brings_back_bundle_even_when_build_bridge_hid_it(self):
        # Like the real activate_ubuntu.sh: it puts its own gem folder first on PATH,
        # so its "bundle -v" runs the freshly installed bundle and never meets the stub.
        gem_bin = self.home / ".local" / "gems" / "bin"
        gem_bin.mkdir(parents=True)
        shutil.copy(self.tools / "bundle", gem_bin / "bundle")
        self.demo("hide", "compiler-canyon-forge", "build-bridge")
        script = self.setup_script("activate_ubuntu.sh",
                                   f'export PATH="{gem_bin}:$PATH"\ngem --version\nbundle -v')

        self.assertEqual(self.fresh_terminal(f"{script}").returncode, 0)

        self.assertEqual(self.agent_runs(["bundle", "-v"]).stdout.strip(), "real bundle")
        self.assertEqual(self.agent_runs(["ruby", "-v"]).stdout.strip(), "real ruby")
        self.assertEqual(self.hidden_now(), [])

    def test_a_terminal_that_remembered_the_stub_path_still_works(self):
        self.demo("hide", "compiler-canyon-forge")
        self.fresh_terminal(str(self.setup_script("activate_ubuntu.sh", "gem --version")))

        remembered = subprocess.run([str(self.home / ".toolchain-demo" / "bin" / "ruby"), "-v"],
                                    env={**self.env(), "PATH": f"{self.home}/.toolchain-demo/bin:{self.tools}:/usr/bin:/bin"},
                                    capture_output=True, text=True)

        self.assertEqual(remembered.stdout.strip(), "real ruby")

    def test_restore_after_a_station_came_back_cleans_up_everything(self):
        self.demo("hide", "all")
        self.fresh_terminal(str(self.setup_script("activate_ubuntu.sh", "gem --version")))

        self.demo("restore")

        self.assertFalse((self.home / ".toolchain-demo" / "bin").exists())
        self.assertEqual((self.home / ".bashrc").read_text(), STARTUP_LINES)
        self.assertEqual(self.git("config", "--global", "user.name").stdout.strip(), "Hope Demo")

    def test_unknown_station_is_refused(self):
        result = self.demo("hide", "no-such-station")

        self.assertEqual(result.returncode, 2)
        self.assertIn("Unknown station", result.stderr)


if __name__ == "__main__":
    unittest.main()
