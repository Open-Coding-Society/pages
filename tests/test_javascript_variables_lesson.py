"""Verify the winter variables lesson survives conversion for weighted submissions."""
import re
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import scripts.convert_notebooks as converter


NOTEBOOK = (Path(__file__).resolve().parent.parent / "_projects/lessons/javascript/notebooks"
            / "2026-12-11-javascript-variables-2.ipynb")
# Mirrors Spring's WEIGHTED_HACK pattern and 600-character instruction limit.
WEIGHTED_HACK = re.compile(
    r"\bHack\s*#?\s*(\d+)\s*[(\[]?\s*(?:weight|worth)\s*[:=-]?\s*"
    r"(\d+(?:\.\d+)?)\s*%?\s*[)\]]?", re.IGNORECASE
)


class JavascriptVariablesLessonTest(unittest.TestCase):
    def test_converted_hacks_keep_weights_instructions_and_runners_together(self):
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / "lesson.md"
            with mock.patch.object(converter, "get_relative_output_path", return_value=str(output)):
                converter.convert_notebook_to_markdown_with_front_matter(str(NOTEBOOK))
            markdown = output.read_text(encoding="utf-8")

        matches = list(WEIGHTED_HACK.finditer(markdown))
        self.assertEqual(
            [("1", "20"), ("2", "20"), ("3", "10"), ("4", "30"), ("5", "20")],
            [match.groups() for match in matches],
        )
        runners = ("game", "game", "mcq", "code", "reflection")
        for index, (match, runner) in enumerate(zip(matches, runners)):
            end = matches[index + 1].start() if index + 1 < len(matches) else len(markdown)
            section = markdown[match.end():end]
            self.assertIn(f"{{% include projects/runners/{runner}.html", section)
            instructions = re.sub(r"\s+", " ", section).strip()[:600]
            if index == 1:
                self.assertIn("one other player value", instructions)
            if index == 3:
                self.assertIn("Show the starting values and updates", instructions)
                self.assertIn("leave the provided checks unchanged", instructions)
            if index == 4:
                self.assertIn("index or About page", instructions)
                self.assertIn("public link", instructions)
                self.assertIn('runner_id="variables-apply"', section)
                self.assertIn("include a public link", section)


if __name__ == "__main__":
    unittest.main()
