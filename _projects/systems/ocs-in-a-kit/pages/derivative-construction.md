---
layout: post
title: "OCS Derivative Construction and SEO Guide"
description: "Proposed criteria for building Website, Business, and Education derivatives from the Pages development platform."
date: 2026-12-04
permalink: /capstone/ocs-in-a-kit/construction/
hide: true
---

## Construction strategy

This is a **working proposal**, not an implemented build system. It complements
the [student OCS-in-a-Kit design]({{ '/capstone/ocs-in-a-kit/' | relative_url }}).
The proposed products are **Website** (a static website platform), **Business**
(an organizational application platform), and **Education** (an instructional
platform). A standalone login-only product is not proposed: accounts are useful
when paired with Business or Education services. How the existing kit's runtime
feature switches fit with separately constructed variants remains an open decision.

## Purpose and boundaries

Keep [Pages](https://github.com/Open-Coding-Society/pages) as the primary
development platform. Make reusable improvements there, then construct
maintainable derivative repositories for people and organizations:

| Variant | Audience and purpose | Backend boundary | Intended exclusions |
|---|---|---|---|
| Website | Static website platform for a student, individual, nonprofit, or client | No Flask, Spring, or database required or contacted | Authentication, classroom, and communication services |
| Business | Organizational application platform for a company or nonprofit | Flask; Spring may be added explicitly for features that require it | Classroom-specific lessons, grading, and student workflows |
| Education | School or learning community | Flask and Spring, subject to deployment choices | School-specific material that is inappropriate for a new organization |

These are **construction targets**, not claims that the current repositories
already satisfy them. Static websites can contain browser-side JavaScript, but
cannot provide server-side accounts, private data, or authenticated services
without a backend. A feature must not be advertised merely because its link or
editor is present.

Website is the platform name, not the name visitors see. A template can be
branded as John's personal portfolio or as a simple corporate site for AB Corp,
with each owner supplying their own content, identity, and domain. For example,
their separate repositories could be named `github.com/jm1021/website` and
`github.com/abcorp/website`; these are illustrative repository addresses, not
the addresses of the published sites.

## Source-to-site map

Think of construction as selecting and preparing **files for a new repository**,
not as Jekyll turning Pages directly into three different sites. The proposed
inputs are:

```text
Pages repository
  Standard site files:
    _data/, _includes/, _layouts/, _plugins/, _sass/, assets/, ...
    → select shared files needed by each product

  Projects:
    _projects/ and _projects/.makeprojects
    → select projects and their dependencies for each product

  Variant-specific files (proposed):
    _config.yml, index.md, README.md, Makefile, navigation, workflow, ...
    → supply or adapt defaults for Website, Business, and Education

  Construction rules (proposed):
    → decide what to include, exclude, or replace for each product

    → assemble a complete derivative source repository
    → run its project build and Jekyll; check the resulting site
```

The standard directories are starting points, not a promise to copy everything:
some contain school-specific or backend-dependent content. Selecting projects
also requires their shared dependencies and generated output; changing the
project list alone will not remove unrelated pages or assets. The exact
selection rules, replacement files, and their locations still need design.

The first tool under
[`_projects/systems/ocs-in-a-kit`](https://github.com/Open-Coding-Society/pages/tree/main/_projects/systems/ocs-in-a-kit)
includes a read-only Website planning script and an initial local source
staging script. The staged sources are not yet a buildable repository; neither
script runs Jekyll or updates GitHub. Its README documents both scripts.

The variant-specific files above are **shared template defaults**. An
organization later creates its own repository from a derivative and customizes
its configuration, homepage, branding, and other content separately. Those
owner files are outside the Pages construction workflow.

Jekyll produces a **deployable site**, not automatically a maintainable source
repository: its `_site/` output alone does not include the source, Makefile, or
README needed to develop the next version. After a Pages update, a proposed
asynchronous action would assemble and check affected derivatives, then commit
updates to their shared repositories. Each organization separately manages
whether and how to bring those updates into its own repository. The construction
tool and automatic update workflow do not exist yet.

### Existing starting points

- Pages registers projects in
  [`.makeprojects`](https://github.com/Open-Coding-Society/pages/blob/main/_projects/.makeprojects).
  Its comma-separated `website` tags select the extra projects in the local
  Website preview. Business and Education project assignments remain undecided;
  staging and workflows do not yet consume kit tags.
  Its [Makefile](https://github.com/Open-Coding-Society/pages/blob/main/Makefile)
  distributes registered projects, converts content, and generates Sass imports
  before the Jekyll build. The
  [project registration guide](https://github.com/Open-Coding-Society/pages/blob/main/_projects/REGISTRATION.md)
  explains source and generated-file ownership.
- The existing [Portfolio repository](https://github.com/Open-Coding-Society/portfolio)
  is a hand-crafted starting point for Website, not yet a verified output of
  this proposal. Plan to retire it once Website construction is established
  and migration is ready; it has not been renamed or retired. Preserve its
  existing homepage and user customization. Pages also has a
  [Portfolio system](https://github.com/Open-Coding-Society/pages/tree/main/_projects/systems/portfolio)
  with a different home-page integration; reconcile the two before selecting
  either as a default.
- The Pages deployment
  [workflow](https://github.com/Open-Coding-Society/pages/blob/main/.github/workflows/jekyll-gh-pages.yml)
  builds registered projects and computes `baseurl` from the repository name,
  with a special case for Pages. It does not currently establish a production
  origin for every derivative or account for arbitrary custom domains.
- `spring: false` disables some Spring integrations; it is **not** a
  static-only mode and does not by itself remove Flask calls, school content,
  or generated artifacts.

## Feature and dependency map

| Capability | Website | Business | Education | Construction work |
|---|---|---|---|---|
| OCS Sass grammar, themes, static assets | Core | Core | Core | Include only needed assets and preserve licenses. |
| GameEngine v1 and browser games | Core target | Shared foundation target | Shared foundation target | Trace game modules, images, and runner dependencies; verify without backends. |
| UI Builder | Static/local authoring target | Local mode with Flask; Spring publishing optional | Full mode where configured | Its local store and export exist; audit imports, live blocks, and network calls before claiming static support. |
| Game Builder | Static/local workbench target | Shared foundation target | Shared foundation target | Include its runner, game assets, and dependencies; separate classroom documentation from the workbench. |
| Static pages, navigation, contact links | Core | Core | Core | Supply variant-specific navigation and editable homepage. A working contact form needs a separately chosen service. |
| Login, profile, microblog, events | Static event content only; exclude backend features | Accounts, profiles, events and posts as supported by selected services | Available where configured | Trace pages, APIs, storage, and roles; `spring: false` is not proof of Flask-only compatibility. |
| Messages, calendar, calls, live collaboration | Exclude | Optional only with required services | Available where configured | Current Messages, Calendar, Calls, and UI Builder publishing have Spring dependencies; calls also need LiveKit. Do not promise them with Flask alone. |
| Courses, assignments, grading, analytics, hall pass | Exclude | Exclude | Include as applicable | Remove pages, navigation, scripts, generated content, and backend requirements together. |

For each retained feature, inventory its source, published paths, includes,
layouts, assets, project dependencies, external services, configuration,
licenses, and tests. Include the transitive dependencies or adapt the feature;
do not simply copy its visible page. UI Builder's browser-local mode is not the
same as Spring publishing. Likewise, static JavaScript games are different from
leaderboards or multiplayer services. Verify all features in the actual
variant, not only in Pages.

The research compilation's shared static foundation, customer-owned sites, and
progression from a static website to Business and Education are the intended
direction. The compilation calls the static product Portfolio; Website is the
broader name chosen for both personal and organizational sites.
Two implementation distinctions follow from the code: a Jekyll build alone
does not construct a source repository, and the current Messages and Calendar
systems require Spring rather than Flask alone. Business communication therefore
requires Spring where those implementations are selected, or a separately
implemented and tested alternative. Email, storage, AI, and hosting are
potential services, not assumed to be installed or production-ready.

## Proposed construction criteria

1. **Declare the selection.** Define a versioned, reviewable manifest for each
   variant and a shared feature inventory covering source paths, published
   files, dependencies, configuration, backend requirements, and explicit
   exclusions. Reuse the existing project distribution mechanism where
   practical; the full build currently publishes all registered projects, not
   these variants.
2. **Build in isolation.** Construct into a fresh staging directory, with
   variant-specific project registration and configuration. Do not remove
   files or reset history in an existing derivative. Review generated
   distributions, cached ownership, stale outputs, and permalink collisions;
   filtering a navigation menu does not remove a page from the site.
3. **Separate ownership.** Pages constructs the shared derivative repositories,
   not the independent organization repositories created from their templates.
   The organization owns its `index.md`, README, configuration, branding,
   content, and domain. Pin the Pages source revision and record the variant
   and construction version so derivative updates can be reproduced.
4. **Supply complete site entry points.** Provide an editable homepage, a
   site-specific README with a launch checklist, a supported Makefile/build
   entry point, configuration, navigation, and deployment workflow for each
   derivative. Prefer shared build tooling plus small variant-specific
   configuration over three independently maintained copies. Do not replace
   the working Portfolio homepage silently; offer the business example as an
   opt-in starting point.
5. **Scrub before publishing.** Review names, school references, student
   material, images and metadata, example accounts, URLs, credentials, data,
   analytics, external integrations, and third-party licenses. Use safe
   placeholders, not copied secrets or personal data. A static site is public,
   even when its navigation hides a page.
6. **Verify the actual artifact.** Build from a clean checkout, inspect the
   published paths and links, and test the core user journeys and assets.
   Website must load and use its selected local features without Flask or
   Spring or a database, with browser network requests checked for unintended
   backend calls; its build must not require Docker or a database.
   Business must exercise selected Flask features with Spring unavailable, then
   separately test any explicitly selected Spring features. Education must
   exercise its selected classroom and communication flows.

Possible entry points are `make build-website`, `make build-business`, and
`make build-education`, each writing a separate staging output. These names are
examples, not existing targets. Each resulting source repository needs its own
documented local build and deployment workflow; Business and Education also
need instructions for the services they actually use.

### Organization setup and SEO

Propose a setup tool that personalizes a chosen derivative for its owner. This
is a separate operation from the per-update construction of shared derivative
repositories. The existing application installer is a possible starting point;
its reuse or replacement is undecided. The following capabilities are not yet
implemented:

1. Select Website, Business, or Education and create an owner-controlled site
   repository from the chosen derivative's template. For example, the Website
   template could become `github.com/jm1021/website` for a portfolio or
   `github.com/abcorp/website` for a business site.
2. **Develop Config and Venv:** prepare the selected template's development
   configuration, Python virtual environment, and required build tools. Complete
   and exit this development setup before proceeding.
3. **Run Organization Script:** collect the organization's name, description,
   logo, social image, contact details, homepage content, and deployment
   address. Accept both a GitHub Pages subpath and a custom-domain origin with
   the appropriate `baseurl`. Preview and validate changes to organization-owned
   `_config.yml` and other content and navigation files before writing them.
   Preserve existing values; require explicit confirmation before replacement.
   Re-running the script should not reset unrelated content. Configure SEO
   defaults and explain page-level title, description, image, sitemap
   exclusion, and `noindex` choices.
4. Help the owner establish and manage an upstream update method to the chosen
   derivative, separately from construction. Account for template-created
   repositories that may not share Git history, and let the owner decide when
   to pull and resolve conflicts.
5. Build the site and present the opt-in launch check's warnings without
   claiming that a search engine will index it. Explain the remaining
   publishing steps, including GitHub Pages settings and DNS and HTTPS for an
   optional purchased custom domain. Entering a domain alone does not configure
   or verify it.

Website setup must not require a database, Flask, Spring, or Docker. Business
and Education may offer separate setup for their selected services; credentials
must never be written to public Jekyll files or committed to repositories.

### Operating and updating sites

The customer owns its branding, content, domain, and data; OCS maintains shared
templates, tooling, and upstream improvements. Hosting, backups, support, costs,
security, and service operation belong to whichever party agrees to them; the
customer's service agreement must make that responsibility explicit. Website
should be deployable by its owner through GitHub Pages without OCS-hosted
application services.

The organization is responsible for establishing an upstream connection to its
chosen derivative and choosing when and how to incorporate updates. Its
repository and any conflict resolution are outside the Pages construction
workflow. A repository made from a GitHub template may not share Git history
with the template, so simply adding a remote does not guarantee a normal merge
or pull; document and validate a compatible update strategy rather than
assuming one.

### Asynchronous derivative updates

The proposed workflow runs **per Pages update**, not on a weekly schedule:

1. A merge to the Pages development branch triggers an asynchronous action,
   independent of site deployment. Record the exact source revision.
2. Select affected derivatives using their feature and dependency inventory;
   when impact is uncertain, rebuild all potentially affected variants. For
   each, construct a clean source tree and use Jekyll to build its site.
3. Check source and output for excluded or sensitive material and run the
   variant's tests. Automated scrubbing is not a guarantee and does not
   replace review of what is published.
4. If checks pass and the output changed, commit the update to the appropriate
   derivative repository. If there is no change, record a no-op instead of
   creating an empty commit. Organization repositories are not modified.
5. Report results per derivative, including source revision and failures.
   Allow safe retries, isolate failures, and prevent an older concurrent run
   from replacing a newer update. A derivative's own workflow can build and
   deploy it after the commit.

Use narrowly scoped repository permissions and retain a way to roll back.
Organization owners handle their own upstream updates separately from the
managed derivative repositories. Repeated clean builds should produce equivalent
outputs, subject to documented build inputs and timestamps. Backend repositories
need their own trigger and versioning strategy; a Pages action alone does not
synchronize Flask or Spring.

## Business SEO and launch criteria

SEO support applies to all variants, with Business as the first target. The
following is a proposed implementation and launch contract; the settings and
command below must be implemented and tested before presenting them as
available.

### Organization settings and launch checklist

Keep organization-specific settings together in the derivative's
[`_config.yml`](https://github.com/Open-Coding-Society/pages/blob/main/_config.yml)
or an explicitly documented override. In each derivative README link directly
to its `_config.yml` and `index.md`, and ask the site owner to replace:

- Organization name, site title and description.
- Production origin and base path, logo, and default social sharing image.
- Homepage heading, description, services or purpose, and crawlable links.
- Contact information, social profiles, and favicon; remove unused placeholders.
- Sitemap and indexing decisions and any custom-domain settings.

Example configuration **to be supported**, with real values substituted:

```yaml
# Custom domain: https://www.example.org/
title: Example Organization
description: Services and community programs in Example City.
url: "https://www.example.org"
baseurl: ""
logo: /assets/images/logo.png
image: /assets/images/social-card.png
```

```yaml
# GitHub Pages project site: https://example.github.io/community/
title: Example Organization
description: Services and community programs in Example City.
url: "https://example.github.io"
baseurl: "/community"
logo: /assets/images/logo.png
image: /assets/images/social-card.png
```

`url` is the production **origin**, without the subpath or a trailing slash;
`baseurl` is the path prefix, empty at a domain root. Extend the deployment
configuration so an explicitly configured custom-domain origin and base path
take precedence over repository-name inference. Define how pull-request
previews and local builds avoid publishing localhost canonicals. Test both
examples and ensure links, assets, canonical URLs, and sitemap locations use the
same origin and prefix exactly once.

### Metadata, sitemap, and indexing

- Add and configure a compatible sitemap generator in the source build and
  workflow. Document page-level `title`, `description`, social `image`, and
  `sitemap: false` for exclusion. Verify generated absolute URLs resolve to
  real public pages, including under a subpath.
- Inspect the actual rendered head before adding metadata. Reuse the theme's
  SEO tags where emitted; do not generate duplicate titles, canonical, Open
  Graph, or other tags. Audit layouts that bypass the theme separately; for
  example, the UI Builder canvas has its own head and already emits `noindex`.
- Propose a page-level `noindex: true` convention and implement it for each
  applicable layout. Sitemap exclusion and `noindex` are independent: for a
  utility page that needs both, set both. Preserve existing behavior by
  default and let each site choose its public pages. Neither mechanism is
  authentication, removes the page, or guarantees search-engine behavior.
- Document that robots directives must be visible to crawlers and that
  excluding a URL from a sitemap alone does not prevent indexing. Never put
  confidential content into a public Jekyll output.

Example page front matter, once these conventions are implemented:

```yaml
---
title: Contact Example Organization
description: Find out how to contact our team in Example City.
image: /assets/images/contact-social.png
sitemap: false
noindex: true
---
```

### Opt-in launch check

Propose `make seo-check` as a **warning-first**, opt-in check of a freshly
built site. It should report missing or placeholder organization settings,
missing page titles or descriptions, missing social images, localhost canonical
URLs, duplicate titles, broken internal links, broken or off-origin sitemap
entries, and pages marked `noindex` that also appear in the sitemap. Report the
affected path and reason, avoid network
access unless explicitly requested, and document which build/configuration was
checked. Classroom builds must not start failing merely because this check
exists. Define a separate strict mode only if later needed.

### Example business homepage

Provide a small optional `index.md` example with front matter, a specific
heading, plain-language description, and ordinary HTML or Markdown links to
real About, Services, and Contact pages. Ensure links honor `baseurl` when
implemented. Verify that search engines can read the content and follow links
without executing JavaScript. The example is a template, not a replacement for
the existing Portfolio home or an assertion that those pages already exist.

## Suggested sequence and decisions

1. Inventory the current Portfolio repository against Pages and preserve
   existing customizations when planning the Website template. Plan its
   retirement only after a validated Website replacement and a reviewed
   migration for existing users, links, and rollback.
2. Trace the smallest static dependency set for OCS grammar, GameEngine,
   UI Builder, and Game Builder. Build a reproducible Website proof of
   concept and test it with no backend services.
3. Define Business's first real communication journeys and verify their Flask
   and optional Spring dependencies. Create its configuration, homepage,
   README, Makefile entry point, and SEO support; build and inspect both
   custom-domain and GitHub Pages subpath examples.
4. Define Education's scrub and selection policy, then validate the selected
   classroom and communication flows. Feed fixes back into Pages.
5. Implement and test per-update asynchronous derivative construction and
   commits. Decide how the profiles relate to the student kit's
   installer, backend feature catalog, release pins, and runtime switches.
   Establish permissions, conflict handling, upgrade tests, and rollback before
   enabling updates to existing repositories.

Open questions: Which repositories are canonical for each variant? What
upstream strategy supports independently created customer repositories, and
how will backend changes trigger their own workflows? Which business communication journeys are required in the first
Flask-only release? Who owns customer customization, hosting, security, and SEO
sign-off? These decisions should precede enabling automated updates or
migrating the existing Portfolio repository.
