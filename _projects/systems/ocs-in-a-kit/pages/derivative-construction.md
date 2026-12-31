---
layout: post
title: "OCS Derivative Construction and SEO Guide"
description: "How Website, Business and Education derivatives are constructed from Pages, with proposed SEO work."
date: 2026-12-04
permalink: /capstone/ocs-in-a-kit/construction/
hide: true
---

## Construction strategy

This is the detailed technical companion to the
[OCS-in-a-Kit architecture]({{ '/systems/ocs-in-a-kit/architecture/' | relative_url }}):
it expands the architecture's source selection and transfer steps into product
boundaries, dependencies, verification, and proposed organization setup and SEO.
For the transfer and PR procedure, use the
[README runbook](https://github.com/Open-Coding-Society/pages/blob/main/_projects/systems/ocs-in-a-kit/README.md).
The [business guide]({{ '/capstone/ocs-in-a-kit/business-path/' | relative_url }})
provides the client overview and student process details instead. The
[student OCS-in-a-Kit design]({{ '/capstone/ocs-in-a-kit/' | relative_url }})
presents the Capstone project.
**Website**, **Business** and **Education** have local previews, source
staging, and separate manual transfer workflows. All three are trials: shared
content, service configuration, and the journeys they support still need
review before use by an organization.

## Purpose and boundaries

Keep [Pages](https://github.com/Open-Coding-Society/pages) as the primary
development platform. Make reusable improvements there, then construct
maintainable derivative repositories for people and organizations:

| Variant | Audience and purpose | Backend boundary | Intended exclusions |
|---|---|---|---|
| Website | Website platform for a student, individual, nonprofit, or client | Flask; Spring disabled | Courses, Messages, and CS Pathway |
| Business | Organizational application platform for a company or nonprofit | Flask and Spring | Courses and CS Pathway |
| Education | Instructional platform for a computer science classroom or learning community | Flask and Spring | CS Pathway, Onboarding, and school-specific course outlines |

Website: [repository](https://github.com/Open-Coding-Society/website) ·
[published trial](https://open-coding-society.github.io/website/) ·
[transfer workflow](https://github.com/Open-Coding-Society/pages/actions/workflows/website-transfer.yml).
Business: [repository](https://github.com/Open-Coding-Society/business) ·
[published trial](https://open-coding-society.github.io/business/) ·
[transfer workflow](https://github.com/Open-Coding-Society/pages/actions/workflows/business-transfer.yml).
Education: [repository](https://github.com/Open-Coding-Society/education) ·
[transfer workflow](https://github.com/Open-Coding-Society/pages/actions/workflows/education-transfer.yml).

Website's UI Builder saves locally or exports rather than publishing through
Spring. Business enables Profile and Messages, and includes Calendar and Events;
Education enables Courses, Profile, and Messages, and includes Grades, Lesson
Feedback, Help Desk, Classroom Management, Calendar, and Events. Both include
video calls for up to 8 people, which need Spring but no video server: the
browsers send the video to each other. No selection
guarantees that every shared file or integration is suitable for a public site. A feature must not be advertised merely because its link or
editor is present.

Website is the platform name, not the name visitors see. A template can be
branded as John's personal portfolio or as a simple corporate site for AB Corp,
with each owner supplying their own content, identity, and domain. For example,
their separate repositories could be named `github.com/jm1021/website` and
`github.com/abcorp/website`; these are illustrative repository addresses, not
the addresses of the published sites.

## Source-to-site map

Construction selects and prepares **source files**, not just Jekyll's rendered
site. The implemented Website, Business and Education paths use:

```text
Pages repository
  Standard site files:
    _data/, _includes/, _layouts/, _sass/, assets/, ...
    → copy tracked shared files; review them for each product

  Projects:
    _projects/ and _projects/.makeprojects
    → select projects with the website, business or education tag

  Variant-specific files:
    _projects/systems/ocs-in-a-kit/{website,business,education}/
    → supply home, README, configuration and navigation defaults

  Shared staging and sync scripts:
    → assemble a source snapshot and its managed-file manifest
    → apply it to the target checkout, build, and check the site
    → push a review branch; a person reviews and merges the pull request
```

The stager copies tracked files from selected shared directories, tagged projects,
and individual shared dependencies. These directories are not fully pruned and
can contain school-specific or backend-dependent content. Changing the project
list or hiding navigation alone does not remove every unrelated asset.

The tools under
[`_projects/systems/ocs-in-a-kit`](https://github.com/Open-Coding-Society/pages/tree/main/_projects/systems/ocs-in-a-kit)
include `derivative_stage.rb` and `derivative_sync.rb`, shared by all three products.
Separate manual workflows check target access, build the selected sources, and
push review branches. They do not create pull requests or update any `main`
branch. Each derivative's managed-file manifest permits removal only of
previously managed paths no longer supplied; unlisted target files remain.
Website's deployment workflow is supplied by Pages; Business's existing
deployment workflow is maintained in Business, and Education's is maintained in
Education. The
[README](https://github.com/Open-Coding-Society/pages/blob/main/_projects/systems/ocs-in-a-kit/README.md)
documents setup and execution.

Website, Business and Education are shared repositories in the Open Coding Society
organization, distinct from sites an organization later creates and manages.
Pages uses an organization-owned GitHub App installed on each target; Website
requires Contents and Workflows write permissions, while Business and Education
require Contents write. Each workflow requests a target-scoped token and checks its
target's `main` before checkout. The run summary records both revisions;
passing access checks does not guarantee that a later push will succeed.

Run the appropriate workflow manually from Pages Actions after it is available
on the Pages default branch, selecting the stable Pages branch to transfer. A
changed snapshot produces a `pages-sync/` branch for human review and a pull
request; an unchanged snapshot is reported without a branch. Merging and
deployment are separate decisions. The transfer does not copy Pages history
or synchronize the Flask or Spring repositories.

The variant-specific files above are **shared template defaults**. An
organization later creates its own repository from a derivative and customizes
its configuration, homepage, branding, and other content separately. Those
owner files are outside the Pages construction workflow.

Jekyll produces a **deployable site**, not automatically a maintainable source
repository: its `_site/` output alone does not include the source, Makefile, or
README needed to develop the next version. When Pages is stable, any
transfer workflow can be run manually to prepare a review branch. Each
organization separately manages whether and how to bring updates into its own
repository. Publishing Pages does not trigger a derivative transfer.

### Existing starting points

- Pages registers projects in
  [`.makeprojects`](https://github.com/Open-Coding-Society/pages/blob/main/_projects/.makeprojects).
  Its comma-separated `website` tags select the extra projects in the local
  Website preview and the Website trial source set; `dev` alone does not include
  a project in the transfer.
  `business` tags also select the local Business preview and source staging,
  and `education` tags select the local Education preview and source staging.
  Its [Makefile](https://github.com/Open-Coding-Society/pages/blob/main/Makefile)
  distributes registered projects, converts content, and generates Sass imports
  before the Jekyll build. The
  [project registration guide](https://github.com/Open-Coding-Society/pages/blob/main/_projects/REGISTRATION.md)
  explains source and generated-file ownership.
- The existing [Portfolio repository](https://github.com/Open-Coding-Society/portfolio)
  is a separate hand-crafted starting point, not an output of the Website
  construction workflow. Consider retiring it once Website construction is established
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

| Capability | Website | Business | Education | Remaining work |
|---|---|---|---|---|
| OCS Sass grammar, themes, static assets | Shared | Shared | Shared | Review shared assets and preserve licenses. |
| GameEngine and browser games | Gamify and GameBuilder selected | Gamify and GameBuilder selected | Gamify and GameBuilder selected; CS Pathway excluded | Verify game modules, images, and runner dependencies in each artifact. |
| UI Builder | Local storage and export; Spring publishing unavailable | Spring-backed features when configured | Spring-backed features, including course blocks, when configured | Test selected blocks and service dependencies. |
| Pages, navigation, contact links | Website home and About example | Business home and navigation | Education home and navigation | Review content; a working contact form needs a service. |
| Login and microblog | Selected; Flask services apply; no school email check | Selected with Flask and Spring; no school email check | Selected with Flask and Spring; no school email check | Set who is active at sign-up in the kit's own Flask; verify accounts, APIs, storage, and roles. |
| Profile | Account and password only | Selected | Selected | Business and Education get `shared/support.md` as `/support`: it asks the site's admin for a reset. |
| Messages, Calendar, Events, Calls | Not selected | Selected | Selected | Configure and test Spring-dependent features. Test a call on the network people will use: one that blocks direct connections needs a TURN server. |
| Courses, assignments, grading, classroom workflows | Not selected | Not selected | Courses, Blogs, Python, Flask, Java and JavaScript lessons, Lesson Builder, Grades, Lesson Feedback, Help Desk, and Classroom Management selected; school-specific outlines excluded | Review shared content and dependencies as well as navigation. |

For each retained feature, inventory its source, published paths, includes,
layouts, assets, project dependencies, external services, configuration,
licenses, and tests. Include the transitive dependencies or adapt the feature;
do not simply copy its visible page. UI Builder's browser-local mode is not the
same as Spring publishing. Likewise, static JavaScript games are different from
leaderboards or multiplayer services. Verify all features in the actual
variant, not only in Pages.

Website is the broader name chosen for both personal and organizational sites.
A Jekyll build alone does not construct a source repository, and Messages and
Calendar require Spring. Email, storage, AI, and hosting are potential services,
not assumed to be installed or production-ready.

## Construction and remaining verification

The staging and transfer workflows implement the source selection, fresh staging
directory, managed-file tracking, and review-branch process described above.
These criteria guide further work; a successful build does not prove that the
entire derivative is ready for an organization.

1. **Review the selection.** The registry tags select projects and each staged
   manifest records managed files. Continue inventorying published files,
   dependencies, configuration, backend requirements, and exclusions. A
   normal Pages full build publishes all registered projects.
2. **Build in isolation.** Construct into a fresh staging directory, with
   variant-specific project registration and configuration. Do not remove
   files or reset history in an existing derivative. Review generated
   distributions, cached ownership, stale outputs, and permalink collisions;
   filtering a navigation menu does not remove a page from the site.
3. **Separate ownership.** Pages constructs the shared derivative repositories,
   not the independent organization repositories created from their templates.
   The organization owns its `index.md`, README, configuration, branding,
   content, and domain. Each transfer records the Pages revision and target
   head; continue evaluating release versioning and reproducibility.
4. **Supply complete site entry points.** Provide an editable homepage, a
   site-specific README with a launch checklist, a supported Makefile/build
   entry point,    configuration, navigation, and deployment workflow appropriate for each
   derivative. Keep shared build tooling and small variant-specific
   configuration rather than independently maintained copies. Do not replace
   the working Portfolio homepage silently; offer the business example as an
   opt-in starting point.
5. **Scrub before publishing.** Review names, school references, student
   material, images and metadata, example accounts, URLs, credentials, data,
   analytics, external integrations, and third-party licenses. Use safe
   placeholders, not copied secrets or personal data. A static site is public,
   even when its navigation hides a page.
6. **Verify the actual artifact.** Build from a clean checkout, inspect the
   published paths and links, and test the core user journeys and assets.
   Website should be checked with Spring disabled, including intended Flask
   calls and local-only UI Builder behavior. Business should exercise its
   selected Flask and Spring journeys with configured services. Education
   should exercise its courses, submissions, grading, help desk, and
   communication flows with configured services.

`make website`, `make business` and `make education` provide Pages-based local
previews, not isolated derivative builds. Use
`derivative_stage.rb website|business|education NEW_DIRECTORY` for an isolated
source trial; the README gives the commands and transfer steps.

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

Website uses Flask and does not use Spring; Business and Education use both. Setup for
organization-owned sites and services remains to be designed. Credentials must
never be written to public Jekyll files or committed to repositories.

### Operating and updating sites

The customer owns its branding, content, domain, and data; OCS maintains shared
templates, tooling, and upstream improvements. Hosting, backups, support, costs,
security, and service operation belong to whichever party agrees to them; the
customer's service agreement must make that responsibility explicit. GitHub
Pages hosts the rendered site; backend-dependent features also require their
configured services.

The organization is responsible for establishing an upstream connection to its
chosen derivative and choosing when and how to incorporate updates. Its
repository and any conflict resolution are outside the Pages construction
workflow. A repository made from a GitHub template may not share Git history
with the template, so simply adding a remote does not guarantee a normal merge
or pull; document and validate a compatible update strategy rather than
assuming one.

### Manual Website, Business and Education updates

When Pages is stable, run **Prepare Website transfer**, **Prepare Business
transfer** or **Prepare Education transfer** manually from Pages Actions. Each
checks its own target access, builds the selected source snapshot and, if it changed, pushes a review branch.
Open and review a pull request before merging. None copies Pages commit
history, runs on every Pages publication, or modifies organization repositories. The
[system README](https://github.com/Open-Coding-Society/pages/blob/main/_projects/systems/ocs-in-a-kit/README.md)
has the complete procedure and managed-file deletion policy.

Each target has its own deployment workflow, separate from the transfer.
Backend repositories
also need their own versioning strategy; no transfer synchronizes Flask
or Spring.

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

1. Review Website and Business shared content, dependencies, service
   configuration, and actual user journeys. Feed fixes back into Pages.
2. Exercise transfers and deployment separately, including review of managed
   file deletions, upgrade behavior, and rollback.
3. Inventory the Portfolio repository before any retirement or migration;
   preserve existing customizations and plan for links and rollback.
4. Define the organization setup and SEO work above, including both custom
   domains and GitHub Pages subpaths.
5. Review Education's school-content scrub, including shared Pages content and
   which course outlines to supply, then validate its classroom and
   communication flows.

Open questions include how independently created customer repositories adopt
updates, how backend versions are coordinated, and who owns customer
customization, hosting, security, and SEO sign-off.
