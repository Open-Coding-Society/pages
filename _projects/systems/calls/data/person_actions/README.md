# Person actions

One file per action, `<id>.yml`, in your own system's `data/person_actions/`: `id`, `order`,
`module` (under `assets/js/projects/<your system>/`, ending in `.js`), `class`, `audience`, `media`,
`setting`, `text`. The class has `static actionsFor(person, context) -> [{id, label, run()}]`; the
actions show in the People row menu and the tile menu.
