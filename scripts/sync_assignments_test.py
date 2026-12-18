#!/usr/bin/env python3
"""
Feed sample frontmatter through sync_assignments.py and check what it would send.

    python3 scripts/sync_assignments_test.py

To test a new case, add a row to CASES: a description, a file path, the frontmatter
(without `assignment: true`, which is added for you), and the fields you expect.
"""
import json
import os
import tempfile
from pathlib import Path

import sync_assignments
from sync_assignments import (
    DEFAULT_COURSE_CODES,
    DEFAULT_CREATOR_UIDS,
    DEFAULT_POINTS,
    AssignmentCatalog,
    SpringClient,
    SyncReport,
)

CASES = [
    (
        "good page keeps its values",
        "navigation/lesson.md",
        "title: Lesson\npoints: 5\nassignment_creator_uids: [alice, bob]\ncourses:\n  csa: {week: 1}",
        {"name": "Lesson", "points": 5.0, "creator_uids": ("alice", "bob"), "course_codes": ("CSA",)},
    ),
    (
        "missing fields get defaults",
        "navigation/empty.md",
        "",
        {"name": "empty", "description": "", "points": DEFAULT_POINTS, "due_date": None,
         "creator_uids": DEFAULT_CREATOR_UIDS, "course_codes": DEFAULT_COURSE_CODES},
    ),
    (
        "points that are not a number",
        "navigation/bad-points.md",
        "points: ten",
        {"points": DEFAULT_POINTS},
    ),
    (
        "creators written as text instead of a list",
        "navigation/bad-creators.md",
        "assignment_creator_uids: alice",
        {"creator_uids": DEFAULT_CREATOR_UIDS},
    ),
    (
        "courses written as a list instead of a mapping",
        "navigation/bad-courses.md",
        "courses: [csa, csp]",
        {"course_codes": DEFAULT_COURSE_CODES},
    ),
    (
        "title that is a list",
        "navigation/bad-title.md",
        "title: [one, two]",
        {"name": "bad-title"},
    ),
    (
        "post URL follows Jekyll's date style",
        "_posts/CSA/2026-01-02-my-post.md",
        "title: Post",
        {"content_url": "2026/01/02/my-post.html"},
    ),
    (
        "permalink wins and slashes are trimmed",
        "navigation/anything.md",
        "permalink: /csa/lesson/",
        {"content_url": "csa/lesson"},
    ),
    (
        "team-taught page",
        "navigation/team.md",
        "team_teach: true",
        {"team_teach": True},
    ),
    (
        "team_teach written as text is not set",
        "navigation/bad-team.md",
        "team_teach: yes please",
        {"team_teach": None},
    ),
    (
        "unit comes from the title and the primary topic",
        "navigation/unit-title.md",
        "title: 2.03 if Statements\ncategories: [Java, If-Statements]",
        {"unit": "java:2"},
    ),
    (
        "unit reads categories written as text, as Jekyll does",
        "navigation/unit-text-categories.md",
        "title: Unit 4 Quiz\ncategories: Java Arrays",
        {"unit": "java:4"},
    ),
    (
        "a title without a unit gives none",
        "navigation/unit-none.md",
        "title: 2016 FRQ 3\ncategories: [Java]",
        {"unit": None},
    ),
    (
        "a page without a primary topic gives none",
        "navigation/unit-no-topic.md",
        "title: 1.01 Variables",
        {"unit": None},
    ),
    (
        "a `unit:` line is ignored: the title decides",
        "navigation/unit-ignored.md",
        "title: 3.01 Abstraction\ncategories: [Java]\nunit: 9",
        {"unit": "java:3"},
    ),
]


def run_case(path, frontmatter):
    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        page = root / path
        page.parent.mkdir(parents=True, exist_ok=True)
        page.write_text(f"---\nassignment: true\n{frontmatter}\n---\n", encoding="utf-8")
        assignments = list(AssignmentCatalog(SyncReport()).scan(root))
    return assignments[0] if assignments else None


failures = 0
for description, path, frontmatter, expected in CASES:
    assignment = run_case(path, frontmatter)
    wrong = {
        field: getattr(assignment, field, None)
        for field, value in expected.items()
        if getattr(assignment, field, None) != value
    }
    if assignment is not None and not wrong:
        print(f"PASS  {description}")
        continue
    failures += 1
    print(f"FAIL  {description}")
    for field, actual in wrong.items():
        print(f"        {field}: expected {expected[field]!r}, got {actual!r}")

# teamTeach is always sent, so dropping the flag from a page also clears it in Spring.
for frontmatter, expected in (("team_teach: true", "true"), ("", "false")):
    sent = run_case("navigation/payload.md", frontmatter).with_defaults().to_payload()["teamTeach"]
    if sent == expected:
        print(f"PASS  payload teamTeach={expected}")
    else:
        failures += 1
        print(f"FAIL  payload teamTeach: expected {expected!r}, got {sent!r}")

# unit is always sent, blank without one, so a lesson renamed out of its unit leaves it in Spring too.
for frontmatter, expected in (("title: 2.01 Algorithms\ncategories: [Java]", "java:2"), ("", "")):
    sent = run_case("navigation/payload.md", frontmatter).with_defaults().to_payload()["unit"]
    if sent == expected:
        print(f"PASS  payload unit={expected!r}")
    else:
        failures += 1
        print(f"FAIL  payload unit: expected {expected!r}, got {sent!r}")

# Like the name, the unit follows the notebook (the editable source) when its post is out of date.
notebook = sync_assignments.Assignment(path=Path("a.ipynb"), content_url="x", name="2.01 A", unit="java:2")
post = sync_assignments.Assignment(path=Path("a.md"), content_url="x", name="1.01 A", unit="java:1")
merged = post.merge(notebook)
if merged.unit == "java:2":
    print("PASS  the notebook's unit wins over its post's")
else:
    failures += 1
    print(f"FAIL  the notebook's unit wins over its post's: got {merged.unit!r}")

# The same unit keys as the Grades dashboard (tests/fixtures/lesson_units.json, also read by
# _projects/systems/grades/tests/lesson_units.test.mjs), from the real topics_primary.yml.
fixture = Path(__file__).resolve().parent.parent / "tests" / "fixtures" / "lesson_units.json"
units = sync_assignments.LessonUnits.load(sync_assignments.PRIMARY_TOPICS_FILE)
for case in json.loads(fixture.read_text(encoding="utf-8"))["cases"]:
    got = units.key(case["title"], case["categories"])
    if got == case["unit"]:
        print(f"PASS  unit key of {case['title']!r} {case['categories']} is {got!r}")
    else:
        failures += 1
        print(f"FAIL  unit key of {case['title']!r} {case['categories']}: expected {case['unit']!r}, got {got!r}")

# A missing topics file stops the run with its path, rather than syncing every lesson without a unit.
try:
    sync_assignments.LessonUnits.load(Path("no/such/topics_primary.yml"))
    failures += 1
    print("FAIL  a missing primary topics file is refused")
except RuntimeError as error:
    if "no/such" in str(error):
        print("PASS  a missing primary topics file is refused, naming it")
    else:
        failures += 1
        print(f"FAIL  the refusal names the file: {error}")


# ---- a production run against a stub Spring: what fails the job, and what the summary page lists

class FakeResponse:
    def __init__(self, status_code, text=""):
        self.status_code = status_code
        self.text = text
        self.ok = 200 <= status_code < 300


class StubSpring(SpringClient):
    """Answers each contentUrl from `answers` (default 200) without any network."""
    answers = {}

    def __init__(self, *args, **kwargs):
        pass

    def login(self, uid, password):
        pass

    def upsert(self, assignment):
        return FakeResponse(*self.answers.get(assignment.content_url, (200, "{}")))


def run_sync(pages, answers, password="secret"):
    """Runs main() on the given pages; returns (exit code, summary page text)."""
    real_client = sync_assignments.SpringClient
    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        for name, frontmatter in pages.items():
            page = root / "navigation" / f"{name}.md"
            page.parent.mkdir(parents=True, exist_ok=True)
            page.write_text(f"---\nassignment: true\npermalink: /{name}/\n{frontmatter}\n---\n", encoding="utf-8")
        summary_file = root / "summary.md"
        os.environ["GITHUB_STEP_SUMMARY"] = str(summary_file)
        StubSpring.answers = answers
        sync_assignments.SpringClient = StubSpring
        try:
            code = sync_assignments.main(["--root", str(root), "--password", password])
        finally:
            sync_assignments.SpringClient = real_client
            del os.environ["GITHUB_STEP_SUMMARY"]
        summary = summary_file.read_text(encoding="utf-8") if summary_file.exists() else ""
    return code, summary


checks = 0


def check(description, passed):
    global checks, failures
    checks += 1
    if passed:
        print(f"PASS  {description}")
    else:
        failures += 1
        print(f"FAIL  {description}")


unknown_creator = (400, '{"error":"Unknown creator uid(s)","unknownCreatorUids":["ghost"]}')
pages = {"team": "team_teach: true", "plain": ""}

code, summary = run_sync(pages, {"team": unknown_creator})
check("a team-taught page Spring rejected fails the job", code == 1)
check("the summary page names the unsaved team-taught lesson",
      "Team-taught lessons not saved in Spring" in summary and "- `team`" in summary)
check("the summary page lists Spring's reason in the problem table",
      "Unknown creator uid(s)" in summary and "| Skipped |" in summary)

code, summary = run_sync(pages, {"team": (500, "boom")})
check("a team-taught page Spring crashed on fails the job", code == 1 and "| Failed |" in summary)

code, summary = run_sync(pages, {"plain": unknown_creator})
check("a rejected page that is not team-taught is listed but does not fail the job",
      code == 0 and "plain.md" in summary and "Team-taught" not in summary)

code, summary = run_sync(pages, {})
check("a clean run passes and its summary has no problem tables",
      code == 0 and "2 sent" in summary and "Pages not saved" not in summary)

code, summary = run_sync(pages, {"team": unknown_creator}, password="")
check("a dry run never fails, since Spring is not asked", code == 0 and "dry run" in summary)

check("table cells keep pipes and newlines from breaking the row",
      sync_assignments.markdown_cell("a|b\nc") == "a\\|b c")

print(f"\n{len(CASES) + 2 + checks - failures} passed, {failures} failed")
raise SystemExit(1 if failures else 0)
