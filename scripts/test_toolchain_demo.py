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
        # Pretend tools: a "real" ruby, bundle and code that print a version.
        self.tools = self.home / "real-tools"
        self.tools.mkdir()
        for name in ("ruby", "bundle", "gem", "code"):
            tool = self.tools / name
            tool.write_text(f"#!/bin/sh\necho real {name}\n")
            tool.chmod(0o755)
        (self.home / ".bashrc").write_text(STARTUP_LINES)
        self.pages = self.home / "opencs" / "pages"
        self.pages.mkdir(parents=True)
        (self.pages / "my-work.txt").write_text("unpushed work")
        self.git("config", "--global", "user.name", "Hope Demo")
        self.git("config", "--global", "user.email", "hope@school.org")

    def env(self):
        return {"HOME": str(self.home), "SHELL": "/bin/bash",
                "PATH": f"{self.tools}:/usr/bin:/bin", "LANG": "C"}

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
        self.assertEqual(self.fresh_terminal("code --version").returncode, 127)
        self.assertNotEqual(self.git("config", "--global", "user.name").returncode, 0)
        self.assertNotEqual(self.git("config", "--global", "user.email").returncode, 0)

    def test_restore_puts_everything_back_exactly(self):
        self.demo("hide", "all")
        result = self.demo("restore")
        self.assertEqual(result.returncode, 0, result.stderr)

        self.assertEqual((self.pages / "my-work.txt").read_text(), "unpushed work")
        self.assertEqual(self.fresh_terminal("ruby -v").stdout.strip(), "real ruby")
        self.assertEqual(self.git("config", "--global", "user.name").stdout.strip(), "Hope Demo")
        self.assertEqual(self.git("config", "--global", "user.email").stdout.strip(), "hope@school.org")
        self.assertEqual((self.home / ".bashrc").read_text(), STARTUP_LINES)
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

    def test_unknown_station_is_refused(self):
        result = self.demo("hide", "no-such-station")

        self.assertEqual(result.returncode, 2)
        self.assertIn("Unknown station", result.stderr)


if __name__ == "__main__":
    unittest.main()
