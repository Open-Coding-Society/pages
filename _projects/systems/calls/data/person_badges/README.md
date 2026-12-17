# Person badges

One file per badge, `<id>.yml`, in your own system's `data/person_badges/`: `id`, `order`, `module`,
`class`, `audience`, `media`, `setting`, `text`. The class has
`static badgeFor(person, context) -> {text, tone} | null`; a badge shows beside the name in People.
