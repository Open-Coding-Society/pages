"""Terminal colors that come from the Open Coding Society SASS."""

import os
import re
from pathlib import Path
from typing import Dict, Iterable, Mapping, Optional, Tuple

SASS_FOLDER = Path(__file__).resolve().parents[2] / "_sass" / "open-coding"
# Later files may use variables from earlier ones, as in _sass/open-coding/_main.scss.
TOKEN_FILES = (
    SASS_FOLDER / "theme" / "legacy" / "root-color-map.scss",
    SASS_FOLDER / "elements" / "terminal" / "_tokens.scss",
)
ROLE_PREFIX = "terminal-"
RESET = "\x1b[0m"
BOLD = "1"

Rgb = Tuple[int, int, int]
VARIABLE = re.compile(r"^\$([\w-]+):\s*([^;]+);", re.MULTILINE)
HEX_COLOR = re.compile(r"^#(?:[0-9a-f]{3}|[0-9a-f]{6})$", re.IGNORECASE)


def parse_variables(sass: str) -> Dict[str, str]:
    return {name: value.replace("!default", "").strip() for name, value in VARIABLE.findall(sass)}


def resolve(value: str, variables: Mapping[str, str]) -> Optional[str]:
    """Follow $references to a hex color; None when the value is not one."""
    seen = set()
    while value.startswith("$") and value not in seen:
        seen.add(value)
        value = variables.get(value[1:], "")
    return value if HEX_COLOR.match(value) else None


def hex_to_rgb(color: str) -> Rgb:
    digits = color.lstrip("#")
    if len(digits) == 3:
        digits = "".join(digit * 2 for digit in digits)
    return int(digits[0:2], 16), int(digits[2:4], 16), int(digits[4:6], 16)


def color_code(rgb: Rgb, truecolor: bool) -> str:
    if truecolor:
        return "38;2;{};{};{}".format(*rgb)
    # The nearest color in the 6x6x6 cube every 256-color terminal has (macOS Terminal included).
    red, green, blue = (round(channel / 255 * 5) for channel in rgb)
    return f"38;5;{16 + 36 * red + 6 * green + blue}"


class Theme:
    """Paints text by role ("accent", "error", ...). A role it does not know stays unpainted."""

    def __init__(self, codes: Optional[Mapping[str, str]] = None, enabled: bool = True):
        self.codes = dict(codes or {})
        self.enabled = enabled

    def paint(self, text: str, role: str = "", bold: bool = False) -> str:
        codes = [code for code in (BOLD if bold else "", self.codes.get(role, "")) if code]
        if not self.enabled or not codes:
            return text
        return f"\x1b[{';'.join(codes)}m{text}{RESET}"


def load_theme(files: Iterable[Path] = TOKEN_FILES, environ: Mapping[str, str] = os.environ) -> Theme:
    """The SASS theme. Colors are left out when NO_COLOR is set or a file cannot be read."""
    variables: Dict[str, str] = {}
    for file in files:
        try:
            variables.update(parse_variables(file.read_text(encoding="utf-8")))
        except OSError:
            continue
    truecolor = environ.get("COLORTERM", "").lower() in ("truecolor", "24bit")
    codes = {}
    for name, value in variables.items():
        color = resolve(value, variables) if name.startswith(ROLE_PREFIX) else None
        if color:
            codes[name[len(ROLE_PREFIX):]] = color_code(hex_to_rgb(color), truecolor)
    return Theme(codes, enabled=not environ.get("NO_COLOR"))
