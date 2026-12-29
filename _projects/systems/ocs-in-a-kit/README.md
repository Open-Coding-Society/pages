# OCS-in-a-Kit transfer runbook

Use this runbook for the **technical workflow** of transferring content from
Pages to the Website, Business or Education derivative, then reviewing and
processing the PR in that repository.

## Documentation map

| Document | Purpose |
| --- | --- |
| [README](README.md) | Run a transfer and process the resulting derivative PR. |
| [Architecture](docs/ARCHITECTURE.md) | Follow the high-level organization, source selection, and transfer steps. |
| [Derivative construction](pages/derivative-construction.md) | Explore the detailed product boundaries, dependencies, verification, and proposed setup and SEO work behind the architecture. |
| [Business consulting](pages/business-consulting.md) | Use the SVG overview for client conversations and its linked appendix for student process details. |

The [architecture](https://pages.opencodingsociety.com/systems/ocs-in-a-kit/architecture/),
[construction guide](https://pages.opencodingsociety.com/capstone/ocs-in-a-kit/construction/),
and [business guide](https://pages.opencodingsociety.com/capstone/ocs-in-a-kit/business-path/)
are also published on the site.

## Derivative links

| Derivative | Repository | Published trial | Transfer |
| --- | --- | --- | --- |
| Website | [Source](https://github.com/Open-Coding-Society/website) | [Website](https://open-coding-society.github.io/website/) | [Prepare Website transfer](https://github.com/Open-Coding-Society/pages/actions/workflows/website-transfer.yml) |
| Business | [Source](https://github.com/Open-Coding-Society/business) | [Business](https://open-coding-society.github.io/business/) | [Prepare Business transfer](https://github.com/Open-Coding-Society/pages/actions/workflows/business-transfer.yml) |
| Education | [Source](https://github.com/Open-Coding-Society/education) | [Education](https://open-coding-society.github.io/education/) (after its first deployment) | [Prepare Education transfer](https://github.com/Open-Coding-Society/pages/actions/workflows/education-transfer.yml) |

## Before a transfer

1. Make and review changes in Pages. Commit and push the stable revision to a
   Pages branch. The transfer uses that revision's source snapshot, not its
   individual commit history.
2. Ensure the intended transfer workflow exists on the Pages default branch.
   The workflow also needs to be present in the selected branch.
3. Confirm the GitHub App is installed on the intended target and its Pages
   variable and secret are configured as described in the architecture.
   Website needs Contents and Workflows write permissions; Business and
   Education need Contents write. Each target must have `main` as its default
   branch.
4. Review the intended derivative selection in
   [`_projects/.makeprojects`](../../.makeprojects), shared files, and
   derivative defaults. Website uses Flask without Spring; Business uses
   Flask and Spring, with Courses disabled; Education uses Flask and Spring,
   with Courses enabled. Shared content and integrations still need review.

## Kit settings

Each kit turns features on or off in its own `<kit>/_config.preview.yml`. `make <kit>`
loads it after Pages' `_config.yml`, and staging copies every setting in it except `minima`
(the navigation) and `<kit>_preview` into the kit's `_config.yml`.

| Setting | Website | Business | Education | When `false` |
| --- | --- | --- | --- | --- |
| `spring` | `false` | `true` | `true` | Flask only, single login |
| `courses_enabled` | `false` | `false` | `true` | No course navigation; sign-up and Profile leave out student ID, high school and classes |
| `messages_enabled` | `false` | `true` | `true` | No Messages bell or blocks |
| `profile_enabled` | `true` | `true` | `true` | Login goes to the home page, and the account menu has no Profile |
| `personas_enabled` | `false` | `true` | `true` | Profile leaves out Persona and Skill check-in |
| `calls.enabled` | from Pages | from Pages | `false` | Help Desk and Messages offer no calls |
| `school_verification_enabled` | `false` | `false` | `false` | Sign-up doesn't ask for a school email with Google. Only Pages does |

Staging stops if a kit leaves one of these out. Website also sets `ocs_ai_url: false`, so its
Profile has no OCS AI card. The kit's Flask decides whether a new account works at once or
waits for an admin: see the [Login README](../login/README.md#school-email-check).

## Run a transfer in Pages

1. Open the appropriate manual workflow:
   - [Prepare Website transfer](https://github.com/Open-Coding-Society/pages/actions/workflows/website-transfer.yml)
   - [Prepare Business transfer](https://github.com/Open-Coding-Society/pages/actions/workflows/business-transfer.yml)
   - [Prepare Education transfer](https://github.com/Open-Coding-Society/pages/actions/workflows/education-transfer.yml)
2. Select **Run workflow**, choose the stable Pages branch, then select
   **Run workflow** again.
3. Open the run and its summary. The workflow checks access to that target,
   records the Pages revision and target `main` head, stages and syncs files,
   then builds and checks the derivative.
4. If the run succeeds with changes, follow its `pages-sync/` branch link to
   the derivative repository. If it reports a no-op, there is no branch or PR
   to process. If access, staging, build, or push fails, inspect the failed
   step and correct the cause before trying again. An access check cannot
   guarantee a later push will succeed.

These transfers run only when manually requested, not on every Pages deployment.
They do not create a PR or update the target's `main`.

### Automatic updates

A derivative can also pull from Pages itself, with a `sync-from-pages.yml` workflow kept in its
own repository. Education has one. Every six hours, or when run by hand, it stages Pages `main`
with these same scripts, builds and checks the site, commits the managed files to its `main`,
and starts its deployment. A failed build or check changes nothing. There is no review PR on
this path, so review a change in Pages before it merges. Disable the workflow in the
derivative's Actions tab to go back to manual transfers only.

## Review and process the derivative PR

1. In [Website](https://github.com/Open-Coding-Society/website),
   [Business](https://github.com/Open-Coding-Society/business) or
   [Education](https://github.com/Open-Coding-Society/education), open the
   `pages-sync/` branch from the run summary and choose **Compare & pull
   request** against that repository's `main`.
2. Review the PR's additions, modifications, and deletions. Incoming managed
   files replace matching paths; files in the prior managed-file manifest that
   are no longer supplied are removed. Check shared core files as well as
   project files, configuration, backend dependencies, and site content.
   Target-only files outside the manifest are not deleted, although an
   incoming file at the same path will replace them.
3. Review the PR checks and resolve problems before merging. For incorrect
   Pages-supplied content, fix Pages and run a new transfer; review the new
   branch rather than relying on a target-only edit that a later transfer
   could replace.
4. Merge the PR under the derivative repository's review and branch-protection
   rules. Then check that repository's **Actions** and deployment status and
   verify the resulting [Website](https://open-coding-society.github.io/website/),
   [Business](https://open-coding-society.github.io/business/) or
   [Education](https://open-coding-society.github.io/education/) site. If
   deployment did not run, inspect its workflow triggers and repository
   Actions and Pages settings; run it manually only if that workflow supports
   manual dispatch.

Website's deployment workflow is supplied by Pages; Business's existing
deployment workflow is maintained in Business and is not transferred.
Education follows Business: its deployment workflow is added and maintained in
the Education repository, not transferred. Merging
a PR and deploying a site are separate from the Pages transfer.

## Local preview and staging

From the Pages root, `make website`, `make business` or `make education` starts a Pages-based
preview with the corresponding tagged projects. It also includes normal dev
projects, so it is not an isolated derivative and does not update GitHub.
`make stop` stops the server.

To stage an isolated source trial without transferring it, select a **new**
directory outside the Pages checkout whose parent already exists:

```sh
ruby _projects/systems/ocs-in-a-kit/scripts/derivative_stage.rb website /tmp/ocs-website-sources
ruby _projects/systems/ocs-in-a-kit/scripts/derivative_stage.rb business /tmp/ocs-business-sources
ruby _projects/systems/ocs-in-a-kit/scripts/derivative_stage.rb education /tmp/ocs-education-sources
```

The script refuses an existing destination. Build and review staged content,
including Website's example About text and photos, before publication. For
details of source selection and managed-file behavior, see the architecture.
Website stages the Newbies lessons and shared About example. Business and
Education do not select Newbies. Education stages Courses with the Python, Flask,
Java and JavaScript lessons and Lesson Builder, but not the school-specific CSA,
CS112 and CS113 outlines. The [Flask project](../../lessons/flask/README.md)
provides the `/flask` and `/flask/api` maps. Its backend readings are imported
at build time from Flask's `docs/` directory, not copied by staging.

## Publishing the guides

The kit project is not a default `:dev` project. A full build publishes its
`pages/` guides and `_includes/` roadmap SVGs; use
`make dev systems/ocs-in-a-kit` to include them locally. Fresh default dev
builds do not publish the guides, and older generated copies may be stale.
The project watcher still rebuilds registered projects when their files
change. Restart watchers after the preview plugin's distribution path changes.

## Tests

```sh
ruby _projects/systems/ocs-in-a-kit/tests/derivative_access_check_test.rb
ruby _projects/systems/ocs-in-a-kit/tests/derivative_stage_test.rb
ruby _projects/systems/ocs-in-a-kit/tests/derivative_sync_test.rb
bundle exec ruby _projects/systems/ocs-in-a-kit/tests/derivative_preview_test.rb
bundle exec ruby scripts/test_system_project_distribution.rb
```
