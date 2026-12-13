# OCS in a Kit construction

See [OCS-in-a-Kit architecture](docs/ARCHITECTURE.md) for the system's
proposed products, ownership boundaries, and current status.

This project is the starting place for tools that will construct Website,
Business, and Education derivatives from Pages. The
[construction guide](https://pages.opencodingsociety.com/capstone/ocs-in-a-kit/construction/)
describes their intended boundaries and the separate organization setup.
The [business guide](https://pages.opencodingsociety.com/capstone/ocs-in-a-kit/business-path/)
describes the client journey. Edit these guides in `pages/` and their roadmap
SVGs in `_includes/`; the standard project build publishes them under
`navigation/projects/ocs-in-a-kit/` and `_includes/projects/ocs-in-a-kit/`.
Their public permalinks remain under `/capstone/ocs-in-a-kit/`, while the
Capstone project post is in `../capstone/posts/OCS-in-a-Kit/`.

## Repositories and ownership

The proposed Open Coding Society repositories are:

| Repository | Purpose | Who changes its source? |
|---|---|---|
| `Open-Coding-Society/pages` | Primary development platform and construction rules | People through the normal Pages development process |
| `Open-Coding-Society/website` | Static website template | Pages construction automation only |
| `Open-Coding-Society/business` | Organizational application template | Pages construction automation only |
| `Open-Coding-Society/education` | Instructional platform template | Pages construction automation only |

Website has a transfer path; Business has a local preview and staging trial.
Education remains a proposal.
An organization can create its own repository from a derivative; that separate
repository is owner-managed and is never a construction target.

## One-time setup

These are instructions for an organization administrator. The Website transfer
workflow creates a review branch, not a direct update to `main`.

### Before you begin: Create the target repositories

1. In GitHub, use **New repository**, select the `Open-Coding-Society` owner,
   and create `website`, `business`, and `education` separately. Choose
   visibility deliberately and confirm the names are available; do not take
   over an existing repository.
2. Initialize each with a README to create its first commit, and confirm its
   default branch is `main`. This GitHub-created placeholder is the only
   initial content the first generated commit is expected to replace. If a
   repository already contains other work, stop and agree on a migration
   rather than overwriting it.
3. In each repository's **Settings > General**, enable **Template repository**
   when it is ready for owners to use. Configure GitHub Pages deployment only
   when a validated derivative and deployment workflow are ready. Keep
   Actions and deployment disabled or gated until initial review is complete.

See GitHub's [repository creation instructions](https://docs.github.com/en/repositories/creating-and-managing-repositories/creating-a-new-repository).
These three repositories are shared OCS templates, not a customer's site.

### 1. Create the app in the organization

The Pages workflow's `GITHUB_TOKEN` cannot write other repositories, so the
planned integration uses an organization-owned GitHub App.

Open [Open-Coding-Society > Settings > Developer settings > Registered GitHub
Apps](https://github.com/organizations/Open-Coding-Society/settings/apps), then
click **New GitHub App**. **OAuth Apps** are a different integration.

| Location | Setting | Value |
|---|---|---|
| App registration | GitHub App name | A globally unique name, for example `OCS Derivative Builder` |
| App registration | Homepage URL | `https://github.com/Open-Coding-Society/pages` |
| App registration | Webhook Active | Off |
| App registration | Where can this app be installed? | **Only on this account** |
| App settings > Permissions & events > Repository permissions | Contents | **Read and write** for the planned constructor |
| App settings > Permissions & events > Repository permissions | Workflows | **Read and write**, because Website's transfer includes its deployment workflow |
| App settings > Install App | Repositories | Install on `Open-Coding-Society`, selecting `website`; add `business` and `education` when ready |

Leave unrelated permissions off. Repository administration and repository
creation permissions are not needed. An organization owner may need to approve
the installation or later permission changes. See GitHub's
[app registration instructions](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app).

### 2. Set the Pages workflow variable and secret

On the app's **General** page, copy its **Client ID** (not its App ID).
Under **Private keys**, click **Generate a private key** to download a `.pem`
file. In the **Pages repository**, open **Settings > Secrets and variables >
Actions** and add these two separate entries:

| Location | Key | Value |
|---|---|---|
| [Variables > Repository variables](https://github.com/Open-Coding-Society/pages/settings/variables/actions) | `DERIVATIVE_APP_CLIENT_ID` | The app's Client ID |
| [Secrets > Repository secrets](https://github.com/Open-Coding-Society/pages/settings/secrets/actions) | `DERIVATIVE_APP_PRIVATE_KEY` | The entire downloaded `.pem` file, including its BEGIN and END lines |

The Client ID must be in **Variables** for the workflow to read it; a secret
with the same name is not a substitute. GitHub does not display saved secret
values. Keep the private key out of source, logs, artifacts, and generated
repositories; rotate it if exposed.

### 3. Run the access-check workflow

The check is already implemented in
[`website-integration-check.yml`](../../../.github/workflows/website-integration-check.yml);
there is no need to create it again. Once it is on the Pages default branch:

1. Open [Website integration access check](https://github.com/Open-Coding-Society/pages/actions/workflows/website-integration-check.yml).
2. Select **Run workflow**, choose `main`, and select **Run workflow** again.
   A push does not start this check automatically.
3. Open the run summary. A successful check confirms app authentication and
   read access to `website` and records both the Pages revision and Website
   `main` head. It does not test write access, build a preview, or modify
   either repository.

Protect Website `main` as appropriate for review. The transfer app writes a
separate branch; it does not need to bypass protection on `main`.

The Pages job uses
[`actions/create-github-app-token`](https://github.com/actions/create-github-app-token)
with the client ID and private key to request a short-lived installation
token, specifying `Open-Coding-Society` as owner and only the target repository
for that job. It uses that token for the derivative checkout and push; it does
not save the token in a repository or print it. Tokens expire, so long-running
jobs must obtain a fresh one when needed. See GitHub's
[app authentication guide](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/making-authenticated-api-requests-with-a-github-app-in-a-github-actions-workflow).

### 4. Transfer a stable Pages revision to Website

Run this when Pages is ready for a Website update. It does **not** run when
Pages is published or on a schedule. Business and Education need separate
construction rules.

1. Commit and push the Pages changes, including
   [`website-transfer.yml`](../../../.github/workflows/website-transfer.yml).
   The workflow must exist on Pages' default branch before it can be run
   manually. The app must have the **Contents** and **Workflows** write
   permissions above; the read-only access check does not verify them.
2. Open [Prepare Website transfer](https://github.com/Open-Coding-Society/pages/actions/workflows/website-transfer.yml),
   select **Run workflow**, choose the stable Pages branch, then select
   **Run workflow** again.
3. Open the run summary. The job checks out that Pages revision and Website
   `main`, stages the selected sources, builds and checks the Website, and
   pushes a new `pages-sync/` review branch. If staging or the build fails,
   no review branch is pushed; inspect the failed step. If nothing changed,
   the summary reports a no-op instead of creating a branch.
4. Open the branch link in the summary, choose **Compare & pull request**,
   and review the additions, changes and deletions against Website `main`.
   The workflow does not create the pull request or push to `main`; merging
   and deploying are separate decisions.

Each run transfers the selected source **snapshot** at the chosen revision,
including accumulated net changes since the last transfer. It does not copy
individual Pages commits or Git history. Only `website`-tagged projects and
the shared source directories determine what is supplied.

The transfer overwrites matching files and removes only files recorded in the
previous `.website-managed-files.json` that are no longer supplied. Other
Website-only files remain. The initial Website README is intentionally replaced.
The trial includes school-oriented content, backend integrations and personal
About example text and photos; review those before public release. Configure
Website's GitHub Pages source as Actions separately when ready to deploy.

## GitHub Actions workflow and Ruby scripts

The existing Pages workflow,
[`jekyll-gh-pages.yml`](../../../.github/workflows/jekyll-gh-pages.yml), builds
and deploys the **Pages site**. It does not construct or update the derivative
repositories, and it should continue to run independently.

[`website_plan.rb`](scripts/website_plan.rb) remains a read-only proposal.
The Website workflow instead runs `website_stage.rb` and `website_sync.rb`;
Business has a local staging trial but needs a transfer workflow; Education
still needs construction rules.

The derivative repositories may also contain their own deployment workflows,
generated as part of their source trees. Those workflows build and deploy their
own sites after a derivative update; they do not construct the derivative from
Pages. Organization-owned repositories remain separate from both workflows.

### Direct update or pull request?

The current Website workflow pushes a review branch, not a direct update.
Matching source files are replaced, but Website-only files outside the prior
managed-file list are retained. GitHub reviews and merges the branch against
the current target; the workflow never force-pushes. Credentials must be
limited to the required repositories and never written into generated files.

## Local Website preview

Run `make website` from the Pages root. It runs `make dev` with Gamify, About,
OCS-in-a-Kit, GameBuilder and UI Builder included alongside the normal dev
projects. Gamify, About and the builders are selected by `website` tags in
`_projects/.makeprojects`; OCS-in-a-Kit is added to support the preview.
The preview menu shows Index, Topics (when published), About and Login; its
home has GameBuilder and UI Builder cards. The Website home and About example
replace the Pages home for this preview; `make dev` retains the normal Pages home. Changes
use the existing dev watchers, and `make stop` stops the server.

This is a Pages-based preview, not the isolated Website derivative: other Pages
content and backend integrations remain present. Website uses `spring: false`, disables course and Messages navigation and the UI
Builder's corresponding blocks, including on existing pages; their saved data is
retained. UI Builder pages save locally or export as files rather than publishing
through Spring. The preview does not update GitHub.

## Website source staging

To collect the first set of Website sources locally, choose a **new** directory
outside the Pages checkout whose parent already exists:

```sh
ruby _projects/systems/ocs-in-a-kit/scripts/website_stage.rb /tmp/ocs-website-sources
```

The script refuses an existing destination. It copies tracked shared source
directories and only the projects explicitly tagged `website`. It does not
include Courses, Messages, CS Pathway, or the OCS-in-a-Kit preview helper. It
supplies Website's home, About example, config, README and
deployment workflow; it does not copy root posts or notebooks, contact GitHub,
or change the Website repository. It records transferred paths in
`.website-managed-files.json`. GameBuilder's documentation catalog and Topics'
legacy redirects use a few shared Blogs and Courses source files, copied as
individual managed files without transferring those projects.

The shared directories are not yet pruned. Website uses Flask, not Spring. Build and
review the result before publication, including the personal About text and photos.

## Business preview and staging

`make business` uses the normal Pages dev server and watchers, adding the projects
tagged `business`. Its Business hub enables Spring, Messages and Profile but not
Courses. Events uses Microblog for discussion. Calls are included but remain off
until configured in both the site and Spring with a Galene server.
Profile omits High school, Student ID and class enrollment when Courses is disabled;
existing school data is left unchanged.

To stage an isolated Business trial without transferring or publishing it:

```sh
ruby _projects/systems/ocs-in-a-kit/scripts/derivative_stage.rb business /tmp/ocs-business-sources
```

The shared stager also powers `website_stage.rb`; the two preview configuration
files define their respective backend and navigation settings. Business records its
own `.business-managed-files.json` and has no transfer or deployment workflow yet.
Review its contents and backend configuration before using it.

## Website plan

From the Pages repository root:

```sh
ruby _projects/systems/ocs-in-a-kit/scripts/website_plan.rb
```

This Ruby script prints a **read-only proposal** for the Jekyll source tree.
It does not inspect or verify the listed files, select an approved manifest,
copy or change files, invoke Jekyll, or create a repository. It rejects arguments
because construction and build options do not exist yet. In particular,
`spring: false` alone does not make the current site backend-free.

Continue reviewing dependencies, Website-specific configuration and pruning
before treating the trial as a finished kit.

The project is registered without `:dev` to keep the default development build
small. A full build publishes the guides and SVGs; to include them in a dev
build, run `make dev systems/ocs-in-a-kit`. On a fresh checkout, the guide URLs
are unavailable until the project is built. Previously published copies may
remain in an existing checkout, but can be stale. The dev project watcher
still rebuilds any registered project when its files change, even without
`:dev`. Its scripts and tests remain project source; the shared project build
does not publish them as site pages.

## Tests

```sh
ruby _projects/systems/ocs-in-a-kit/tests/website_plan_test.rb
ruby _projects/systems/ocs-in-a-kit/tests/website_access_check_test.rb
ruby _projects/systems/ocs-in-a-kit/tests/website_stage_test.rb
ruby _projects/systems/ocs-in-a-kit/tests/website_sync_test.rb
bundle exec ruby _projects/systems/ocs-in-a-kit/tests/website_preview_test.rb
bundle exec ruby scripts/test_system_project_distribution.rb
```
