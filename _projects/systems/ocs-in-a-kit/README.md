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

These are proposed names, not a claim that the repositories or automation
already exist. People make shared changes in Pages, not directly in the three
derivatives. An organization can create its own repository from a derivative;
that separate repository is owner-managed and is never a construction target.

## One-time setup

These are instructions for an organization administrator, not steps the
current planning script performs. The constructor and workflow described below
must be implemented before the initial integration.

### 1. Create the target repositories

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

### 2. Establish the cross-repository token

The Pages workflow's `GITHUB_TOKEN` cannot write other repositories. Instead:

1. In the organization settings, open **Developer settings > Registered
   GitHub Apps** or https://github.com/organizations/Open-Coding-Society/settings/apps
   then click **New GitHub App**. Register a uniquely named
   private app, for example
   `OCS Derivative Builder`, using the Pages repository URL as its homepage.
   Select **Only on this account** and turn off the webhook: the Pages workflow,
   not an app webhook, starts construction.
   Organization owners can register apps without enabling a separate setting.
   If **Registered GitHub Apps** is missing, verify you opened the
   organization's settings (profile menu > **Your organizations** >
   **Open-Coding-Society** > **Settings**), not your personal settings. See GitHub's
   [app registration instructions](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app).
   **OAuth Apps** are a different integration and cannot be used for this
   workflow.
2. In the GitHub App's settings, open **Permissions & events**. Under
   **Repository permissions**, grant **Contents: Read and write**.
   Grant **Workflows: Read and write** only if the constructor will create or
   change files under `.github/workflows/` in the derivatives, such as their
   own Pages deployment workflow. This is an implementation decision: the
   constructor is not implemented yet, so confirm whether it will generate
   those files before enabling writes. Otherwise, leave this permission off.
   This app does not need repository administration or permission to create
   repositories.
3. Generate a private key in the app settings. In the **Pages** repository,
   open **Settings > Secrets and variables > Actions** and add the app's
   **Client ID** as a repository variable `DERIVATIVE_APP_CLIENT_ID` and the
   entire private key as a repository secret `DERIVATIVE_APP_PRIVATE_KEY`.
   The client ID is not the app ID. Keep the key out of source, logs, artifacts,
   and generated repositories; rotate it if exposed.
4. In the app settings, choose **Install App**, install it on
   `Open-Coding-Society`, and select **Only select repositories**: `website`,
   `business`, and `education`. An organization owner may need to approve the
   installation or later permission changes.
5. **Before enabling automatic writes** (this is not required for initial
   setup), configure a branch ruleset or protection for `main` in each
   derivative repository (`website`, `business`, and `education`) so only the
   authorized app can bypass restrictions for generated commits. Keep normal
   contributors from directly changing the branch. Verify the app's bypass
   works with the organization's rules before enabling automatic writes.

The planned Pages job will use
[`actions/create-github-app-token`](https://github.com/actions/create-github-app-token)
with the client ID and private key to request a short-lived installation
token, specifying `Open-Coding-Society` as owner and only the target repository
for that job. It uses that token for the derivative checkout and push; it does
not save the token in a repository or print it. Tokens expire, so long-running
jobs must obtain a fresh one when needed. See GitHub's
[app authentication guide](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/making-authenticated-api-requests-with-a-github-app-in-a-github-actions-workflow).

### 3. First integration and initialization

Start with `website`; repeat for `business` and `education` only when their
constructors and checks are ready:

Before the preview is ready, the manually dispatched **Website integration
access check** workflow can confirm that the app can read `website` and record
the current Pages revision and Website `main` head in its run summary. It
requests a read-only token and does not construct files or change either
repository. The workflow must be available on the Pages default branch before
it can be run from GitHub Actions. If `DERIVATIVE_APP_CLIENT_ID` is not set as
an Actions variable, enter the app's Client ID in the optional `client_id`
field when dispatching the workflow. The private key must still be configured
as the `DERIVATIVE_APP_PRIVATE_KEY` Actions secret.

1. Implement the constructor and a manually dispatched, non-writing preview
   job in Pages. Record the exact Pages commit, construction version, target
   repository, and target branch head. Construct a clean Website source tree,
   run its project build, Jekyll and Website checks, and retain the generated
   source and reports as a review artifact. The current `website_plan.rb` is
   not that constructor and cannot perform this step.
2. Review the artifact, file additions and removals, replacement configuration,
   SEO defaults, licenses, and absence of education or backend functionality.
   Verify that the destination contains only the approved initial placeholder.
   Do not include an organization's private content or credentials.
3. Once approved, run a separate, explicitly authorized initialization job.
   It must apply the exact reviewed artifact (or verify an identical rebuild
   from the recorded inputs), confirm the target branch still has the recorded
   head, and create a normal bot commit on `main` replacing the placeholder.
   Stop if the target or inputs changed; never force-push. Record the Pages
   revision and construction version in the commit and durable reconciliation
   state. Check that the generated repository can build from a clean checkout.
4. Enable and verify the derivative's deployment separately if desired. Confirm
   Actions can trigger from the app's commit, and check its build and deployed
   site. Then enable the per-push Pages workflow, confirm a subsequent update
   or no-op is reported, and monitor failures. If initialization fails, fix
   the cause in Pages and repeat the preview and approval; do not manually edit
   the derivative.

## Proposed Pages-to-derivative workflow

Run asynchronously on each push to the Pages `main` branch, independently of the
existing Pages deployment. A pull request to Pages can validate construction,
but must not update derivative repositories. A manually dispatched retry may
reconcile the current `main` revision. There is no scheduled job.

1. **Record the input.** Identify the exact Pages commit and the prior
   successfully reconciled commit for each derivative. Build from the recorded
   commit, not an unpinned checkout.
2. **Select the affected products.** Initially, rebuild all three for every
   Pages update. This is the safe baseline while dependency mappings are
   incomplete. Later, a versioned Pages-owned manifest can map source paths,
   projects, shared assets, build tools, templates, and their transitive
   dependencies to derivatives. Compare changes since each derivative's last
   successful reconciliation, including additions, removals, and renames.
   Unknown paths, changed construction rules, missing state, or an unresolvable
   history comparison must conservatively trigger all affected builds; when
   the impact is unknown, build all three. Test this mapping before relying
   on it to skip work.
3. **Construct and verify.** For each selected derivative, assemble a complete
   source tree in isolation using its manifest and replacement files. Run its
   project build, Jekyll, exclusion checks, and product-specific tests. Check
   Website for unintended backend calls. A failure is reported for that
   derivative and must not publish its output; other derivatives may proceed.
4. **Apply the result.** Compare the staged source tree with the current
   derivative branch, including files removed from the manifest. If unchanged,
   record a successful no-op. Otherwise commit the validated source changes
   with the Pages revision and construction version recorded. Do not copy
   Jekyll's `_site/` in place of the maintainable source tree.
5. **Report and reconcile.** Record the last successfully reconciled Pages
   revision per derivative, including no-ops, in durable automation state.
   Failed products retain their previous successful revision so a later run
   includes missed changes. Serialize updates per derivative and check for a
   newer Pages revision before publishing: an older run must not overwrite a
   newer result. Reconcile to the latest revision after queued or missed
   events, and report failures, retries, and no-ops.

The exact manifests, state storage, construction commands, and workflow are
not implemented. They must be designed and tested before enabling writes.

### GitHub Actions workflow and Ruby scripts

The existing Pages workflow,
[`jekyll-gh-pages.yml`](../../../.github/workflows/jekyll-gh-pages.yml), builds
and deploys the **Pages site**. It does not construct or update the derivative
repositories, and it should continue to run independently.

The proposed addition is `.github/workflows/construct-derivatives.yml` in
**Pages**. This file does not exist yet. It would start on a Pages `main` push
or a manual dispatch, and coordinate separate Website, Business, and Education
jobs:

1. Check out the selected Pages commit.
2. Call the appropriate Ruby **constructor** under this project to assemble
   that derivative's source tree in a staging directory.
3. Run the staged project's build and Jekyll, then its exclusion and feature
   checks. The output is a checked source tree and reports, not a replacement
   of source with `_site/`.
4. For an approved initialization or subsequent update, obtain the GitHub App
   token and commit the checked source to the matching OCS derivative. A
   preview must stop before this step. Report a no-op or failure as appropriate.

The current [`website_plan.rb`](scripts/website_plan.rb) only prints a
read-only list of proposed work. Calling it from Actions would **not** create
the Website source tree or run Jekyll. The next implementation would add a
Website constructor alongside it, define its inputs and safe staging behavior,
and have the new workflow call that constructor. Business and Education need
their own construction rules too. The planning script can remain a reference;
it is not a substitute for the constructor or its tests.

The derivative repositories may also contain their own deployment workflows,
generated as part of their source trees. Those workflows build and deploy their
own sites after a derivative update; they do not construct the derivative from
Pages. Organization-owned repositories remain separate from both workflows.

### Direct update or pull request?

**Recommendation: direct bot commits after validation.** Since the derivative
repositories are generated and humans do not edit them, a separate pull request
for every update would add a second approval queue without adding a source of
changes. Review happens on Pages; the automation validates the staged result
before committing it to each derivative's default branch. Each repository
retains ordinary Git history for audit and rollback. Its deployment workflow
can run after the bot's commit; verify the chosen GitHub App event behavior and
branch rules during setup.

An automated pull request remains an option if a repository needs an explicit
release gate, but is not the proposed default. If a target contains unexpected
manual changes or its branch changes during an update, stop and report the
conflict rather than force-pushing or silently overwriting it. Credentials must
be limited to the required repositories and never written into generated files.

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

Before adding construction, decide the file and project selections, trace the
local UI Builder and GameBuilder dependencies, and design Website-specific
configuration, homepage, README, Makefile, and deployment workflow. Build and
test a staged source tree separately; never use an organization-owned
repository as the construction destination.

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
bundle exec ruby scripts/test_system_project_distribution.rb
```
