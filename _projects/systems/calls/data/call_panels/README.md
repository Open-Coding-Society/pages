# Call panels

One file per panel, `<id>.yml`, in your own system's `data/call_panels/`:

```yaml
id: notes              # unique in your system
slot: aside            # header | lobby | stage | aside | toolbar | overlay
order: 40              # lower comes first
module: assets/js/projects/<your system>/notes-panel.js
class: NotesPanel      # static mount(slot, context) -> { update(state), destroy() }
audience: everyone     # everyone | moderators | members | mentors | students (minors, never mentors)
media: any             # any | galene (left out under mesh; mesh_note joins the "Not in this call" line)
setting: notes.enabled # optional feature key from GET /api/calls/settings that must be on
purposes: [standup]    # optional
contexts: [GROUP]      # optional: GROUP | DM | COURSE
mesh_note: Room notes  # optional, for media: galene
text: { title: Notes } # your panel's words
```

See the calls README ("Registries") for the panel's `context`.
