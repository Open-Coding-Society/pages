#!/usr/bin/env python3
"""Tests for report.py. Run: python3 .github/security/test_report.py"""
import contextlib
import io
import json
import os
import subprocess
import tempfile
import unittest

import report


def git(*args):
    who = ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false"]
    subprocess.run(["git", *who, *args], check=True, capture_output=True)


def write(path, text):
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(text)


def sarif(line, severity="8.8", rule="js/xss", path="a.js", **extra):
    result = {"ruleId": rule, "message": {"text": "why, and how to fix"},
              "locations": [{"physicalLocation": {"artifactLocation": {"uri": path}, "region": {"startLine": line}}}], **extra}
    driver = {"name": "x", "rules": [{"id": rule, "properties": {"security-severity": severity}}]}
    return {"runs": [{"tool": {"driver": driver}, "results": [result]}]}


class ReportTest(unittest.TestCase):
    """Each test works in a small repository whose second commit changes line 2 of a.js."""

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.addCleanup(os.chdir, os.getcwd())
        os.chdir(folder.name)
        git("init", "-q")
        write("a.js", "one\ntwo\nthree\n")
        self.commit()
        write("a.js", "one\nTWO\nthree\n")

    def commit(self):
        git("add", "-A")
        git("commit", "-q", "-m", "x")

    def run_report(self, *args):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = report.main(list(args))
        return code, out.getvalue()

    def codeql(self, content):
        self.commit()
        write("r.sarif", json.dumps(content))
        return self.run_report("findings", "--only-changed-since", "HEAD^", "r.sarif")

    def test_a_high_finding_on_a_changed_line_fails(self):
        code, out = self.codeql(sarif(2))
        self.assertEqual(code, 1)
        self.assertIn("::error file=a.js,line=2,title=js/xss::why, and how to fix", out)

    def test_a_finding_on_an_old_line_passes(self):
        self.assertEqual(self.codeql(sarif(3))[0], 0)

    def test_a_lower_severity_passes(self):
        self.assertEqual(self.codeql(sarif(2, severity="6.1"))[0], 0)

    def test_a_codeql_comment_above_the_line_is_an_exception_for_that_rule_only(self):
        write("a.js", "// codeql[js/xss] constant text from this file\nTWO\nthree\n")
        self.assertEqual(self.codeql(sarif(2))[0], 0)
        write("r.sarif", json.dumps(sarif(2, rule="js/other")))
        self.assertEqual(self.run_report("findings", "--only-changed-since", "HEAD^", "r.sarif")[0], 1)

    def test_every_semgrep_finding_fails_except_a_suppressed_one(self):
        write("r.sarif", json.dumps(sarif(3)))
        self.assertEqual(self.run_report("findings", "r.sarif")[0], 1)
        write("r.sarif", json.dumps(sarif(3, suppressions=[{"kind": "inSource"}])))
        self.assertEqual(self.run_report("findings", "r.sarif")[0], 0)

    def test_a_secret_shows_its_fingerprint_and_the_note(self):
        write("r.sarif", json.dumps(sarif(1, rule="signing-secret", partialFingerprints={"commitSha": "abc"})))
        out = self.run_report("findings", "--note", "Replace the key.", "r.sarif")[1]
        self.assertIn("Replace the key.", out)
        self.assertIn("abc:a.js:signing-secret:1", out)

    def test_a_missing_result_file_is_an_error(self):
        with self.assertRaises(OSError):
            self.run_report("findings", "missing.sarif")

    def test_a_file_name_can_not_forge_a_message(self):
        write("r.sarif", json.dumps(sarif(1, path="a\n::warning::x.js")))
        self.assertNotIn("\n::warning::x", self.run_report("findings", "r.sarif")[1])

    def exceptions_for(self, line):
        write("a.js", "one\n%s\nthree\n" % line)
        self.commit()
        return self.run_report("secret-exceptions" if "gitleaks" in line else "exceptions", "HEAD^")

    def test_an_exception_with_a_rule_and_a_reason_is_shown_and_passes(self):
        for line in ("x // nosemgrep: user-text-as-html - titles come from this file",
                     "<!-- nosemgrep: user-text-as-html titles come from this file -->",
                     "# gitleaks:allow made-up key for the login test",
                     "// codeql[js/xss] titles come from this file"):
            code, out = self.exceptions_for(line)
            self.assertEqual((code, "Reviewed exception added" in out), (0, True), line)

    def test_an_exception_without_a_rule_or_a_reason_fails(self):
        for line in ("x // nosemgrep", "x // nosemgrep: user-text-as-html", "<!-- nosemgrep: user-text-as-html -->",
                     "x // NOSEMGREP", "k = 1  # gitleaks:allow", "// codeql[] because I said so", "// codeql[js/xss]"):
            self.assertEqual(self.exceptions_for(line)[0], 1, line)

    def test_a_secret_exception_that_a_later_commit_deletes_still_fails(self):
        self.exceptions_for("k = 1  # gitleaks:allow")
        write("a.js", "one\nclean\nthree\n")
        self.commit()
        self.assertEqual(self.run_report("secret-exceptions", "HEAD~2")[0], 1)

    def test_a_secret_exception_in_the_folder_of_the_check_counts_too(self):
        write(".github/security/notes.txt", "k = 1  # gitleaks:allow\n")
        self.commit()
        self.assertEqual(self.run_report("secret-exceptions", "HEAD^")[0], 1)

    def test_a_gitattributes_file_does_not_hide_a_change(self):
        write(".gitattributes", "* binary\n")
        self.assertEqual(self.exceptions_for("x // nosemgrep")[0], 1)
        self.assertEqual(self.exceptions_for("k = 1  # gitleaks:allow")[0], 1)
        write("a.js", "one\nTWO again\nthree\n")
        self.assertEqual(self.codeql(sarif(2))[0], 1)

    def test_an_edit_to_the_checks_is_shown(self):
        write(".github/workflows/security.yml", "on: push\n")
        self.commit()
        self.assertIn("edits the security check itself", self.run_report("exceptions", "HEAD^")[1])

    def test_added_lines_that_look_like_a_diff_header_are_text(self):
        write("a.js", "one\n++ b/other.js\nthree\n")
        self.commit()
        self.assertEqual(report.added_lines(report.git_diff("HEAD^")), {"a.js": {2: "++ b/other.js"}})


if __name__ == "__main__":
    unittest.main()
