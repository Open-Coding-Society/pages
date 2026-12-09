# Lesson Builder

Templates and a guide for building lessons with code runners that the AI grader can score.
This is the Lesson Building step that follows Wayfinding.

## Source layout

- `index.md` is the guide, published at `/lesson-builder/`. It covers the parts of a lesson,
  the runner markers, the `code` and `link` submission types, the AI grader's weighted hacks,
  OCS Sass styling, and a pre-PR checklist.
- `notebooks/` holds the two templates. Each is a short working lesson, published as a preview:
  - `2026-12-01-template-javascript-lesson.ipynb` at `/lesson-builder/templates/javascript/`:
    code runners, an MCQ, a homework hack with PASS checks and a reflection, turned in as one Gist.
  - `2026-12-01-template-frontend-lesson.ipynb` at `/lesson-builder/templates/frontend/`:
    HTML runners built from `ocs__` classes, turned in as one Gist.

## Why the templates stay out of catalogs and assignments

The templates have `hide: true` and `lesson_status: draft`, so the blog lists and the topics
catalog skip them. They also have `assignment: false`, so merging them never creates an assignment.
The Start here box in each template tells authors which of these to change in their copy.

## Build

```bash
make -C _projects/lessons/lesson-builder build
```

The project Makefile (copied from `_projects/_template/`) publishes `index.md` and converts the
notebooks with `scripts/convert_notebooks.py`.
