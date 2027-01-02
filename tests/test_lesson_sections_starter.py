"""The Lesson Builder's sections starter goes through the real converter with every section and runner.

Authors copy this notebook and fill it in, so it has to build as is: each runner a working include,
the AI grader's weighted hack headings in order, and the OCS lesson sections in their usual order.
"""
import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import yaml

import scripts.convert_notebooks as converter

STARTER = (Path(__file__).resolve().parent.parent
           / "_projects/lessons/lesson-builder/notebooks/2026-12-11-template-lesson-sections.ipynb")


def convert_starter():
    with tempfile.TemporaryDirectory() as folder:
        output = Path(folder) / "lesson.md"
        with mock.patch.object(converter, "get_relative_output_path", return_value=str(output)):
            converter.convert_notebook_to_markdown_with_front_matter(str(STARTER))
        return output.read_text(encoding="utf-8")


class LessonSectionsStarterTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.markdown = convert_starter()
        cls.front_matter = yaml.safe_load(cls.markdown.split("---", 2)[1])

    def test_the_starter_stays_out_of_catalogs_courses_and_assignments(self):
        self.assertEqual("/lesson-builder/templates/sections/", self.front_matter["permalink"])
        self.assertIs(True, self.front_matter["hide"])
        self.assertEqual("draft", self.front_matter["lesson_status"])
        self.assertIs(False, self.front_matter["assignment"])
        self.assertNotIn("courses", self.front_matter)

    def test_every_section_is_there_in_order(self):
        sections = [line for line in self.markdown.splitlines() if line.startswith("## ")]
        self.assertEqual([
            "## 1. Opening Question (In-Class)",
            "## 2. Lesson Plan",
            "## 3. Reference Guide (On Your Own)",
            "## 4. Code Examples (In-Class)",
            "## 5. Hacks & Practice Tasks",
            "## 6. Lesson Revisions",
            "## 7. Feedback Evidence",
            "## 8. LxD Cycle Process",
            "## 9. References",
        ], sections)

    def test_every_runner_becomes_its_include(self):
        self.assertEqual(3, self.markdown.count("{% include projects/runners/code.html"))
        self.assertEqual(3, self.markdown.count('language="javascript"'))
        self.assertEqual(3, self.markdown.count("{% include projects/runners/reflection.html"))
        self.assertEqual(1, self.markdown.count("{% include projects/runners/mcq.html"))
        self.assertNotIn("RUNNER:", self.markdown.replace("// CODE_RUNNER", ""))

    def test_runner_ids_are_unique(self):
        for runner_id in ("starter-opening", "starter-predict-1", "starter-mcq", "starter-reflection"):
            self.assertEqual(1, self.markdown.count(f'runner_id="{runner_id}"'), runner_id)

    def test_the_ai_grader_finds_four_weighted_hacks_that_add_to_100(self):
        headings = [line for line in self.markdown.splitlines() if line.startswith("### Hack #")]
        self.assertEqual([
            "### Hack #1 (Weight: 20%): Popcorn Hack",
            "### Hack #2 (Weight: 20%): MCQ Check",
            "### Hack #3 (Weight: 40%): Homework Hack",
            "### Hack #4 (Weight: 20%): Reflection",
        ], headings)

    def test_the_opening_question_comes_first_and_the_predict_box_before_its_code(self):
        opening = self.markdown.index('runner_id="starter-opening"')
        predict = self.markdown.index('runner_id="starter-predict-1"')
        first_code = self.markdown.index("{% include projects/runners/code.html")
        self.assertLess(opening, self.markdown.index("## 2. Lesson Plan"))
        self.assertLess(predict, first_code)

    def test_markdown_cells_follow_the_notebook_rules(self):
        cells = json.loads(STARTER.read_text(encoding="utf-8"))["cells"]
        text = ["".join(cell["source"]) for cell in cells if cell["cell_type"] == "markdown"]
        prose = [cell for cell in text if "MCQ_RUNNER" not in cell]
        self.assertFalse([cell for cell in prose if "```" in cell], "fence code with ~~~ in markdown cells")
        self.assertFalse([line for cell in text for line in cell.splitlines() if line.startswith("# ")], "no h1")


if __name__ == "__main__":
    unittest.main()
