---
layout: post
title: OCS-in-a-Kit Architecture
description: Proposed construction of website, business, and education platforms from Pages.
categories: [Systems]
permalink: /systems/ocs-in-a-kit/architecture/
show_reading_time: false
---

## View and data source

OCS-in-a-Kit is a system for describing and eventually constructing reusable
platforms from Pages. Its guides and roadmap diagrams are authored in the
system project. The [Capstone catalog]({{ '/systems/capstone/architecture/' | relative_url }})
describes the student project separately; it is not the source of the kit's
construction tools.

The Website staging script assembles a source trial using shared Pages files
and only `website`-tagged projects. A manual workflow builds it and
pushes a Website review branch. It preserves Website-only files and removes
only previously managed files absent from the new transfer. Courses, Messages
and CS Pathway are excluded; their UI Builder blocks are unavailable. Shared
files and backends still need review. The same staging mechanics produce a local
Business trial with Spring and its own selected projects; Business has no transfer
workflow yet. Education construction remains a proposal. `make website` and
`make business` in Pages are separate local previews.

## Proposed products

| Product | Intended use | Intended backend |
| --- | --- | --- |
| Website | A site for an individual or organization | Flask |
| Business | An organization's application | Flask and Spring |
| Education | A school or learning community | Flask and Spring, subject to deployment choices |

These are intended boundaries, not claims about existing build outputs. In
particular, `spring: false` alone does not make Pages backend-free. The
construction rules must select and verify the required features, dependencies,
content, and configuration for each product.

## Source-to-organization path

```text
Pages: shared source, projects, and proposed construction rules
    |
    | proposed: select, assemble, and validate source
    v
OCS Website / Business / Education derivative repositories
    |
    | organization creates and manages its own repository
    v
Organization-owned source, configuration, content, and deployment
```

Pages is the development source for the shared derivatives. The proposed
constructor would produce a maintainable source tree, not just Jekyll's
`_site/` output. An organization-owned repository is separate: the
organization controls its content and decides whether and how to adopt updates.
Business staging is local only; Business transfer and Education construction
are not yet implemented.

## Current sources and guides

- The [system README](https://github.com/Open-Coding-Society/pages/blob/main/_projects/systems/ocs-in-a-kit/README.md)
  documents the proposed workflow, setup, planning and source staging scripts.
- The [construction guide]({{ '/capstone/ocs-in-a-kit/construction/' | relative_url }})
  explains product boundaries, selection, and outstanding design decisions.
- The [business guide]({{ '/capstone/ocs-in-a-kit/business-path/' | relative_url }})
  presents the client journey from student collaboration to organizational
  independence.
- The [Capstone project]({{ '/capstone/ocs-in-a-kit/' | relative_url }})
  presents the student project and its goals.

The guides and roadmap SVGs belong to the kit system; the Capstone project
post belongs to Capstone. Both systems are excluded from the default dev project
set. Their architecture documents are still published by `build-system-docs`,
but the guide and project links require their respective projects to be built.
For local development, opt in with:

```sh
make dev systems/ocs-in-a-kit systems/capstone
```

Previously generated copies can otherwise be stale.

## Next construction work

Define explicit product manifests and replacement files, trace shared
dependencies, and implement isolated construction and validation before
publishing any derivative. The first Website build must be checked for
unintended backend calls and produce a source tree that can build from a clean
checkout. Any future automated update must validate its result before writing
to a shared derivative and must not overwrite organization-owned work.
