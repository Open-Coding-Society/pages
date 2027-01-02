# Spring Docs

Documentation that lives in the Spring repository (`docs/`) and is published here
for lectures, meeting readings, and Topics. It stays maintained next to the code it
describes; this project has no authored sources. `scripts/import_repo_docs.rb` reads
the docs, turns each document's header into front matter, and stages Jekyll posts in
`imported-docs/` (git-ignored). `distribution.json` publishes them to
`_posts/projects/spring/imported-docs/`. Edit the documents in Spring, never the
staged or published copies.

## The standard for Spring's `docs/`

Spring states the same standard in its own `docs/README.md` and in the "Documentation"
section of its `AGENTS.md`; this page says what the import does with it. The first-level
folder is the Topics group, so a document needs no front matter for it:

```
docs/ai/README.md                       # "# AI" names the group
docs/ai/house-model-design.md           # a document in the AI group
docs/communication/group-chat-architecture.md   # no README: the group is "Communication"
docs/email-templates/docs-ignore        # resources, not readings: not published
docs/grading-architecture.md            # no folder, so no group: "More lessons"
```

- Every first-level folder of `docs/` is a group. Its name is the `topic_group` of every
  document in it and the title of its Topics card. The name is the `# Name` that starts
  the folder's `README.md` (`# AI`); without a README it is the folder name with its
  words capitalized (`communication` is "Communication", `email-templates` is "Email
  Templates"), so a folder named for an acronym needs its README or its card reads "Ai".
  The README is not published as a document, and one that does not start with `# Name`
  only warns. Two folders cannot have the same group name. Folder names use lowercase
  letters, digits, `-` and `_`.
- The group comes from the folder alone, so moving a document to another folder moves it
  to that group's card with no change here or in the document. The repository refers to a
  document by its file name, never its path ("open `house-model-design.md` for more
  information"), so a move leaves every comment, setting and `.http` file correct. That
  needs every document file name to be unique across `docs/`, ignoring letter case; a
  group's `README.md` is not a document and is exempt. The import fails with
  `the file name <name> is already used by <path>` when two documents share a name.
- A folder that holds a file named `docs-ignore` is not published. It is for resources
  that are not readings, such as SQL migrations and email templates; the file's content
  is ignored. The import lists each folder it skipped and why.
- Every `.md` file directly in a group folder is a document; Markdown in a folder
  inside a group is an error. A `.md` file directly in `docs/` is a document with no
  group, which Topics lists under "More lessons"; moving it into a folder gives it a
  card.
- A document starts with a header that reads as a title, a paragraph and a list on
  GitHub, and ends at the first blank line:

  ```markdown
  # House AI design: grading first, conversation next
  The design and acceptance plan for proving that OCS Intelligence can grade a submission.
  - breadcrumb: true
  - permalink: /spring/ai/house-model-design/
  - courses: {csa: {week: 4}}
  ```

  `permalink` is required, must start with the config's `permalink_prefix`, and must be
  unique. `courses` is optional and places the document in a course's navigation; leave
  it out for readings that belong only to Topics. The title and description are plain
  text on the site.
- Add any other `- key: value` line to pass metadata to Jekyll. Use a key without
  spaces or colons and a single-line YAML value. For example, `- breadcrumb: true`
  sets a boolean, not a string. Keys are case-sensitive and cannot repeat. The
  importer keeps its own `layout`, `title`, `description`, `categories` and
  `topic_group`; a header cannot assign a group to a document outside a folder.
- Everything after the header is shared unchanged, except that the import rewrites what
  would break on the site: a relative link to another imported document becomes its
  page, a link to any other file or folder becomes a GitHub link at the imported commit,
  and `{{` or `{%` is shown as text instead of running as Liquid.
- A link to something that is not in the repository, a relative image, and a relative
  `href` or `src` in HTML are errors. A document with an invalid header is an error too.
  The import reports every problem as `file:line: message` and stops the build, so a
  rename in Spring cannot publish a dead link.

Imported documents get `layout: post`, `categories: [Spring]` and
`topic_group: <group name>` (none for a document directly in `docs/`). In Topics, a group
becomes a named card after the numbered units and before "More lessons".

For editable JavaScript requests, use the [API Runner](../../systems/runners/README.md#api-runner)
in the Markdown body with `javaURI` and `...fetchOptions`. The same block works
in Flask readings with `pythonURI`; neither needs a Liquid include.

## Add to and manage the folders

Everything happens in Spring. Pages needs no change, because the import reads the folders
that exist, and a document or folder removed in Spring is removed from the staged copy at
the next import.

| To | Do this in Spring |
| --- | --- |
| Add a reading to a group | Put the `.md` file, with its header, directly in `docs/<group>/`. |
| Start a group | Create `docs/<new-group>/` with its first document. Add a `README.md` starting with `# Group name` when the capitalized folder name is not the card title you want. |
| Rename a group's card | Change the first line of the folder's `README.md`. Permalinks do not change. |
| Keep a folder out | Add a file named `docs-ignore` to it. |
| Move a document to another group | `git mv` it into the other folder (a new folder starts a new group). Keep its `permalink`, so the published address does not change. Nothing outside `docs/` names its folder, so nothing else needs editing; only its relative Markdown links do (below). |
| Rename a document | `git mv` it, keep its `permalink`, and search for the old file name: it appears in the relative links of other documents and in any "open `<name>` for more information" note. Keep the name unique. |
| Check | Run `make import-repo-docs IMPORT_PROJECTS="lessons/spring"` here, with Spring checked out beside Pages. |

The one thing a move cannot avoid is the relative Markdown links between documents.
GitHub follows only relative paths, so a link carries the folder depth. A document that
moves between folders of the same depth keeps its `../` links, but its links to its old
neighbours, and theirs to it, break. The import lists every broken one before it stops,
for example:

```
docs/ai/house-model-design.md:79: `../grading-architecture.md` resolves to `docs/grading-architecture.md`, which is not in the repository (check the spelling, the letter case and the number of `../`)
```

Fix each reported link and run the import again. The import only checks that a link
inside `docs/` points at a file that exists, so it cannot tell that a link to a
different existing file is the wrong one (`../README.md` from a group folder is
`docs/README.md`). Read the links of a document you move.

## Configuration

`doc_imports` in `_config.yml` names the repository and the path to its docs:

```yaml
doc_imports:
  spring:
    repo: Open-Coding-Society/spring
    path: docs
    ref: master
    project: lessons/spring
    categories: [Spring]
    permalink_prefix: /spring/
```

`ref` is a branch or tag, which the build follows, or a full 40-character commit SHA,
which pins it (an abbreviated SHA is rejected). To bring in another repository, add an
entry and map `imported-docs` in its registered project. [Flask](../flask/README.md)
publishes imported readings alongside its own lessons this way.

The docs come from the first of these that exists:

1. `SPRING_DOCS_DIR=<path to the docs folder>`; the path must end with `/docs`.
2. A sibling checkout at `../spring` whose git remote is the configured repository.
3. A sparse fetch of `ref` into `.repo-docs-cache/spring/` (git-ignored). CI checks out
   only this repository, so it takes this path.

A local checkout with uncommitted changes is read as it is, but repository links point
at its last commit, so the import warns that links to files that are not pushed yet will
not work.

## Build and check

```sh
make import-repo-docs                  # refresh the staged documents while a watcher runs
make dev lessons/spring                # import, publish and serve with the other dev projects
bundle exec ruby -e 'Dir["scripts/test_repo_docs_*.rb"].sort.each { |f| require File.expand_path(f) }'
node --test _projects/systems/topics/tests/*.test.mjs tests/topics.test.mjs
```

The first test command runs the whole importer suite: header, links, import,
import errors, source resolution, configuration and the command (`scripts/test_repo_docs_*.rb`).
The second covers the Topics cards for a group.

The project is not tagged `:dev`, so the default `make dev` imports nothing and stays
small. `make build-registered-projects` (the full build and CI) and `make dev` with this
project selected run the import before the projects are built. A push to Spring does not
rebuild Pages; the next Pages build picks it up.
