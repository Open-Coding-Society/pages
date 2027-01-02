import html as html_lib
import os
import yaml
import sys
import subprocess
import argparse
import json
from pathlib import Path
from functools import lru_cache
from hashlib import sha256
import concurrent.futures, traceback, re
from dataclasses import dataclass, asdict
from typing import Any, Optional

###########################################
### Section for Constants and Patterns  ###
###########################################

"""
=============================================================
SIDE-BY-SIDE RUNNER LEGEND (Container Panel Composition)
=============================================================

Supported cell directives for side-by-side layout:
- CODE_RUNNER (python/javascript/java comment marker, or an HTML comment in a %%html cell)
- UI_RUNNER   (HTML comment marker)
- GAME_RUNNER (javascript comment marker)

Shared panel options (append after `|` in directive comment):
- panel: <panel_id>       Required to opt into pairing.
- slot: left|right        Which side this runner occupies. Defaults:
                                                    CODE_RUNNER -> left, UI_RUNNER -> left, GAME_RUNNER -> right.
- layout: row|column      Panel direction. Default: row.
- ratio: A-B              Column/row split. Examples: 40-60, 1fr-2fr. Default: 50-50.
- gap: <css-size>         Spacing between sides. Default: 1rem.

Pairing behavior:
- Runners with the same panel id are queued until both left and right slots exist.
- When both slots are present, a single `container-panel.html` include is emitted.
- If only one slot is ever provided, content is emitted standalone at flush time.
- Last writer wins for layout/gap/ratio if options differ within the same panel id.

Examples:
- // CODE_RUNNER: Challenge text | panel: demo, slot: left, ratio: 35-65
- <!-- CODE_RUNNER: Challenge text | autostart: true -->   (first line of the cell is %%html)
- <!-- UI_RUNNER: Notes | panel: demo, slot: left -->
- // GAME_RUNNER: Arcade mode | panel: demo, slot: right, layout: row

Real pair example (Cookie Clicker):
- <!-- UI_RUNNER: How to Play panel | panel: cookie_intro_game, slot: left, layout: row, ratio: 20-80, gap: 1rem -->
- // GAME_RUNNER: Cookie Clicker Mini Game with large cookie | autostart: true, hide_edit: true, panel: cookie_intro_game, slot: right, layout: row, ratio: 20-80, gap: 1rem, width: 100%, height: 520px

Runner options:
- editor_height: <css-size> Editor height (or the UI_RUNNER source disclosure height).
- output_height: <css-size> Output viewport height for every runner.
- height: <css-size>        Legacy editor height for CODE/UI/PSEUDOCODE runners;
                           legacy canvas height for GAME_RUNNER.
- Explicit editor_height/output_height take precedence over the corresponding legacy height.

UI-runner specific options:
- show_code: true|false  Show the HTML/CSS/JS source in a disclosure above the rendered UI.
- show_source: true|false Alias for show_code.

HTML code-runner specific options (%%html cells with a CODE_RUNNER comment):
- Students edit plain HTML (no JavaScript strings), and Run renders it into the page.
- height: <css-size>        Editor height. Default: 300px.
- output_height: <css-size> Rendered output height. Default: the UI runner's 400px minimum.
- Prefix an HTML line with <!-- NOTEBOOK_ONLY --> to omit it from the page runner's
  editable code while keeping it in Jupyter and the notebook source disclosure.

Game-runner specific options:
- autostart: true|false  Auto-runs the game when the runner initializes. Default: false.
- hide_edit, width, editor_height
- height: <css-size>        Game canvas height. Default: 580px.
- output_height: <css-size> Game canvas height, overriding legacy height.

Notes on CodeFence and MermaidGraph:
- Plain markdown code fences and Mermaid markdown are not panel-aware by default.
- To place those side-by-side, wrap desired content in a panel-aware runner cell
    (for example, UI_RUNNER HTML shell plus panel options), then pair by panel id.
"""

notebook_directory = "_notebooks"
destination_directory = "_posts"
mermaid_output_directory = "assets/mermaid"
repository_root = Path(__file__).resolve().parent.parent
cache_directory = ".notebook-conversion-cache"
project_index_date = "2026-04-15"
project_navigation_date = "2026-09-12"

# Comment patterns for different languages
CODE_RUNNER_PATTERNS = {
    'javascript': r'^//\s*CODE_RUNNER:\s*(.+)$',
    'python': r'^#\s*CODE_RUNNER:\s*(.+)$',
    'java': r'^//\s*CODE_RUNNER:\s*(.+)$',
    'html': r'^<!--\s*CODE_RUNNER:\s*(.+)\s*-->$',
}

# UI_RUNNER pattern for HTML cells
UI_RUNNER_PATTERN = r'^<!--\s*UI_RUNNER:\s*(.+)\s*-->$'

# GAME_RUNNER pattern for GameEngine cells (JavaScript only)
GAME_RUNNER_PATTERN = r'^//\s*GAME_RUNNER:\s*(.+)$'

# PSEUDOCODE_RUNNER pattern for Pseudocode examples (raw or code cells)
PSEUDOCODE_RUNNER_PATTERN = r'^//\s*PSEUDOCODE_RUNNER:\s*(.+)$'

# REFLECTION_RUNNER pattern: first line of a markdown cell, replaced by a written-answer box
# (_projects/systems/runners/includes/reflection.html) whose answer is submitted with the code runners' Gist.
#   <!-- REFLECTION_RUNNER: Why did you use a loop here? | id: loops-why -->
REFLECTION_RUNNER_PATTERN = r'^<!--\s*REFLECTION_RUNNER:\s*(.+?)\s*-->$'

# MCQ_RUNNER pattern: first line of a markdown cell, followed by the questions as a JSON array in a
# ```json fence. Replaced by _projects/systems/runners/includes/mcq.html, whose answers go in the same Gist.
#   <!-- MCQ_RUNNER: MCQ 1.09 | id: method-signatures-mcq -->
MCQ_RUNNER_PATTERN = r'^<!--\s*MCQ_RUNNER:\s*(.+?)\s*-->$'
MCQ_QUESTIONS_PATTERN = r'^```json\s*\n(.*?)\n```\s*(.*)$'
MCQ_MAX_CHOICES = 4


#########################################
### Section for Core Helper Functions ###
#########################################

def ensure_directory_exists(path):
    """Ensure the destination directory exists before writing output files."""
    os.makedirs(os.path.dirname(path), exist_ok=True)


def generate_runner_id(permalink, index):
    """Generate runner_id from permalink"""
    # Convert /javascript/json/lesson to javascript-json-lesson-0
    clean_permalink = permalink.strip('/').replace('/', '-')
    return f"{clean_permalink}-{index}"


def detect_cell_language(cell):
    """Detect the programming language of a code cell"""
    source = cell.get('source', '')
    lines = source.split('\n')

    # JavaScript: first line is %%js magic command
    if lines and lines[0].strip().startswith('%%js'):
        return 'javascript'

    # HTML: first line is %%html magic command
    if lines and lines[0].strip().startswith('%%html'):
        return 'html'

    # Java: last non-whitespace line matches ClassName.main(null);
    # Find last non-empty line
    last_line = ''
    for line in reversed(lines):
        if line.strip():
            last_line = line.strip()
            break
    if re.match(r'^\w+\.main\s*\(\s*null\s*\)\s*;?\s*$', last_line):
        return 'java'

    # Default to python
    return 'python'


def get_custom_cell_id(cell) -> str:
    """Get the precomputed custom cell ID from metadata."""
    return cell.get('metadata', {}).get('custom_cell', {}).get('id', '')


#################################
### Section for Object Models ###
#################################

@dataclass
class CodeRunner:
    challenge: str
    language: str
    runner_id: str
    code: str
    options: dict[str, Any]
    custom_cell_id: str

    @staticmethod
    def extract_challenge_and_options(cell_source: str, language: str) -> Optional[tuple[str, dict[str, Any]]]:
        """Parse CODE_RUNNER challenge text and optional key/value options."""
        if language not in CODE_RUNNER_PATTERNS:
            return None

        pattern = CODE_RUNNER_PATTERNS[language]
        for line in cell_source.split('\n'):
            match = re.match(pattern, line.strip(), re.IGNORECASE)
            if not match:
                continue

            content = match.group(1).strip()
            if '|' not in content:
                return (content, {})

            challenge, options_str = content.split('|', 1)
            options: dict[str, Any] = {}
            for option in options_str.strip().split(','):
                if ':' not in option:
                    continue
                key, value = option.split(':', 1)
                key = key.strip()
                value = value.strip().lower()
                if value == 'true':
                    options[key] = True
                elif value == 'false':
                    options[key] = False
                else:
                    options[key] = value

            return (challenge.strip(), options)

        return None

    @staticmethod
    def extract_challenge(cell_source: str, language: str) -> Optional[str]:
        """Extract the CODE_RUNNER challenge text from a language-specific comment line."""
        parsed = CodeRunner.extract_challenge_and_options(cell_source, language)
        if parsed:
            return parsed[0]
        return None

    @staticmethod
    def clean_code(cell_source: str, language: str) -> str:
        """Strip magic commands and runner markers while preserving user code content."""
        lines = cell_source.split('\n')
        cleaned_lines = []

        pattern = CODE_RUNNER_PATTERNS.get(language)
        last_content_index = -1
        if language == 'java':
            for i in range(len(lines) - 1, -1, -1):
                if lines[i].strip():
                    last_content_index = i
                    break

        for i, line in enumerate(lines):
            if language == 'javascript' and i == 0 and line.strip().startswith('%%js'):
                continue
            if line.strip().startswith('%%'):
                continue
            if pattern and re.match(pattern, line.strip(), re.IGNORECASE):
                continue
            if language == 'html' and line.lstrip().startswith('<!-- NOTEBOOK_ONLY -->'):
                continue
            if language == 'java' and i == last_content_index:
                if re.match(r'^\w+\.main\s*\(\s*null\s*\)\s*;?\s*$', line.strip()):
                    continue
            cleaned_lines.append(line)

        result = '\n'.join(cleaned_lines).rstrip()
        while result.startswith('\n'):
            result = result[1:]
        return result

    @classmethod
    def from_cell(cls, cell, permalink: str, runner_index: int) -> Optional["CodeRunner"]:
        """Build a CodeRunner instance when the cell includes a CODE_RUNNER marker."""
        language = detect_cell_language(cell)
        parsed = cls.extract_challenge_and_options(cell.source, language)
        if not parsed:
            return None

        challenge, options = parsed

        return cls(
            challenge=challenge,
            language=language,
            runner_id=generate_runner_id(permalink, runner_index),
            code=cls.clean_code(cell.source, language),
            options=options,
            custom_cell_id=get_custom_cell_id(cell),
        )

    def to_metadata(self) -> dict[str, Any]:
        """Serialize runner data for notebook cell metadata storage."""
        return asdict(self)

    @classmethod
    def from_metadata(cls, metadata: dict[str, Any]) -> "CodeRunner":
        """Rehydrate a CodeRunner from previously stored metadata."""
        return cls(
            challenge=metadata['challenge'],
            language=metadata['language'],
            runner_id=metadata['runner_id'],
            code=metadata['code'],
            options=metadata.get('options', {}),
            custom_cell_id=metadata.get('custom_cell_id', ''),
        )

    def liquid_lines(self, code_fence_lines: list[str], code_runner_count: int) -> list[str]:
        """Render Jekyll Liquid captures/includes for embedding the code runner widget."""
        include = 'projects/runners/code.html'
        if self.language == 'html':
            include = 'projects/runners/html.html'
            # The notebook's kernel language labels every fence; this cell is HTML.
            code_fence_lines = ['```html', *code_fence_lines[1:]]

        lines = [
            '',
            '{% capture challenge' + str(code_runner_count) + ' %}',
            self.challenge,
            '{% endcapture %}',
            '',
            '{% capture code' + str(code_runner_count) + ' %}',
            self.code,
            '{% endcapture %}',
            '',
            '{% capture source' + str(code_runner_count) + ' %}',
            *code_fence_lines,
            '{% endcapture %}',
            '',
            '{% include ' + include,
            '   runner_id="' + self.runner_id + '"',
            '   language="' + self.language + '"',
            '   challenge=challenge' + str(code_runner_count),
            '   code=code' + str(code_runner_count),
            '   source=source' + str(code_runner_count),
        ]

        if self.options.get('autostart') or self.options.get('auto_start'):
            lines.append('   autostart="true"')

        lines.extend(runner_height_options(self.options))

        lines.extend(['%}', ''])
        return lines


@dataclass
class UiRunner:
    description: str
    runner_id: str
    html: str
    script: str
    options: dict[str, Any]
    custom_cell_id: str

    @staticmethod
    def extract_description_and_options(cell_source: str) -> Optional[tuple[str, dict[str, Any]]]:
        """Parse UI_RUNNER description text and optional key/value options."""
        for line in cell_source.split('\n'):
            match = re.match(UI_RUNNER_PATTERN, line.strip(), re.IGNORECASE)
            if not match:
                continue

            content = match.group(1).strip()
            if '|' not in content:
                return (content, {})

            description, options_str = content.split('|', 1)
            options: dict[str, Any] = {}
            for option in options_str.strip().split(','):
                if ':' not in option:
                    continue
                key, value = option.split(':', 1)
                key = key.strip()
                value = value.strip().lower()
                if value == 'true':
                    options[key] = True
                elif value == 'false':
                    options[key] = False
                else:
                    options[key] = value

            return (description.strip(), options)

        return None

    @staticmethod
    def extract_description(cell_source: str) -> Optional[str]:
        """Extract only the UI_RUNNER description directive from the cell source."""
        parsed = UiRunner.extract_description_and_options(cell_source)
        if parsed:
            return parsed[0]
        return None

    @staticmethod
    def clean_html_and_script(
        cell_source: str,
        runner_index: int,
        namespace_ids: bool = False,
    ) -> tuple[str, str]:
        """Split HTML/script content and optionally namespace element IDs."""
        lines = cell_source.split('\n')
        in_script = False
        html_lines = []
        script_lines = []

        for line in lines:
            if line.strip().startswith('%%html'):
                continue
            if re.match(UI_RUNNER_PATTERN, line.strip(), re.IGNORECASE):
                continue
            if '<script>' in line:
                in_script = True
                continue
            if '</script>' in line:
                in_script = False
                continue

            if in_script:
                script_lines.append(line)
            else:
                html_lines.append(line)

        html_str = '\n'.join(html_lines)
        script_str = '\n'.join(script_lines)

        if namespace_ids:
            unique_suffix = f"-ui{runner_index}"
            ids_found = re.findall(r'id="([^"]+)"', html_str)
            for old_id in ids_found:
                new_id = old_id + unique_suffix
                html_str = html_str.replace(f'id="{old_id}"', f'id="{new_id}"')
                script_str = script_str.replace(f"getElementById('{old_id}')", f"getElementById('{new_id}')")
                script_str = script_str.replace(f'getElementById("{old_id}")', f'getElementById("{new_id}")')

        return html_str, script_str

    @classmethod
    def from_cell(cls, cell, permalink: str, runner_index: int) -> Optional["UiRunner"]:
        """Build a UiRunner instance when the cell includes a UI_RUNNER directive."""
        parsed = cls.extract_description_and_options(cell.source)
        if not parsed:
            return None

        description, options = parsed

        namespace_ids = bool(options.get('namespace_ids', False))
        html_content, script_content = cls.clean_html_and_script(
            cell.source,
            runner_index,
            namespace_ids=namespace_ids,
        )
        return cls(
            description=description,
            runner_id=generate_runner_id(permalink, runner_index),
            html=html_content,
            script=script_content,
            options=options,
            custom_cell_id=get_custom_cell_id(cell),
        )

    def to_metadata(self) -> dict[str, Any]:
        """Serialize UI runner data for notebook cell metadata storage."""
        return asdict(self)

    @classmethod
    def from_metadata(cls, metadata: dict[str, Any]) -> "UiRunner":
        """Rehydrate a UiRunner from previously stored metadata."""
        return cls(
            description=metadata['description'],
            runner_id=metadata['runner_id'],
            html=metadata['html'],
            script=metadata['script'],
            options=metadata.get('options', {}),
            custom_cell_id=metadata.get('custom_cell_id', ''),
        )

    def rendered_markup_lines(self) -> list[str]:
        """Build the final HTML/script wrapper markup inserted into rendered markdown."""
        lines = []

        if self.options.get('show_code') or self.options.get('show_source'):
            source = self.html
            if self.script.strip():
                source += f'\n<script>\n{self.script}\n</script>'
            editor_height = self.options.get('editor_height') or self.options.get('height')
            source_style = (
                ' style="--runner-editor-height: '
                + html_lib.escape(str(editor_height), quote=True) + ';"'
                if editor_height else ''
            )
            lines.extend([
                '<details class="ui-runner-source'
                + (' ui-runner-source--sized' if editor_height else '')
                + '"' + source_style + '>',
                '<summary>View example code</summary>',
                '<pre><code class="language-html">' + html_lib.escape(source.strip()) + '</code></pre>',
                '</details>',
                '',
            ])

        output_height = self.options.get('output_height')
        output_style = (
            ' style="--runner-output-height: '
            + html_lib.escape(str(output_height), quote=True) + ';"'
            if output_height else ''
        )
        lines.extend([
            '<div class="ui-runner'
            + (' ui-runner--sized' if output_height else '')
            + '"' + output_style + '>',
            self.html,
            '<script>',
            '(function() {',
            self.script,
            '})();',
            '</script>',
            '</div>',
            '',
        ])
        return lines

    @staticmethod
    def collect_cells_and_source_ids(notebook):
        """Collect UI runner cells and source IDs used for output detection."""
        ui_runner_cells = [c for c in notebook.cells if 'ui_runner' in c.get('metadata', {})]
        ui_runner_ids = []
        for ui_cell in ui_runner_cells:
            source = ui_cell.get('source', '')
            ids = re.findall(r'id="([^"]+)"', source)
            ui_runner_ids.append(ids)
        return ui_runner_cells, ui_runner_ids


@dataclass
class GameRunner:
    challenge: str
    runner_id: str
    code: str
    options: dict[str, Any]
    custom_cell_id: str

    @staticmethod
    def extract_challenge_and_options(cell_source: str) -> Optional[tuple[str, dict[str, Any]]]:
        """Parse GAME_RUNNER challenge text and optional key/value options."""
        for line in cell_source.split('\n'):
            match = re.match(GAME_RUNNER_PATTERN, line.strip(), re.IGNORECASE)
            if not match:
                continue

            content = match.group(1).strip()
            if '|' not in content:
                return (content, {})

            challenge, options_str = content.split('|', 1)
            options: dict[str, Any] = {}
            for option in options_str.strip().split(','):
                if ':' not in option:
                    continue
                key, value = option.split(':', 1)
                key = key.strip()
                value = value.strip().lower()
                if value == 'true':
                    options[key] = True
                elif value == 'false':
                    options[key] = False
                else:
                    options[key] = value

            return (challenge.strip(), options)

        return None

    @staticmethod
    def clean_code(cell_source: str) -> str:
        """Remove game runner directives and notebook magics from JavaScript content."""
        cleaned_lines = []
        for i, line in enumerate(cell_source.split('\n')):
            if i == 0 and line.strip().startswith('%%js'):
                continue
            if line.strip().startswith('%%'):
                continue
            if re.match(GAME_RUNNER_PATTERN, line.strip(), re.IGNORECASE):
                continue
            cleaned_lines.append(line)

        result = '\n'.join(cleaned_lines).rstrip()
        while result.startswith('\n'):
            result = result[1:]
        return result

    @classmethod
    def from_cell(cls, cell, permalink: str, runner_index: int) -> Optional["GameRunner"]:
        """Build a GameRunner instance when the cell is a %%js GAME_RUNNER cell."""
        source = cell.get('source', '')
        if not source.strip().startswith('%%js'):
            return None

        result = cls.extract_challenge_and_options(source)
        if not result:
            return None

        challenge, options = result
        return cls(
            challenge=challenge,
            runner_id=generate_runner_id(permalink, runner_index),
            code=cls.clean_code(source),
            options=options,
            custom_cell_id=get_custom_cell_id(cell),
        )

    def to_metadata(self) -> dict[str, Any]:
        """Serialize game runner data for notebook cell metadata storage."""
        return asdict(self)

    @classmethod
    def from_metadata(cls, metadata: dict[str, Any]) -> "GameRunner":
        """Rehydrate a GameRunner from previously stored metadata."""
        return cls(
            challenge=metadata['challenge'],
            runner_id=metadata['runner_id'],
            code=metadata['code'],
            options=metadata.get('options', {}),
            custom_cell_id=metadata.get('custom_cell_id', ''),
        )

    def liquid_lines(self, code_runner_count: int) -> list[str]:
        """Render Jekyll Liquid captures/includes for embedding the game runner widget."""
        lines = [
            '',
            '{% capture challenge' + str(code_runner_count) + ' %}',
            self.challenge,
            '{% endcapture %}',
            '',
            '{% capture code' + str(code_runner_count) + ' %}',
            self.code,
            '{% endcapture %}',
            '',
            '{% include projects/runners/game.html',
            '   runner_id="' + self.runner_id + '"',
            '   challenge=challenge' + str(code_runner_count),
            '   code=code' + str(code_runner_count),
        ]

        if self.options.get('hide_edit'):
            lines.append('   hide_edit="true"')
        if self.options.get('autostart') or self.options.get('auto_start'):
            lines.append('   autostart="true"')
        if self.options.get('width'):
            lines.append(f'   width="{self.options["width"]}"')
        lines.extend(runner_height_options(self.options))

        lines.extend(['%}', ''])
        return lines


@dataclass
class PseudocodeRunner:
    challenge: str
    runner_id: str
    code: str
    options: dict[str, Any]
    custom_cell_id: str

    @staticmethod
    def extract_challenge_and_options(cell_source: str) -> Optional[tuple[str, dict[str, Any]]]:
        """Parse PSEUDOCODE_RUNNER challenge text and optional key/value options."""
        for line in cell_source.split('\n'):
            match = re.match(PSEUDOCODE_RUNNER_PATTERN, line.strip(), re.IGNORECASE)
            if not match:
                continue

            content = match.group(1).strip()
            if '|' not in content:
                return (content, {})

            challenge, options_str = content.split('|', 1)
            options: dict[str, Any] = {}
            for option in options_str.strip().split(','):
                if ':' not in option:
                    continue
                key, value = option.split(':', 1)
                key = key.strip()
                value = value.strip().lower()
                if value == 'true':
                    options[key] = True
                elif value == 'false':
                    options[key] = False
                else:
                    options[key] = value

            return (challenge.strip(), options)

        return None

    @staticmethod
    def clean_code(cell_source: str) -> str:
        """Remove pseudocode runner directives and code fences from content."""
        lines = cell_source.split('\n')
        cleaned_lines = []
        in_code_fence = False
        fence_started = False
        
        for line in lines:
            # Skip PSEUDOCODE_RUNNER directive
            if re.match(PSEUDOCODE_RUNNER_PATTERN, line.strip(), re.IGNORECASE):
                continue
            
            # Detect code fence start/end
            if line.strip().startswith('```'):
                if not fence_started:
                    fence_started = True
                    in_code_fence = True
                    continue  # Skip opening fence
                else:
                    in_code_fence = False
                    continue  # Skip closing fence
            
            # Only include lines inside code fence (or all if no fence)
            if fence_started:
                if in_code_fence:
                    cleaned_lines.append(line)
            else:
                cleaned_lines.append(line)

        result = '\n'.join(cleaned_lines).rstrip()
        while result.startswith('\n'):
            result = result[1:]
        return result

    @classmethod
    def from_cell(cls, cell, permalink: str, runner_index: int) -> Optional["PseudocodeRunner"]:
        """Build a PseudocodeRunner instance when the cell includes a PSEUDOCODE_RUNNER marker."""
        source = cell.get('source', '')
        
        result = cls.extract_challenge_and_options(source)
        if not result:
            return None

        challenge, options = result
        return cls(
            challenge=challenge,
            runner_id=generate_runner_id(permalink, runner_index),
            code=cls.clean_code(source),
            options=options,
            custom_cell_id=get_custom_cell_id(cell),
        )

    def to_metadata(self) -> dict[str, Any]:
        """Serialize pseudocode runner data for notebook cell metadata storage."""
        return asdict(self)

    @classmethod
    def from_metadata(cls, metadata: dict[str, Any]) -> "PseudocodeRunner":
        """Rehydrate a PseudocodeRunner from previously stored metadata."""
        return cls(
            challenge=metadata['challenge'],
            runner_id=metadata['runner_id'],
            code=metadata['code'],
            options=metadata.get('options', {}),
            custom_cell_id=metadata.get('custom_cell_id', ''),
        )

    def liquid_lines(self, code_runner_count: int) -> list[str]:
        """Render Jekyll Liquid captures/includes for embedding the pseudocode runner widget."""
        lines = [
            '',
            '{% capture challenge' + str(code_runner_count) + ' %}',
            self.challenge,
            '{% endcapture %}',
            '',
            '{% capture code' + str(code_runner_count) + ' %}',
            self.code,
            '{% endcapture %}',
            '',
            '{% include projects/runners/code.html',
            '   runner_id="' + self.runner_id + '"',
            '   language="pseudocode"',
            '   challenge=challenge' + str(code_runner_count),
            '   code=code' + str(code_runner_count),
        ]

        lines.extend(runner_height_options(self.options))

        lines.extend(['%}', ''])
        return lines


def runner_height_options(options: dict[str, Any]) -> list[str]:
    """Forward explicit and legacy dimensions without changing runner-specific defaults."""
    return [
        f'   {option}="{options[option]}"'
        for option in ('height', 'editor_height', 'output_height')
        if options.get(option)
    ]


@dataclass
class CodeFence:
    opening_fence: str
    body_lines: list[str]
    closing_fence: str

    @classmethod
    def from_markdown_lines(cls, lines) -> Optional["CodeFence"]:
        """Build a CodeFence from markdown lines that contain a fenced block."""
        if len(lines) < 2:
            return None
        if not lines[0].startswith('```') or not lines[-1].startswith('```'):
            return None
        return cls(opening_fence=lines[0], body_lines=lines[1:-1], closing_fence=lines[-1])

    def to_markdown_lines(self) -> list[str]:
        """Convert the code fence representation back into markdown lines."""
        return [self.opening_fence, *self.body_lines, self.closing_fence]


@dataclass
class MermaidGraph:
    output_directory: str
    scale: str = "10"

    def convert_to_image(self, mermaid_code: str) -> Optional[str]:
        """Render Mermaid source to a hashed PNG path, generating only when missing."""
        ensure_directory_exists(self.output_directory)
        mermaid_hash = sha256(mermaid_code.encode()).hexdigest()
        image_path = os.path.join(self.output_directory, f"{mermaid_hash}.png")

        if not os.path.exists(image_path):
            try:
                subprocess.run(
                    ["mmdc", "-i", "-", "-o", image_path, "-s", self.scale],
                    input=mermaid_code,
                    text=True,
                    check=True,
                )
            except subprocess.CalledProcessError as e:
                print(f"Error converting mermaid diagram: {e}")
                return None
        return image_path

    @staticmethod
    def extract_code(cell_source: str) -> str:
        """Remove Mermaid fence markers and return the raw diagram source."""
        return cell_source.replace("~~~mermaid", "").replace("~~~", "").strip()

    def process_cells(self, notebook) -> None:
        """Replace Mermaid markdown cells with image markdown references."""
        for cell in notebook.cells:
            if cell.cell_type == "markdown" and cell.source.startswith("~~~mermaid"):
                mermaid_code = self.extract_code(cell.source)
                image_path = self.convert_to_image(mermaid_code)
                if image_path:
                    cell.source = f"![Mermaid Diagram](../../../../{image_path})"
 
########################################
### Section for Helper Functions     ###
########################################

def error_cleanup(notebook_file):
    """Delete generated markdown output for a notebook when conversion fails."""
    destination_path = Path(get_relative_output_path(notebook_file))
    destination_path.unlink(missing_ok=True)
    cache_path(destination_path).unlink(missing_ok=True)


def extract_front_matter(notebook_file, cell):
    """Parse YAML front matter from the notebook's first cell."""
    front_matter = {}
    source = cell.get("source", "")

    if source.startswith("---"):
        try:
            front_matter = yaml.safe_load(source.split("---", 2)[1])
        except yaml.YAMLError as e:
            raise ValueError(f"Invalid YAML front matter in {notebook_file}: {e}") from e
        if not isinstance(front_matter, dict):
            raise ValueError(f"Front matter in {notebook_file} must be a mapping")
    return front_matter


def get_relative_output_path(notebook_file):
    """Map legacy and project sources to their existing published filenames."""
    source = Path(notebook_file).resolve()
    legacy_root = (repository_root / notebook_directory).resolve()
    projects_root = (repository_root / "_projects").resolve()
    posts_root = (repository_root / destination_directory).resolve()
    if source.suffix != ".ipynb":
        raise ValueError(f"Expected an .ipynb source: {notebook_file}")

    if source.is_relative_to(legacy_root):
        relative = source.relative_to(legacy_root)
    elif source.is_relative_to(projects_root):
        parts = source.relative_to(projects_root).parts
        # Templates support flat projects as well as category/project directories.
        if len(parts) == 2 and parts[1] == "index.ipynb":
            relative = Path("projects", parts[0], f"{project_index_date}-{parts[0]}.ipynb")
        elif len(parts) == 3 and parts[2] == "index.ipynb" and parts[1] not in ("notebooks", "navigation"):
            relative = Path("projects", parts[1], f"{project_index_date}-{parts[1]}.ipynb")
        elif len(parts) in (3, 4) and parts[-2] in ("notebooks", "navigation"):
            filename = parts[-1]
            if parts[-2] == "navigation":
                filename = f"{project_navigation_date}-{filename}"
            relative = Path("projects", parts[-3], filename)
        else:
            raise ValueError(f"Unsupported project notebook location: {notebook_file}")
    else:
        raise ValueError(f"Notebook must be inside _notebooks or a registered project: {notebook_file}")

    output = (posts_root / relative.with_name(f"{relative.stem}_IPYNB_2_.md")).resolve()
    if not output.is_relative_to(posts_root):
        raise ValueError(f"Notebook output escapes _posts: {notebook_file}")
    return str(output)


def cache_path(output):
    key = sha256(str(output).encode("utf-8")).hexdigest()
    return repository_root / cache_directory / f"{key}.json"


def conversion_fingerprint(source):
    return {
        "source": str(Path(source).resolve()),
        "source_hash": sha256(Path(source).read_bytes()).hexdigest(),
        "converter_hash": sha256(Path(__file__).read_bytes()).hexdigest(),
    }


def output_signature(output):
    stat = output.stat()
    return {"size": stat.st_size, "mtime_ns": stat.st_mtime_ns}


def needs_conversion(source, force=False):
    output = Path(get_relative_output_path(source))
    stamp = cache_path(output)
    if force or not output.is_file() or not stamp.is_file():
        return True
    try:
        cached = json.loads(stamp.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        print(f"Invalid conversion cache {stamp}; rebuilding {source}: {e}", file=sys.stderr)
        return True
    return cached != {**conversion_fingerprint(source), "output": output_signature(output)}


@lru_cache(maxsize=1)
def markdown_exporter():
    from nbconvert import MarkdownExporter
    return MarkdownExporter()


def fix_js_code_blocks(markdown):
    # This regex finds ```python blocks starting with %%js and replaces with ```javascript
    # but keeps the %%js line for developers to see
    pattern = re.compile(r"```python\n%%js\n", re.MULTILINE)
    markdown = pattern.sub("```javascript\n%%js\n", markdown)
    # Optionally, handle blocks with no newline after %%js
    pattern2 = re.compile(r"```python\r?\n%%js\r?\n", re.MULTILINE)
    markdown = pattern2.sub("```javascript\n%%js\n", markdown)
    return markdown


def classify_custom_cell_type(cell) -> Optional[str]:
    """Classify a notebook cell as code/ui/game/pseudocode custom type, or None."""
    if cell.cell_type == 'code':
        source = cell.get('source', '')
        if source.strip().startswith('%%js') and GameRunner.extract_challenge_and_options(source):
            return 'game_runner'

        language = detect_cell_language(cell)
        if CodeRunner.extract_challenge(source, language):
            return 'code_runner'

        if source.strip().startswith('%%html') and UiRunner.extract_description(source):
            return 'ui_runner'

    if cell.cell_type == 'raw':
        source = cell.get('source', '')
        if UiRunner.extract_description(source):
            return 'ui_runner'
    
    if cell.cell_type == 'markdown':
        source = cell.get('source', '')
        if PseudocodeRunner.extract_challenge_and_options(source):
            return 'pseudocode_runner'

    return None


def generate_custom_cell_id(permalink: str, cell_index: int, custom_type: str) -> str:
    """Generate a stable cross-runner custom cell identifier."""
    clean_permalink = permalink.strip('/').replace('/', '-') if permalink else 'unknown-lesson'
    return f"{clean_permalink}-cell{cell_index}-{custom_type}"


def assign_custom_cell_ids(notebook, permalink):
    """Annotate each custom cell with a stable ID and type metadata."""
    for cell_index, cell in enumerate(notebook.cells):
        custom_type = classify_custom_cell_type(cell)
        if not custom_type:
            continue

        cell.setdefault('metadata', {})
        cell['metadata']['custom_cell'] = {
            'id': generate_custom_cell_id(permalink, cell_index, custom_type),
            'type': custom_type,
            'cell_index': cell_index,
        }
    return notebook


def _build_lesson_key(front_matter):
    """Build a stable lesson key from permalink metadata."""
    permalink = front_matter.get('permalink', '')
    return permalink.strip('/').replace('/', '-') if permalink else 'unknown-lesson'


#################################
### Section for Orchestrators ###
#################################

def process_code_runner_cells(notebook, permalink):
    """Process notebook cells and add code-runner metadata"""
    runner_index = 0
    processed_cells = []
    
    for cell in notebook.cells:
        if cell.cell_type == 'code':
            runner = CodeRunner.from_cell(cell, permalink, runner_index)

            if runner:
                # Store metadata for later use
                cell['metadata']['code_runner'] = runner.to_metadata()
                runner_index += 1
                
                # Clear outputs for cells with code-runner (outputs are redundant)
                cell['outputs'] = []
                cell['execution_count'] = None
        
        processed_cells.append(cell)
    
    notebook.cells = processed_cells
    return notebook


def process_ui_runner_cells(notebook, permalink):
    """Process notebook cells and add ui-runner metadata"""
    runner_index = 0
    processed_cells = []
    
    for cell in notebook.cells:
        if 'code_runner' in cell.get('metadata', {}):
            # A %%html cell with a CODE_RUNNER comment is already an editable HTML runner.
            processed_cells.append(cell)
            continue
        if cell.cell_type == 'raw' or (cell.cell_type == 'code' and cell.source.strip().startswith('%%html')):
            runner = UiRunner.from_cell(cell, permalink, runner_index)

            if runner:
                # Store metadata for later use
                cell['metadata']['ui_runner'] = runner.to_metadata()
                runner_index += 1
        
        processed_cells.append(cell)
    
    notebook.cells = processed_cells
    return notebook


def process_game_runner_cells(notebook, permalink):
    """Process notebook cells and add game-runner metadata"""
    runner_index = 0
    processed_cells = []
    
    for cell in notebook.cells:
        if cell.cell_type == 'code':
            runner = GameRunner.from_cell(cell, permalink, runner_index)

            if runner:
                # Store metadata for later use
                cell['metadata']['game_runner'] = runner.to_metadata()
                runner_index += 1

                # Clear outputs for cells with game-runner (outputs are redundant)
                cell['outputs'] = []
                cell['execution_count'] = None
        
        processed_cells.append(cell)
    
    notebook.cells = processed_cells
    return notebook


def process_pseudocode_runner_cells(notebook, permalink):
    """Process notebook cells and add pseudocode-runner metadata"""
    runner_index = 0
    processed_cells = []
    
    for cell in notebook.cells:
        if cell.cell_type == 'markdown':
            runner = PseudocodeRunner.from_cell(cell, permalink, runner_index)

            if runner:
                # Store metadata for later use
                cell['metadata']['pseudocode_runner'] = runner.to_metadata()
                runner_index += 1
                
                # Replace markdown cell content with a placeholder marker for injection later
                cell['source'] = f'<!-- PSEUDOCODE_RUNNER_PLACEHOLDER_{runner_index-1} -->'
        
        processed_cells.append(cell)
    
    notebook.cells = processed_cells
    return notebook


def fenced_block_owners(notebook):
    """The code cell behind each fenced block of the exported Markdown, in page order.

    A fence written inside a markdown cell has no code cell (None). Without those entries it
    would take the next code cell's runner, and every later runner would land one block early.
    """
    owners = []
    for cell in notebook.cells:
        if cell.cell_type == 'code':
            owners.append(cell)
        elif cell.cell_type == 'markdown':
            fence_lines = sum(1 for line in cell.source.split('\n') if line.startswith('```'))
            owners.extend([None] * (fence_lines // 2))
    return owners


def inject_code_runners(markdown, notebook, front_matter=None):
    """Inject code-runner includes after code blocks with metadata
    
    If front_matter contains 'challenge_submit: true', also injects:
    - challenge-submit-button.html after each code-runner
    - lesson-submit-button.html at the end of the document
    """
    if front_matter is None:
        front_matter = {}
    
    challenge_submit_enabled = front_matter.get('challenge_submit', False)
    lesson_key = _build_lesson_key(front_matter)

    ui_runner_cells, ui_runner_ids = UiRunner.collect_cells_and_source_ids(notebook)
    fence_owners = fenced_block_owners(notebook)
    raw_cells = [cell for cell in notebook.cells if cell.cell_type == 'raw']
    
    # Create a mapping of cell order for proper injection
    cell_order_map = {}
    code_index = 0
    raw_index = 0
    for i, cell in enumerate(notebook.cells):
        if cell.cell_type == 'code':
            cell_order_map[i] = ('code', code_index)
            code_index += 1
        elif cell.cell_type == 'raw':
            cell_order_map[i] = ('raw', raw_index)
            raw_index += 1
    
    lines = markdown.split('\n')
    result = []
    panel_runners: dict[str, dict[str, Any]] = {}
    panel_order: list[str] = []
    in_code_block = False
    code_block_content = []
    code_cell_count = 0
    code_runner_count = 0
    ui_runner_count = 0
    emitted_ui_cells: set[str] = set()
    in_ui_runner_output = False
    ui_runner_depth = 0
    raw_cell_injected: set[int] = set()
    
    i = 0

    def parse_ratio_parts(ratio: str) -> tuple[str, str]:
        ratio_str = (ratio or '').strip()
        parts = ratio_str.split('-')
        if len(parts) != 2:
            return ('1fr', '1fr')

        left_raw = parts[0].strip()
        right_raw = parts[1].strip()

        if left_raw.isdigit() and right_raw.isdigit():
            return (f'{left_raw}%', f'{right_raw}%')

        left = left_raw if left_raw else '1fr'
        right = right_raw if right_raw else '1fr'
        return (left, right)

    def panel_config(options: dict[str, Any], default_slot: str) -> Optional[dict[str, str]]:
        panel_id = str(options.get('panel') or options.get('container_panel') or '').strip()
        if not panel_id:
            return None

        slot = str(options.get('slot', default_slot)).strip().lower()
        if slot not in ('left', 'right'):
            slot = default_slot

        layout = str(options.get('layout', 'row')).strip().lower()
        if layout not in ('row', 'column'):
            layout = 'row'

        ratio = str(options.get('ratio', '50-50')).strip()
        gap = str(options.get('gap', '1rem')).strip()
        left_width, right_width = parse_ratio_parts(ratio)

        return {
            'panel_id': panel_id,
            'slot': slot,
            'layout': layout,
            'gap': gap,
            'left_width': left_width,
            'right_width': right_width,
        }

    def panel_capture_name(panel_id: str, slot: str) -> str:
        safe_id = re.sub(r'[^a-zA-Z0-9_]', '_', panel_id)
        return f'container_panel_{safe_id}_{slot}'

    def panel_include_lines(panel_id: str, panel_data: dict[str, Any]) -> list[str]:
        left_capture = panel_capture_name(panel_id, 'left')
        right_capture = panel_capture_name(panel_id, 'right')
        return [
            '',
            '{% capture ' + left_capture + ' %}',
            *panel_data['left'],
            '{% endcapture %}',
            '',
            '{% capture ' + right_capture + ' %}',
            *panel_data['right'],
            '{% endcapture %}',
            '',
            '{% include container-panel.html',
            '   panel_id="' + panel_id + '"',
            '   layout="' + panel_data['layout'] + '"',
            '   gap="' + panel_data['gap'] + '"',
            '   left_width="' + panel_data['left_width'] + '"',
            '   right_width="' + panel_data['right_width'] + '"',
            '   left=' + left_capture,
            '   right=' + right_capture,
            '%}',
            '',
        ]

    def queue_panel_runner(config: dict[str, str], lines_to_queue: list[str]) -> list[str]:
        panel_id = config['panel_id']
        panel = panel_runners.setdefault(panel_id, {
            'layout': config['layout'],
            'gap': config['gap'],
            'left_width': config['left_width'],
            'right_width': config['right_width'],
            'left': None,
            'right': None,
        })
        if panel_id not in panel_order:
            panel_order.append(panel_id)

        panel['layout'] = config['layout']
        panel['gap'] = config['gap']
        panel['left_width'] = config['left_width']
        panel['right_width'] = config['right_width']
        panel[config['slot']] = lines_to_queue

        if panel['left'] is not None and panel['right'] is not None:
            emitted = panel_include_lines(panel_id, panel)
            panel_runners.pop(panel_id, None)
            return emitted

        return []

    def queue_ui_runner_once(ui_runner: UiRunner, lines_to_queue: list[str]) -> list[str]:
        """Queue UI runner content once, avoiding duplicate injection from dual paths."""
        cell_key = ui_runner.custom_cell_id or ui_runner.runner_id
        if cell_key in emitted_ui_cells:
            return []
        emitted_ui_cells.add(cell_key)

        config = panel_config(ui_runner.options, 'left')
        if config:
            return queue_panel_runner(config, lines_to_queue)
        return lines_to_queue

    # Collect pseudocode runners for injection
    pseudocode_runners = []
    for cell in notebook.cells:
        if 'pseudocode_runner' in cell.get('metadata', {}):
            pseudocode_runners.append(PseudocodeRunner.from_metadata(cell['metadata']['pseudocode_runner']))
    
    while i < len(lines):
        line = lines[i]
        
        # Check for PSEUDOCODE_RUNNER placeholder
        placeholder_match = re.match(r'<!-- PSEUDOCODE_RUNNER_PLACEHOLDER_(\d+) -->', line.strip())
        if placeholder_match:
            runner_index = int(placeholder_match.group(1))
            if runner_index < len(pseudocode_runners):
                pseudocode_runner = pseudocode_runners[runner_index]
                pseudo_lines = pseudocode_runner.liquid_lines(code_runner_count)
                config = panel_config(pseudocode_runner.options, 'left')
                if config:
                    result.extend(queue_panel_runner(config, pseudo_lines))
                else:
                    result.extend(pseudo_lines)
                code_runner_count += 1
            i += 1
            continue
        
        # Check if we're starting a UI_RUNNER output section
        if not in_ui_runner_output and ui_runner_count < len(ui_runner_cells):
            # Look for HTML that matches UI runner IDs
            if '<div' in line or '<script>' in line:
                # Check if this line contains any of the expected IDs for the next UI runner
                if ui_runner_count < len(ui_runner_ids):
                    expected_ids = ui_runner_ids[ui_runner_count]
                    if any(f'id="{id_name}"' in line for id_name in expected_ids):
                        in_ui_runner_output = True
                        ui_runner_depth = 0
                        
                        # Inject the processed UI runner
                        ui_cell = ui_runner_cells[ui_runner_count]
                        ui_runner = UiRunner.from_metadata(ui_cell['metadata']['ui_runner'])
                        ui_runner_lines = ui_runner.rendered_markup_lines()
                        result.extend(queue_ui_runner_once(ui_runner, ui_runner_lines))
                        
                        ui_runner_count += 1
        
        # If we're in UI runner output, track depth and skip until we're done
        if in_ui_runner_output:
            if '<div' in line or '<script>' in line:
                ui_runner_depth += 1
            if '</div>' in line or '</script>' in line:
                ui_runner_depth -= 1
                if ui_runner_depth <= 0:
                    in_ui_runner_output = False
            i += 1
            continue
        
        # Detect code block start
        if line.startswith('```'):
            if not in_code_block:
                in_code_block = True
                code_block_content = [line]
            else:
                # End of code block
                in_code_block = False
                code_block_content.append(line)
                
                # Check if this corresponds to a code cell with runner metadata
                code_cell = fence_owners[code_cell_count] if code_cell_count < len(fence_owners) else None
                
                code_cell_count += 1
                
                # Add code-runner if metadata exists
                if code_cell and 'code_runner' in code_cell.get('metadata', {}):
                    code_runner = CodeRunner.from_metadata(code_cell['metadata']['code_runner'])
                    code_fence = CodeFence.from_markdown_lines(code_block_content)
                    code_fence_lines = code_fence.to_markdown_lines() if code_fence else code_block_content
                    code_lines = code_runner.liquid_lines(code_fence_lines, code_runner_count)
                    config = panel_config(code_runner.options, 'left')
                    if config:
                        result.extend(queue_panel_runner(config, code_lines))
                    else:
                        result.extend(code_lines)
                    code_runner_count += 1
                # Add ui-runner if metadata exists
                elif code_cell and 'ui_runner' in code_cell.get('metadata', {}):
                    ui_runner = UiRunner.from_metadata(code_cell['metadata']['ui_runner'])
                    ui_runner_lines = ui_runner.rendered_markup_lines()
                    result.extend(queue_ui_runner_once(ui_runner, ui_runner_lines))
                # Add game-runner if metadata exists
                elif code_cell and 'game_runner' in code_cell.get('metadata', {}):
                    game_runner = GameRunner.from_metadata(code_cell['metadata']['game_runner'])
                    game_lines = game_runner.liquid_lines(code_runner_count)
                    config = panel_config(game_runner.options, 'right')
                    if config:
                        result.extend(queue_panel_runner(config, game_lines))
                    else:
                        result.extend(game_lines)
                    code_runner_count += 1
                else:
                    # Regular code block without code-runner
                    # Suppress raw UI_RUNNER source fences from leaking into final markdown.
                    code_fence = CodeFence.from_markdown_lines(code_block_content)
                    body_lines = code_fence.body_lines if code_fence else code_block_content[1:-1]
                    is_ui_runner_fence = any(
                        re.match(UI_RUNNER_PATTERN, line.strip(), re.IGNORECASE)
                        for line in body_lines
                    )
                    if not is_ui_runner_fence:
                        result.extend(code_block_content)
                code_block_content = []
        elif in_code_block:
            code_block_content.append(line)
        else:
            result.append(line)
        
        i += 1

    # Flush unmatched panel items in case only one side is provided.
    for panel_id in panel_order:
        panel = panel_runners.get(panel_id)
        if not panel:
            continue
        if panel.get('left'):
            result.extend(panel['left'])
        if panel.get('right'):
            result.extend(panel['right'])
    
    # If challenge_submit is enabled, add lesson submit button at the end
    if challenge_submit_enabled:
        result.append('')
        result.append('{% include lesson-submit-button.html')
        result.append('   lesson_key="' + lesson_key + '"')
        result.append('%}')
        result.append('')
    
    return '\n'.join(result)


def split_marker_options(content: str) -> tuple[str, dict[str, str]]:
    """Split "text | key: value, key: value" from a runner marker into text and options."""
    if '|' not in content:
        return content.strip(), {}
    text, options_str = content.split('|', 1)
    options = {}
    for option in options_str.split(','):
        if ':' in option:
            key, value = option.split(':', 1)
            options[key.strip()] = value.strip()
    return text.strip(), options


def reflection_runner_liquid(question: str, runner_id: str, number: int) -> str:
    """The Liquid that embeds one reflection runner, mirroring the code runner's capture/include."""
    return (
        '{% capture reflection' + str(number) + ' %}' + question + '{% endcapture %}\n'
        '{% include projects/runners/reflection.html runner_id="' + runner_id + '" question=reflection'
        + str(number) + ' reflection_number="' + str(number) + '" %}'
    )


def process_reflection_runner_cells(notebook, permalink):
    """Replace <!-- REFLECTION_RUNNER: question | id: ... --> markdown cells with reflection runners."""
    number = 0
    seen_ids = set()
    for cell in notebook.cells:
        if cell.cell_type != 'markdown':
            continue
        lines = cell.source.strip().split('\n')
        match = re.match(REFLECTION_RUNNER_PATTERN, lines[0].strip(), re.IGNORECASE)
        if not match:
            continue
        question, options = split_marker_options(match.group(1))
        if not question:
            raise ValueError('A REFLECTION_RUNNER marker needs the question text: <!-- REFLECTION_RUNNER: question | id: name -->')
        number += 1
        # The id names the answer's file in the Gist, so it is kept to filename-safe characters.
        runner_id = options.get('id') or generate_runner_id(permalink, f'reflection-{number}')
        runner_id = re.sub(r'[^A-Za-z0-9_-]', '-', runner_id)
        if runner_id in seen_ids:
            raise ValueError(f'Duplicate REFLECTION_RUNNER id "{runner_id}" in one notebook.')
        seen_ids.add(runner_id)
        # Any text after the marker stays in the lesson, as context shown after the box.
        rest = '\n'.join(lines[1:]).strip()
        cell['source'] = reflection_runner_liquid(question, runner_id, number) + (f'\n\n{rest}' if rest else '')
    return notebook


def validate_mcq_questions(questions, title: str) -> None:
    """Fail the conversion on a malformed question, which would otherwise break only in the browser."""
    if not isinstance(questions, list) or not questions:
        raise ValueError(f'MCQ_RUNNER "{title}" needs a JSON array of questions.')
    for number, item in enumerate(questions, start=1):
        choices = item.get('choices') if isinstance(item, dict) else None
        if not isinstance(choices, list) or not 2 <= len(choices) <= MCQ_MAX_CHOICES:
            raise ValueError(f'MCQ_RUNNER "{title}" question {number} needs 2 to {MCQ_MAX_CHOICES} choices.')
        if not isinstance(item.get('q'), str) or not item['q'].strip():
            raise ValueError(f'MCQ_RUNNER "{title}" question {number} needs its "q" text.')
        answer = item.get('answer')
        if type(answer) is not int or not 0 <= answer < len(choices):
            raise ValueError(f'MCQ_RUNNER "{title}" question {number} needs "answer", the index of the right choice.')


def mcq_runner_liquid(title: str, questions: list, runner_id: str, number: int) -> str:
    """The Liquid that embeds one MCQ runner, with its questions as one-line JSON."""
    # Escaping < keeps question text from closing the page's <script> tag; raw keeps Liquid off code.
    questions_json = json.dumps(questions, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
    return (
        '{% capture mcq_title' + str(number) + ' %}' + title + '{% endcapture %}\n'
        '{% capture mcq_questions' + str(number) + ' %}{% raw %}' + questions_json + '{% endraw %}{% endcapture %}\n'
        '{% include projects/runners/mcq.html runner_id="' + runner_id + '" title=mcq_title' + str(number)
        + ' questions=mcq_questions' + str(number) + ' %}'
    )


def process_mcq_runner_cells(notebook, permalink):
    """Replace <!-- MCQ_RUNNER: title | id: ... --> markdown cells with MCQ runners."""
    number = 0
    seen_ids = set()
    for cell in notebook.cells:
        if cell.cell_type != 'markdown':
            continue
        marker, _, body = cell.source.strip().partition('\n')
        match = re.match(MCQ_RUNNER_PATTERN, marker.strip(), re.IGNORECASE)
        if not match:
            continue
        title, options = split_marker_options(match.group(1))
        if not title:
            raise ValueError('An MCQ_RUNNER marker needs a title: <!-- MCQ_RUNNER: title | id: name -->')
        fenced = re.match(MCQ_QUESTIONS_PATTERN, body.strip(), re.DOTALL)
        if not fenced:
            raise ValueError(f'MCQ_RUNNER "{title}" needs its questions in a ```json fence after the marker.')
        try:
            questions = json.loads(fenced.group(1))
        except json.JSONDecodeError as error:
            raise ValueError(f'MCQ_RUNNER "{title}" has invalid JSON: {error}') from error
        validate_mcq_questions(questions, title)
        number += 1
        # The id names the answers' file in the Gist, so it is kept to filename-safe characters.
        runner_id = options.get('id') or generate_runner_id(permalink, f'mcq-{number}')
        runner_id = re.sub(r'[^A-Za-z0-9_-]', '-', runner_id)
        if runner_id in seen_ids:
            raise ValueError(f'Duplicate MCQ_RUNNER id "{runner_id}" in one notebook.')
        seen_ids.add(runner_id)
        rest = fenced.group(2).strip()
        cell['source'] = mcq_runner_liquid(title, questions, runner_id, number) + (f'\n\n{rest}' if rest else '')
    return notebook


def process_custom_cells(notebook, permalink):
    """Main custom-cell orchestration pipeline for ID assignment and runner extraction."""
    notebook = assign_custom_cell_ids(notebook, permalink)
    notebook = process_code_runner_cells(notebook, permalink)
    notebook = process_ui_runner_cells(notebook, permalink)
    notebook = process_game_runner_cells(notebook, permalink)
    notebook = process_pseudocode_runner_cells(notebook, permalink)
    notebook = process_reflection_runner_cells(notebook, permalink)
    notebook = process_mcq_runner_cells(notebook, permalink)
    return notebook


# Function to convert the notebook to Markdown with front matter
def convert_notebook_to_markdown_with_front_matter(notebook_file):
    """Convert one notebook into markdown and prepend YAML front matter."""
    import nbformat

    with open(notebook_file, "r", encoding="utf-8") as file:
        notebook = nbformat.read(file, as_version=nbformat.NO_CONVERT)
        if not notebook.cells:
            raise ValueError(f"Notebook has no front matter cell: {notebook_file}")
        front_matter = extract_front_matter(notebook_file, notebook.cells[0])

        # Get permalink for runner_id generation
        permalink = front_matter.get('permalink', '')
        
        notebook.cells.pop(0)

        # Process custom cells (ID assignment + CODE/UI/GAME runner extraction)
        notebook = process_custom_cells(notebook, permalink)
        
        mermaid_graph = MermaidGraph(mermaid_output_directory)
        mermaid_graph.process_cells(notebook)
        exporter = markdown_exporter()
        markdown, _ = exporter.from_notebook_node(notebook)
        markdown = fix_js_code_blocks(markdown) # Fix JS code blocks
        
        # Inject code-runner includes (and submit buttons if challenge_submit is enabled)
        markdown = inject_code_runners(markdown, notebook, front_matter)
        
        front_matter_content = (
            "---\n"
            + "\n".join(f"{key}: {value}" for key, value in front_matter.items())
            + "\n---\n\n"
        )
        markdown_with_front_matter = front_matter_content + markdown
        destination_path = get_relative_output_path(notebook_file)
        ensure_directory_exists(destination_path)
        output = Path(destination_path)
        # Avoid a Jekyll rebuild when a source edit does not change published content.
        if not output.is_file() or output.read_text(encoding="utf-8") != markdown_with_front_matter:
            temporary = output.with_name(f".{output.name}.{os.getpid()}.tmp")
            try:
                temporary.write_text(markdown_with_front_matter, encoding="utf-8")
                temporary.replace(output)
            finally:
                temporary.unlink(missing_ok=True)


# Function to convert the Jupyter Notebook files to Markdown
def convert_single_notebook(notebook_file, force=False):
    """Convert a changed source, record freshness, and propagate failures."""
    fingerprint = conversion_fingerprint(notebook_file)
    if not needs_conversion(notebook_file, force=force):
        return False
    try:
        convert_notebook_to_markdown_with_front_matter(notebook_file)
    except Exception:
        # A failed source must not leave a stale, apparently successful published lesson.
        error_cleanup(notebook_file)
        raise
    output = Path(get_relative_output_path(notebook_file))
    stamp = cache_path(output)
    stamp.parent.mkdir(parents=True, exist_ok=True)
    stamp.write_text(json.dumps({**fingerprint, "output": output_signature(output)}), encoding="utf-8")
    return True


def process_notebook(notebook_file, force=False):
    """Worker entry point; errors are collected by the batch caller."""
    return convert_single_notebook(notebook_file, force=force)


def configure_conversion_worker(root, index_date, navigation_date):
    global repository_root, project_index_date, project_navigation_date
    repository_root = Path(root)
    project_index_date = index_date
    project_navigation_date = navigation_date


def convert_notebooks(notebook_files=None, force=False, jobs=4):
    """Convert a batch in one invocation, skipping unchanged published lessons."""
    if jobs < 1:
        raise ValueError("Conversion jobs must be at least 1")
    if notebook_files is None:
        legacy = repository_root / notebook_directory
        notebook_files = [
            str(source) for source in sorted(legacy.rglob("*.ipynb"))
            if not source.is_relative_to(legacy / "projects")
        ]
    notebook_files = list(dict.fromkeys(str(Path(source).resolve()) for source in notebook_files))
    outputs = {}
    pending = []
    for source in notebook_files:
        output = get_relative_output_path(source)
        if output in outputs:
            raise ValueError(f"Sources share output {output}: {outputs[output]} and {source}")
        outputs[output] = source
        if needs_conversion(source, force=force):
            pending.append(source)

    failures = []
    converted = 0
    if jobs == 1 or len(pending) <= 1:
        for source in pending:
            try:
                converted += convert_single_notebook(source, force=force)
            except Exception as e:
                failures.append(f"{source}: {e}")
                traceback.print_exc()
    else:
        with concurrent.futures.ProcessPoolExecutor(
            max_workers=min(jobs, len(pending)),
            initializer=configure_conversion_worker,
            initargs=(str(repository_root), project_index_date, project_navigation_date),
        ) as executor:
            futures = {executor.submit(process_notebook, source, force): source for source in pending}
            for future in concurrent.futures.as_completed(futures):
                try:
                    converted += future.result()
                except Exception as e:
                    failures.append(f"{futures[future]}: {e}")
                    traceback.print_exc()
    print(f"Notebooks: {converted} converted, {len(notebook_files) - len(pending)} unchanged, {len(failures)} failed")
    if failures:
        raise RuntimeError("Notebook conversion failed:\n" + "\n".join(failures))
    return converted


def project_notebooks(project):
    project = Path(project).resolve()
    projects_root = (repository_root / "_projects").resolve()
    if not project.is_relative_to(projects_root) or len(project.relative_to(projects_root).parts) not in (1, 2):
        raise ValueError(f"Expected _projects/project or _projects/category/project: {project}")
    if not project.is_dir():
        raise ValueError(f"Project directory does not exist: {project}")
    if (project / "index.ipynb").is_file() and (project / "index.md").is_file():
        raise ValueError(f"Project has both index.ipynb and index.md: {project}")
    return (
        list(project.glob("index.ipynb"))
        + sorted((project / "notebooks").glob("*.ipynb"))
        + sorted((project / "navigation").glob("*.ipynb"))
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Incrementally publish legacy or project notebooks to _posts.")
    parser.add_argument("notebooks", nargs="*", help="One or more source notebooks")
    parser.add_argument("--project", help="Convert the index, lessons, and navigation of one project")
    parser.add_argument("--force", action="store_true", help="Reconvert even when unchanged")
    parser.add_argument("--jobs", type=int, default=4, help="Maximum conversion workers (default: 4)")
    parser.add_argument("--index-date", default=project_index_date)
    parser.add_argument("--navigation-date", default=project_navigation_date)
    args = parser.parse_args()
    project_index_date = args.index_date
    project_navigation_date = args.navigation_date
    try:
        sources = args.notebooks or None
        if args.project:
            if args.notebooks:
                parser.error("Use either --project or explicit notebook paths, not both")
            sources = project_notebooks(args.project)
        convert_notebooks(sources, force=args.force, jobs=args.jobs)
    except (ValueError, RuntimeError, OSError) as e:
        print(f"Notebook conversion error: {e}", file=sys.stderr)
        sys.exit(1)
