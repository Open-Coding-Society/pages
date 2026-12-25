# Imports documentation that lives in another repository (for example Spring's docs/) into a Pages
# project, so it is maintained next to the code it describes and published here for lectures and
# Topics. The convention and the CLI are described in _projects/lessons/spring/README.md.
#
# Standard library only: the Makefile runs this without Bundler.
module RepoDocs
  # A problem the author of the imported docs (or of the config) can fix. The message names the
  # file and line, so a failed build says what to change.
  class Error < StandardError; end
end

require_relative "repo_docs/config"
require_relative "repo_docs/tree"
require_relative "repo_docs/source"
require_relative "repo_docs/header"
require_relative "repo_docs/links"
require_relative "repo_docs/importer"
require_relative "repo_docs/command"
