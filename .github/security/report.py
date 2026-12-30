#!/usr/bin/env python3
"""Turns scan results into messages on the pull request, and decides whether they fail the check.

  report.py findings [--only-changed-since COMMIT] [--note TEXT] FILE.sarif...
      Shows each finding at its file and line, with TEXT added to it. Exit 1 if there are any.
      Semgrep has already dropped what the base has too. CodeQL has not, so with --only-changed-since a finding
      counts only if it is on a line that changed since COMMIT and its severity is high (7.0 or more).

  report.py exceptions COMMIT
      Lists the reviewed false positives that this change adds, and the edits it makes to the checks themselves, so
      that a reviewer sees them. Exit 1 if an exception does not say which rule it is for and why.

Standard library only. Tests: python3 .github/security/test_report.py
"""
import argparse
import json
import re
import subprocess
import sys
from pathlib import Path
from urllib.parse import unquote

HOW_TO = "Reviewed and safe? See .github/security/README.md, 'When a finding is wrong'."
SAMPLES = ".github/security/semgrep/"
HIGH = 7.0
MIN_REASON = 10
CHECK_FILES = (".github/workflows/", ".github/security/", ".github/CODEOWNERS", ".semgrepignore", ".gitleaksignore")
MARKER = re.compile(r"(?P<kind>nosem(?:grep)?|gitleaks:allow|codeql\[(?P<query>[^\]]*)\])(?P<rest>.*)")


def escape(text, is_property=False):
    """GitHub reads % and line breaks in these messages as commands, and : and , too in a property."""
    text = str(text).replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")
    return text.replace(":", "%3A").replace(",", "%2C") if is_property else text


def annotate(level, path, line, title, message):
    print("::%s file=%s,line=%d,title=%s::%s" % (level, escape(path, True), line, escape(title, True), escape(message)))
    print("  %s:%d  %s\n" % (escape(path), line, escape(title)))


def git_diff(base):
    command = ["git", "-c", "core.quotepath=off", "diff", "--no-ext-diff", "--no-color", "--no-renames", "--unified=0", base, "HEAD"]
    return subprocess.run(command, check=True, capture_output=True, encoding="utf-8", errors="replace").stdout


def added_lines(diff):
    """{path: {line number: text}} for the lines a diff made with --unified=0 adds."""
    files, current, number, left = {}, None, 0, 0
    for line in diff.split("\n"):
        if left and line.startswith("+"):
            files.setdefault(current, {})[number] = line[1:]
            number, left = number + 1, left - 1
        elif line.startswith("+++ "):
            name = line[4:].rstrip("\t").strip('"')
            current = name[2:] if name.startswith("b/") else None
        elif line.startswith("@@ "):
            start, count = re.match(r"@@ -\S+ \+(\d+)(?:,(\d+))? @@", line).groups()
            number, left = int(start), int(count or 1)
    return files


def results(sarif):
    """Each result that no nosemgrep comment suppresses: rule, path, first and last line, message, severity or None."""
    for run in sarif["runs"]:
        tool = run["tool"]
        rules = {}
        for part in [tool["driver"]] + tool.get("extensions", []):
            rules.update({rule["id"]: rule for rule in part.get("rules", [])})
        for result in run.get("results") or []:
            if result.get("suppressions"):
                continue  # a nosemgrep comment, which the exceptions command shows
            rule = result.get("ruleId") or result["rule"]["id"]
            severity = rules.get(rule, {}).get("properties", {}).get("security-severity")
            rule = rule.removeprefix("rules.")  # semgrep puts the folder of the rules in front
            message = result["message"]["text"]
            place = result["locations"][0]["physicalLocation"]
            region = place.get("region", {})
            first = region.get("startLine", 1)
            path = unquote(place["artifactLocation"]["uri"])
            commit = result.get("partialFingerprints", {}).get("commitSha")
            if commit:  # gitleaks: the line to put in .gitleaksignore
                message += " Fingerprint: %s:%s:%s:%d" % (commit, path, rule, first)
            yield rule, path, first, region.get("endLine", first), message, float(severity) if severity else None


def unread(sarif):
    """What the scanner says it could not read, so that a file it skipped is not taken for a clean one."""
    for run in sarif["runs"]:
        for invocation in run.get("invocations") or []:
            for note in invocation.get("toolExecutionNotifications") or []:
                if note.get("level") in ("error", "warning"):
                    yield note["message"]["text"].strip().split("\n")[0]


def has_exception(path, line, rule):
    """True when the line, or the one above it, has a codeql[rule] comment."""
    try:
        text = Path(path).read_text(encoding="utf-8", errors="replace").split("\n")
    except OSError:
        return False
    return any("codeql[%s]" % rule in near for near in text[max(0, line - 2):line])


def findings(paths, base, advice):
    changed = added_lines(git_diff(base)) if base else None
    count = 0
    for path in paths:
        sarif = json.loads(Path(path).read_text(encoding="utf-8"))
        for note in unread(sarif) if changed is None else ():
            print("::warning title=Not fully scanned::" + escape(note))
        for rule, file, first, last, message, severity in results(sarif):
            if changed is not None:
                touched = changed.get(file, {})
                if severity is None or severity < HIGH or file.startswith(SAMPLES):
                    continue
                if not any(first <= line <= last for line in touched) or has_exception(file, first, rule):
                    continue
            count += 1
            annotate("error", file, first, rule, "\n\n".join(filter(None, [message, advice, HOW_TO])))
    print("%d new finding(s)." % count)
    return 1 if count else 0


def problem_with(kind, query, rest):
    """Why this exception is not acceptable, or None."""
    if kind.startswith("nosem"):
        named = re.match(r":\s*([\w.\-]+)", rest)
        if not named:
            return "names no rule, so it would hide every rule on the line"
        rest = rest[named.end():]
    elif query is not None and not query.strip():
        return "names no rule"
    # Drop the end of the comment (-->, */, #}) and of a line inside a notebook or a string.
    reason = rest.rstrip(" \t\r\"',").removesuffix("\\n").strip(" \t:-*/#}>!\"'\\,")
    return None if len(reason) >= MIN_REASON else "gives no reason"


def exceptions(base):
    added = added_lines(git_diff(base))
    bad = 0
    names = subprocess.run(["git", "-c", "core.quotepath=off", "diff", "--no-renames", "--name-only", base, "HEAD"],
                           check=True, capture_output=True, encoding="utf-8").stdout.splitlines()
    edited = [path for path in names if path.startswith(CHECK_FILES)]
    if edited:
        annotate("warning", edited[0], 1, "This change edits the security check itself",
                 "Make sure it does not switch off or loosen a check before you approve it: " + ", ".join(edited))
    for path, lines in added.items():
        if path is None or path.startswith(".github/security/"):
            continue  # the documentation and the tests of this check show such comments
        for number, text in lines.items():
            found = MARKER.search(text)
            if not found:
                continue
            problem = problem_with(found["kind"], found["query"], found["rest"])
            if problem:
                bad += 1
                annotate("error", path, number, "Exception without a rule or a reason", "This exception %s. %s" % (problem, HOW_TO))
            else:
                annotate("warning", path, number, "Reviewed exception added", "Check that this reason holds: " + found[0].strip())
    return 1 if bad else 0


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    one = commands.add_parser("findings")
    one.add_argument("--only-changed-since", metavar="COMMIT")
    one.add_argument("--note", metavar="TEXT", default="")
    one.add_argument("files", nargs="+")
    two = commands.add_parser("exceptions")
    two.add_argument("base")
    args = parser.parse_args(argv)
    return findings(args.files, args.only_changed_since, args.note) if args.command == "findings" else exceptions(args.base)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
