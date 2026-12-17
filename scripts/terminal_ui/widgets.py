"""Terminal text layout. Pure functions: they return strings and never print."""

import unicodedata
from typing import List, NamedTuple, Sequence

from terminal_ui.theme import Theme

ELLIPSIS = "…"


class Span(NamedTuple):
    """A piece of a line and how to paint it."""
    text: str
    role: str = ""
    bold: bool = False


Line = Sequence[Span]


def clean(text: str) -> str:
    """One safe line: control characters could move the cursor or recolor the screen."""
    return " ".join("".join(char if char.isprintable() else " " for char in text).split())


def char_width(char: str) -> int:
    if unicodedata.combining(char):
        return 0
    return 2 if unicodedata.east_asian_width(char) in "WF" else 1


def text_width(text: str) -> int:
    return sum(map(char_width, text))


def line_width(line: Line) -> int:
    return sum(text_width(span.text) for span in line)


def truncate(line: Line, width: int) -> List[Span]:
    """Cut a line to a width, ending it with an ellipsis when something was cut."""
    if line_width(line) <= width:
        return list(line)
    if width <= 0:
        return []
    room = width - 1  # the ellipsis
    kept: List[Span] = []
    for span in line:
        text = ""
        for char in span.text:
            if char_width(char) > room:
                return kept + [span._replace(text=text + ELLIPSIS)]
            room -= char_width(char)
            text += char
        kept.append(span._replace(text=text))
    return kept


def render(line: Line, theme: Theme) -> str:
    return "".join(theme.paint(span.text, span.role, span.bold) for span in line)


def rule(width: int, theme: Theme, role: str = "border") -> str:
    return theme.paint("─" * width, role)


def split_line(left: Line, right: Line, width: int, theme: Theme) -> str:
    """Left text and right text on one line. The right side is dropped first when space runs out."""
    gap = width - line_width(left) - line_width(right)
    if gap < 1:
        return render(truncate(left, width), theme)
    return render(left, theme) + " " * gap + render(right, theme)


def panel(title: str, lines: Sequence[Line], width: int, theme: Theme, role: str = "border") -> List[str]:
    """A rounded box with its title in the top edge."""
    inner = width - 4  # an edge and a space on each side
    heading = truncate([Span(title, "accent", True)], inner - 2)
    top = theme.paint("╭─ ", role) + render(heading, theme) \
        + theme.paint(" " + "─" * (width - 5 - line_width(heading)) + "╮", role)
    edge = theme.paint("│", role)
    body = []
    for line in lines:
        fitted = truncate(line, inner)
        body.append(f"{edge} {render(fitted, theme)}{' ' * (inner - line_width(fitted))} {edge}")
    return [top] + body + [theme.paint("╰" + "─" * (width - 2) + "╯", role)]
