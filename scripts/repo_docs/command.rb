require "optparse"

module RepoDocs
  # The import_repo_docs command: finds each configured repository's docs and stages them in its
  # project. run returns the exit status, so a failed import stops the build that called it.
  class Command
    def initialize(argv, root:, env: ENV, out: $stdout, err: $stderr)
      @argv = argv
      @root = root
      @env = env
      @out = out
      @err = err
    end

    def run
      projects = parse_projects
      selected = Config.load(File.join(@root, "_config.yml"))
      selected = selected.select { |config| projects.include?(config.project) } if projects
      selected.each { |config| import(config) }
      0
    rescue Error, OptionParser::ParseError => e
      @err.puts "import_repo_docs: #{e.message}"
      1
    end

    private

    # --projects takes the registered projects to import for, separated by spaces or commas; a
    # blank list means none, and leaving the option out means every configured import.
    def parse_projects
      projects = nil
      OptionParser.new do |parser|
        parser.banner = "Usage: import_repo_docs.rb [--projects \"lessons/spring systems/courses\"]"
        parser.on("--projects LIST", "Only the imports of these registered projects") { |list| projects = list.split(/[\s,]+/).reject(&:empty?) }
      end.parse!(@argv)
      projects
    end

    def import(config)
      raise Error, "doc_imports.#{config.name}.project: _projects/#{config.project} does not exist" unless File.directory?(File.join(@root, "_projects", config.project))

      checkout = Source.new(config, pages_root: @root, env: @env, log: ->(message) { say(message) }).resolve
      say "#{config.name} ← #{config.repo} (#{config.path}/, #{checkout.describe})"
      report(config, Importer.new(config, checkout: checkout, pages_root: @root).run)
    end

    def report(config, result)
      result.groups.each do |group|
        say "  #{group.folder}: #{group.documents.length} #{plural(group.documents.length, "document")} in the group \"#{group.label}\"", indent: true
      end
      unless result.loose.empty?
        say "  #{config.path}/: #{result.loose.length} #{plural(result.loose.length, "document")} outside a group folder", indent: true
      end
      result.skipped.each { |folder, reason| say "  skipped #{folder}/: #{reason}", indent: true }
      result.warnings.each { |warning| say "  warning: #{warning}", indent: true }
      total = result.groups.sum { |group| group.documents.length } + result.loose.length
      say "  staged #{total} #{plural(total, "document")} in _projects/#{config.project}/imported-docs (#{result.written} written, #{result.removed} removed)", indent: true
    end

    def say(message, indent: false)
      @out.puts(indent ? message : "import_repo_docs: #{message}")
    end

    def plural(count, word)
      count == 1 ? word : "#{word}s"
    end
  end
end
