require "date"
require "yaml"

module RepoDocs
  # One entry of _config.yml's `doc_imports`: which repository's docs go into which Pages project.
  ImportConfig = Struct.new(:name, :repo, :path, :ref, :project, :categories, :permalink_prefix, keyword_init: true) do
    # The environment variable that points at a local docs folder instead of fetching (SPRING_DOCS_DIR).
    def env_var
      "#{name.upcase.tr("^A-Z0-9", "_")}_DOCS_DIR"
    end

    def repo_name
      repo.split("/").last
    end

    # The folder the imported documents are staged in, before the project's distribution.json publishes them.
    def staging_dir(pages_root)
      File.join(pages_root, "_projects", project, "imported-docs")
    end
  end

  # Reads and validates `doc_imports`, so a typo in _config.yml fails here with its name in the message.
  class Config
    KEYS = %w[repo path ref project categories permalink_prefix].freeze
    NAME = /\A[a-z][a-z0-9_-]*\z/
    REPO = %r{\A[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+\z}
    PATH = %r{\A[A-Za-z0-9_.-]+(/[A-Za-z0-9_.-]+)*\z}
    REF = %r{\A[A-Za-z0-9_][A-Za-z0-9_./-]*\z}
    PROJECT = %r{\A[a-z0-9_-]+/[a-z0-9_-]+\z}
    PREFIX = %r{\A/([A-Za-z0-9_-]+/)*\z}

    def self.load(config_path)
      entries = read(config_path).fetch("doc_imports", nil)
      return [] if entries.nil?
      raise Error, "#{config_path}: doc_imports must map a name to its settings" unless entries.is_a?(Hash)

      entries.map { |name, settings| build(name.to_s, settings) }
    end

    # The rest of _config.yml is Jekyll's, so anything Jekyll reads (anchors, dates) must not stop an import.
    def self.read(config_path)
      YAML.safe_load_file(config_path, aliases: true, permitted_classes: [Date, Time]) || {}
    rescue Errno::ENOENT
      raise Error, "#{config_path} does not exist"
    rescue Psych::Exception => e
      raise Error, "#{config_path} is not valid YAML: #{e.message}"
    end
    private_class_method :read

    def self.build(name, settings)
      where = "doc_imports.#{name}"
      raise Error, "#{where}: the name must be lowercase letters, digits, - or _" unless name.match?(NAME)
      raise Error, "#{where}: expected #{KEYS.join(", ")}" unless settings.is_a?(Hash)

      values = settings.transform_keys(&:to_s)
      unknown = values.keys - KEYS
      missing = KEYS - values.keys
      raise Error, "#{where}: unknown setting(s) #{unknown.join(", ")}; the settings are #{KEYS.join(", ")}" unless unknown.empty?
      raise Error, "#{where}: missing setting(s) #{missing.join(", ")}" unless missing.empty?

      check(where, "repo", values["repo"], REPO, "Owner/Repository")
      check(where, "path", values["path"], PATH, "a relative folder such as docs")
      check(where, "ref", values["ref"], REF, "a branch, a tag or a full 40-character commit SHA")
      check(where, "project", values["project"], PROJECT, "a registered project such as lessons/spring")
      check(where, "permalink_prefix", values["permalink_prefix"], PREFIX, "a path that starts and ends with /, such as /spring/")
      categories = values["categories"]
      unless categories.is_a?(Array) && !categories.empty? && categories.all? { |c| c.is_a?(String) && !c.strip.empty? }
        raise Error, "#{where}.categories: expected a list of category names, such as [Spring]"
      end
      raise Error, "#{where}.path: must not contain . or .. segments" if values["path"].split("/").any? { |part| part == "." || part == ".." }

      ImportConfig.new(
        name: name, repo: values["repo"], path: values["path"], ref: values["ref"], project: values["project"],
        categories: categories.map(&:strip), permalink_prefix: values["permalink_prefix"]
      )
    end

    def self.check(where, key, value, pattern, expected)
      return if value.is_a?(String) && value.match?(pattern)

      raise Error, "#{where}.#{key}: #{value.inspect} is not valid; expected #{expected}"
    end
    private_class_method :build, :check
  end
end
