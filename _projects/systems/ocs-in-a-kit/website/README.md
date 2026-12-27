# OCS Website trial

This site is assembled from the Open Coding Society Pages repository. It
includes the Website home and About example, Login with a small Profile (account and
password), GameBuilder, UI Builder, Gamify, and explicitly selected supporting projects. Courses, Messages and CS Pathway
are not included. Course and messaging blocks in UI Builder are unavailable,
including on existing pages, without deleting their saved data. Shared files
still need review and pruning. Website uses Flask only (`spring: false`); UI Builder
pages save in this browser or export as files rather than publishing through Spring.

Anyone can sign up: there is no school email check (`school_verification_enabled: false`).
Whether a new account works at once or waits for an admin is set in Flask's
`model/dataconfigs/account_types.json`.

Install Ruby and Python dependencies using the same setup as Pages, then run
`make website` for the local preview. The GitHub Actions workflow builds the
site on pull requests and deploys changes to the default branch when GitHub
Pages is configured to use Actions.

`.website-managed-files.json` lists the source files supplied by the transfer.
Future transfers may replace those files and remove entries no longer supplied;
files outside that list are not automatically deleted.
