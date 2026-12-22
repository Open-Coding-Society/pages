# Spring Docs

Documentation that lives in the Spring repository (`docs/`) and is published here
for lectures, meeting readings, and Topics. It stays maintained next to the code it
describes; this project has no authored sources. `scripts/import_repo_docs.rb` reads
the docs, turns each document's header into front matter, and stages Jekyll posts in
`imported-docs/` (git-ignored). `distribution.json` publishes them to
`_posts/projects/spring/imported-docs/`. Edit the documents in Spring, never the
staged or published copies.

## The standard for Spring's `docs/`

The first-level folder is the Topics group, so the group needs no front matter:

```
docs/ai/README.md                       # "# AI" names the group
docs/ai/ai-house-model-design.md
```

- A folder is a group when its `README.md` starts with `# Group name` (`# AI`). That
  name is the `topic_group` of every document in it, and the title of its Topics card.
  Folder names use lowercase letters, digits, `-` and `_`. Folders without such a
  README (and loose files directly in `docs/`) are not published; the import lists
  what it skipped.
- Every other `.md` file directly in the group folder is a document. It starts with a
  header that reads as a title, a paragraph and a list on GitHub, and ends at the first
  blank line:

  ```markdown
  # House AI design: grading first, conversation next
  The design and acceptance plan for proving that OCS Intelligence can grade a submission.
  - permalink: /spring/ai/house-model-design/
  - courses: {csa: {week: 4}}
  ```

  `permalink` is required, must start with the config's `permalink_prefix`, and must be
  unique. `courses` is optional and places the document in a course's navigation; leave
  it out for readings that belong only to Topics. The title and description are plain
  text on the site.
- Everything after the header is shared unchanged, except that the import rewrites what
  would break on the site: a relative link to another imported document becomes its
  page, a link to any other file or folder becomes a GitHub link at the imported commit,
  and `{{` or `{%` is shown as text instead of running as Liquid.
- A link to something that is not in the repository, a relative image, and a relative
  `href` or `src` in HTML are errors. A document with an invalid header is an error too.
  The import reports every problem as `file:line: message` and stops the build, so a
  rename in Spring cannot publish a dead link.

Imported documents get `layout: post`, `categories: [Spring]` and
`topic_group: <group name>`. In Topics, a group becomes a named card after the numbered
units and before "More lessons".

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
which pins it (an abbreviated SHA is rejected). To bring in another repository, such as
Flask, add an entry and register a project for it.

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
