#!/usr/bin/env ruby
# Stages documentation from other repositories (doc_imports in _config.yml) in Pages projects.
# Run by `make import-repo-docs` and by the project builds; see _projects/lessons/spring/README.md.
require_relative "repo_docs"

exit RepoDocs::Command.new(ARGV, root: File.expand_path("..", __dir__)).run
