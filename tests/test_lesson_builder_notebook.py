"""The Lesson Builder's sample notebook goes through the real converter with every runner intact.

The fixture is written by the Lesson Builder's own code
(_projects/lessons/lesson-builder/tests/lesson-notebook.test.mjs checks it is current), so this
proves a notebook made in the form becomes a working lesson page.
"""
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import yaml

import scripts.convert_notebooks as converter

FIXTURE = Path(__file__).resolve().parent / "fixtures/lesson-builder/anatomy-of-a-class.ipynb"


def convert_fixture():
    with tempfile.TemporaryDirectory() as folder:
        output = Path(folder) / "lesson.md"
        with mock.patch.object(converter, "get_relative_output_path", return_value=str(output)):
            converter.convert_notebook_to_markdown_with_front_matter(str(FIXTURE))
        return output.read_text(encoding="utf-8")


class LessonBuilderNotebookTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.markdown = convert_fixture()
        cls.front_matter = yaml.safe_load(cls.markdown.split("---", 2)[1])

    def test_front_matter_survives_the_converter_rewriting_it_without_quotes(self):
        self.assertEqual("Anatomy of a Class, Predict First", self.front_matter["title"])
        self.assertEqual("/csa/anatomy-of-a-class-predict-first/", self.front_matter["permalink"])
        self.assertEqual(["Java", "Anatomy-of-a-Class", "CSA"], self.front_matter["categories"])
        self.assertEqual("draft", self.front_matter["lesson_status"])
        self.assertNotIn("courses", self.front_matter)
        self.assertIs(False, self.front_matter["assignment"])

    def test_every_runner_becomes_its_include(self):
        self.assertEqual(6, self.markdown.count("{% include projects/runners/code.html"))
        self.assertEqual(6, self.markdown.count('language="java"'))
        self.assertEqual(5, self.markdown.count("{% include projects/runners/reflection.html"))
        self.assertEqual(1, self.markdown.count("{% include projects/runners/mcq.html"))
        self.assertNotIn("<!-- REFLECTION_RUNNER:", self.markdown)
        self.assertNotIn("<!-- MCQ_RUNNER:", self.markdown)

    def test_runner_ids_are_unique_and_named_for_the_lesson(self):
        for runner_id in ("anatomy-of-a-class-predict-first-opening", "anatomy-of-a-class-predict-first-predict-1",
                          "anatomy-of-a-class-predict-first-mcq", "anatomy-of-a-class-predict-first-apply"):
            self.assertEqual(1, self.markdown.count(f'runner_id="{runner_id}"'), runner_id)

    def test_the_ai_grader_finds_four_weighted_hacks_in_order(self):
        headings = [line for line in self.markdown.splitlines() if line.startswith("### Hack #")]
        self.assertEqual([
            "### Hack #1 (Weight: 20%): Popcorn Hacks",
            "### Hack #2 (Weight: 20%): MCQ Check",
            "### Hack #3 (Weight: 40%): Homework Hack",
            "### Hack #4 (Weight: 20%): Reflection",
        ], headings)

    def test_each_predict_question_comes_before_the_code_it_asks_about(self):
        predict = self.markdown.index('runner_id="anatomy-of-a-class-predict-first-predict-1"')
        example = self.markdown.index("### A. Fields and a constructor")
        first_code = self.markdown.index("{% include projects/runners/code.html")
        self.assertLess(example, predict)
        self.assertLess(predict, first_code)

    def test_the_lesson_uses_no_h1(self):
        self.assertFalse([line for line in self.markdown.splitlines() if line.startswith("# ")
                          and not line.startswith("# CODE_RUNNER")])


if __name__ == "__main__":
    unittest.main()
