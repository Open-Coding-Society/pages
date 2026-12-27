---
layout: post
title: OCS-in-a-Kit Architecture
description: Organization, source selection, and transfer architecture for Website, Business and Education derivatives.
categories: [Systems]
permalink: /systems/ocs-in-a-kit/architecture/
show_reading_time: false
---

## View and data source

OCS-in-a-Kit constructs derivative **source repositories** from
[Pages](https://github.com/Open-Coding-Society/pages), not just Jekyll's
rendered `_site/`. Website, Business and Education use shared staging and sync
scripts with separate manual transfer workflows.
The [Capstone catalog]({{ '/systems/capstone/architecture/' | relative_url }})
describes the student project; the kit system owns the construction tools.

### 1. Select the sources

```mermaid
flowchart LR
  core["Pages shared core"] --> stage["Stage source"]
  registry["Project registry and tags"] --> projects["Selected projects"]
  projects --> stage
  defaults["Website, Business or Education defaults"] --> stage
  stage --> snapshot["Source snapshot and managed-file manifest"]
```

The [source-to-site details]({{ '/capstone/ocs-in-a-kit/construction/#source-to-site-map' | relative_url }})
explain these inputs and their boundaries.

### 2. Transfer and review

```mermaid
flowchart LR
  access["Check target access"] --> sync["Sync staged sources"]
  sync --> build["Build and verify"]
  build --> branch["Push review branch"]
  branch --> review["Open and review PR"]
  review --> merge["Merge to derivative"]
  merge --> deploy["Derivative deployment"]
```

The transfer prepares a branch; people review and merge the PR. Deployment is
separate. For the actual steps, use the
[README runbook](https://github.com/Open-Coding-Society/pages/blob/main/_projects/systems/ocs-in-a-kit/README.md).
The [construction guide]({{ '/capstone/ocs-in-a-kit/construction/' | relative_url }})
provides the detailed technical context and proposed follow-on work. For a
client-facing overview and student appendix, see the
[business guide]({{ '/capstone/ocs-in-a-kit/business-path/' | relative_url }}).

## Organization and repositories

| Repository | Role |
| --- | --- |
| [Open-Coding-Society/pages](https://github.com/Open-Coding-Society/pages) | Primary development source, selection rules, scripts, and transfer workflows |
| [Open-Coding-Society/website](https://github.com/Open-Coding-Society/website) | Website derivative; Flask, with Spring disabled. [Published trial](https://open-coding-society.github.io/website/) · [Transfer](https://github.com/Open-Coding-Society/pages/actions/workflows/website-transfer.yml) |
| [Open-Coding-Society/business](https://github.com/Open-Coding-Society/business) | Business derivative; Flask and Spring, with Courses disabled. [Published trial](https://open-coding-society.github.io/business/) · [Transfer](https://github.com/Open-Coding-Society/pages/actions/workflows/business-transfer.yml) |
| [Open-Coding-Society/education](https://github.com/Open-Coding-Society/education) | Education derivative; Flask and Spring, with Courses enabled. [Transfer](https://github.com/Open-Coding-Society/pages/actions/workflows/education-transfer.yml) |

These are shared OCS repositories, not customer-owned sites. An organization
may create and manage its own repository from a derivative; Pages transfers do
not update it. Its update strategy, content, domain, and service operation are
separate decisions. Website, Business and Education are trials: shared content, service
configuration, and user journeys need review before release.

The current workflows require each target's default branch to be `main`.
Protect it as appropriate: the app pushes a separate review branch and does not
need to bypass `main` protection. Enable GitHub's **Template repository** option
only when a derivative is ready for owners to use. Pages deployment is a
separate target-repository configuration.

### GitHub App and credentials

The Pages workflow's `GITHUB_TOKEN` cannot write other repositories. Transfers
use an organization-owned GitHub App, installed on the selected Website,
Business and Education repositories. In
[organization settings > Developer settings > Registered GitHub Apps](https://github.com/organizations/Open-Coding-Society/settings/apps),
reuse the existing app; **OAuth Apps** are a different integration. For a new
app, select installation on this account only, disable its webhook, and use
the Pages repository as its homepage.

| Repository permission | Purpose |
| --- | --- |
| Contents: read and write | Required for every transfer branch |
| Workflows: read and write | Required for Website because Pages supplies its deployment workflow |

Repository administration and creation permissions are not required. An
organization owner may need to approve installation or permission changes.
In Pages **Settings > Secrets and variables > Actions**, configure:

| Location | Name | Value |
| --- | --- | --- |
| Repository variable | `DERIVATIVE_APP_CLIENT_ID` | App **Client ID**, not App ID |
| Repository secret | `DERIVATIVE_APP_PRIVATE_KEY` | Complete generated `.pem` private key |

Keep the key out of source, logs, artifacts, and generated repositories; rotate
it if exposed. Each workflow requests a short-lived token scoped to its target
and checks repository access and the `main` head before checkout. The summary
records the Pages revision and target head. Token creation and read checks do
not guarantee a later push will succeed; branch policies may still reject it.

## Project selection

[`_projects/.makeprojects`](https://github.com/Open-Coding-Society/pages/blob/main/_projects/.makeprojects)
is the basis for derivative project selection. Each registered project may
have comma-separated tags such as `dev,website,business,education`. The stager
matches `website`, `business` or `education` **exactly**, independent of order: `dev` alone does
not select a project for transfer. The stager copies tracked files for the
selected project directories, fails if a selected project has no tracked
files, and writes a filtered registry into the staged repository. Its normal
project build then publishes the selected projects' assets and generates Sass
imports. Project dependencies still require explicit review.

Website selects, among others, About, Gamify, Login, Profile, Topics, GameBuilder, and
UI Builder. It excludes Courses, Messages, and CS Pathway, and UI Builder uses
local storage or export rather than Spring publishing. Business selects
Profile, Login, Microblog, Messages, Calendar, Events, Calls, Topics,
GameBuilder, and UI Builder; Courses and CS Pathway are excluded. Calls remain
disabled until both site and Spring are configured with a Galene server.
Education selects Courses, Blogs, the Python, Flask, Java and JavaScript lessons,
Lesson Builder, Grades, Lesson Feedback, Help Desk, Classroom Management,
Calendar, Events, Messages, Microblog, Profile, Login, Topics, GameBuilder,
Gamify and UI Builder, with Courses enabled; CS Pathway, Onboarding, Calls and
the school-specific CSA, CS112 and CS113 outlines are excluded.
The registry, not these examples, is the source of truth.
See the construction guide's
[feature and dependency map]({{ '/capstone/ocs-in-a-kit/construction/#feature-and-dependency-map' | relative_url }})
for the detailed comparison and remaining verification.

## Staging shared and project sources

[`derivative_stage.rb`](https://github.com/Open-Coding-Society/pages/blob/main/_projects/systems/ocs-in-a-kit/scripts/derivative_stage.rb)
accepts `website`, `business` or `education` and a new directory outside the Pages checkout.
It assembles:

- **Shared core**, outside project-tag selection: tracked files from `_data/`,
  `_includes/`, `_layouts/`, `_sass/`, `_themes/`, `assets/`, `images/`,
  `scripts/`, `_projects/_template/`, and root build/configuration inputs
  listed in the script. It also includes tracked category-level
  `_projects/*/_includes/`. These are broadly copied, not individually pruned
  for the derivative; review school content, images, integrations, and licenses.
- **Selected projects:** tracked files under each matching `_projects/` path,
  plus the filtered `.makeprojects`. Root posts and notebooks are not copied as
  a general source set.
- **Explicit shared dependencies:** selected Blogs layouts, includes,
  JavaScript and Sass, and the Courses reader redirect are copied individually
  even though those projects are not selected. Imports for omitted optional
  projects are removed from the staged Sass entry point.
- **Derivative defaults:** `website/`, `business/` or `education/` supplies the home,
  README, and preview configuration. The stager derives `_config.yml` from
  Pages and every setting in the kit's `_config.preview.yml` (see the README's
  Kit settings), with the appropriate repository,
  base path, features, and navigation. Website additionally supplies its About
  example and deployment workflow. Business's and Education's deployment
  workflows stay in their repositories and are not supplied by the stager.

The shared core is **outside project selection**, but copied files are not
unmanaged by transfer: every supplied path is recorded in
`.website-managed-files.json`, `.business-managed-files.json` or
`.education-managed-files.json`, including
the manifest itself. New files must be tracked in Git to be selected by the
stager. In GitHub Actions the checkout supplies the chosen Pages revision;
local staging reads the tracked paths' working-tree contents.

## Sync, validation, and deployment

[`derivative_sync.rb`](https://github.com/Open-Coding-Society/pages/blob/main/_projects/systems/ocs-in-a-kit/scripts/derivative_sync.rb)
validates both manifests, source files, paths, and symlinks before updating a
separate Git checkout. Incoming files replace matching target paths, even if a
path was not previously managed. Files listed in the old manifest but absent
from the new one are removed; other target-only files are left untouched.
The manifests are derivative-specific, so Business's and Education's deployment
workflows remain outside their managed sets. Never assume a shared core directory is safe from
replacement merely because it is not an `_projects/` directory.

The [Website transfer](https://github.com/Open-Coding-Society/pages/blob/main/.github/workflows/website-transfer.yml),
[Business transfer](https://github.com/Open-Coding-Society/pages/blob/main/.github/workflows/business-transfer.yml)
and [Education transfer](https://github.com/Open-Coding-Society/pages/blob/main/.github/workflows/education-transfer.yml)
each check access, check out their target's `main`, stage and sync, install
build dependencies, build the selected projects and Jekyll site, and check
specific output files and configuration. If there are changes, the workflow
pushes a new `pages-sync/` branch; otherwise it reports a no-op. It neither
creates a PR nor updates `main`, and transfers a source snapshot rather than
Pages commit history. It does not update Flask or Spring repositories.

Website's deployment workflow is supplied by Pages; Business's and
Education's are maintained in their repositories. All operate separately from the transfer and depend on the target
repository's Actions and Pages settings. A successful build or transfer is not
proof that all backend integrations or user journeys are production-ready.
The [construction and verification criteria]({{ '/capstone/ocs-in-a-kit/construction/#construction-and-remaining-verification' | relative_url }})
describe the remaining review.

## Local previews and published guides

`make website`, `make business` and `make education` use Pages' development server and normal
dev projects plus the relevant tagged projects. The shared
`plugins/derivative_preview.rb` replaces the Pages home with the selected
preview home; Website also uses the About example. These are not isolated
derivatives and do not update GitHub. Direct staging produces an isolated source
trial without transferring it.

The guides and roadmap SVGs belong to the kit system; the
[business guide]({{ '/capstone/ocs-in-a-kit/business-path/' | relative_url }})
presents the client journey. The Capstone project post belongs to Capstone.
Both systems are excluded from default dev projects, though their architecture
docs are published by `build-system-docs`. To publish the guides and Capstone
locally, use:

```sh
make dev systems/ocs-in-a-kit systems/capstone
```

Previously generated copies can otherwise be stale. Shared-source pruning,
organization-owned update methods, backend versioning, Education's
school-content scrub, and SEO remain work for later review.
