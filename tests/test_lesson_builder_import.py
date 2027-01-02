"""A Markdown lesson opened in the Lesson Builder converts like a notebook written by hand.

The fixture is written by the builder's own Markdown import
(_projects/lessons/lesson-builder/tests/lesson-cells.test.mjs checks it is current), so this proves
an imported lesson keeps its runners, its example code and its front matter through the converter.
"""
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import yaml

import scripts.convert_notebooks as converter

FIXTURE = Path(__file__).resolve().parent / "fixtures/lesson-builder/imported-lesson.ipynb"


def convert_fixture():
    with tempfile.TemporaryDirectory() as folder:
        output = Path(folder) / "lesson.md"
        with mock.patch.object(converter, "get_relative_output_path", return_value=str(output)):
            converter.convert_notebook_to_markdown_with_front_matter(str(FIXTURE))
        return output.read_text(encoding="utf-8")


class LessonBuilderImportTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.markdown = convert_fixture()
        cls.front_matter = yaml.safe_load(cls.markdown.split("---", 2)[1])

    def test_front_matter_comes_through(self):
        self.assertEqual("Variables, Imported From Markdown", self.front_matter["title"])
        self.assertEqual("/lesson-builder/fixtures/imported-lesson/", self.front_matter["permalink"])

    def test_marked_fences_become_runners_in_their_languages(self):
        self.assertEqual(2, self.markdown.count("{% include projects/runners/code.html"))
        self.assertEqual(1, self.markdown.count('language="javascript"'))
        self.assertEqual(1, self.markdown.count('language="python"'))
        self.assertEqual(1, self.markdown.count('<div class="ui-runner">'))
        self.assertIn('<div class="ocs__card">Score: 10</div>', self.markdown)

    def test_reflection_and_mcq_markers_become_runners(self):
        self.assertEqual(1, self.markdown.count('runner_id="imported-opening"'))
        self.assertEqual(1, self.markdown.count('runner_id="imported-reflection"'))
        self.assertEqual(1, self.markdown.count('runner_id="imported-mcq"'))

    def test_example_code_stays_example_code_in_its_section(self):
        reference = self.markdown.index("## 2. Reference")
        example = self.markdown.index("let score = 0; // an example, not a runner")
        examples = self.markdown.index("## 3. Code Examples")
        self.assertLess(reference, example)
        self.assertLess(example, examples)

    def test_hack_headings_stay_in_order_for_the_ai_grader(self):
        headings = [line for line in self.markdown.splitlines() if line.startswith("### Hack #")]
        self.assertEqual(["### Hack #1 (Weight: 50%): MCQ Check", "### Hack #2 (Weight: 50%): Reflection"], headings)


if __name__ == "__main__":
    unittest.main()
