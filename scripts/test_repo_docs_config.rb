require "json"
require "minitest/autorun"
require_relative "test_support/repo_docs_helper"

# The doc_imports settings: what a typo in _config.yml reports, and that the real entries are wired
# to a project that publishes what the importer stages.
class RepoDocsConfigTest < Minitest::Test
  include RepoDocsHelper

  ROOT = File.expand_path("..", __dir__)
  SETTINGS = {
    "repo" => REPO, "path" => "docs", "ref" => "master", "project" => "lessons/spring",
    "categories" => ["Spring"], "permalink_prefix" => "/spring/"
  }.freeze
  KEYS = "repo, path, ref, project, categories, permalink_prefix".freeze

  def load_config(text)
    Dir.mktmpdir do |dir|
      path = File.join(dir, "_config.yml")
      File.write(path, text)
      RepoDocs::Config.load(path)
    end
  end

  def load_entries(entries)
    load_config(YAML.dump("doc_imports" => entries))
  end

  def message_for(settings, name: "spring")
    assert_raises(RepoDocs::Error) { load_entries(name => settings) }.message
  end

  def test_an_entry_becomes_an_import
    config = load_entries("spring" => SETTINGS).first

    assert_equal ["spring", REPO, "docs", "master", "lessons/spring", ["Spring"], "/spring/"], config.to_a
    assert_equal "spring", config.repo_name
    assert_equal "/pages/_projects/lessons/spring/imported-docs", config.staging_dir("/pages")
  end

  def test_the_environment_variable_is_named_after_the_import
    assert_equal "SPRING_DOCS_DIR", load_entries("spring" => SETTINGS).first.env_var
    assert_equal "FLASK_API_DOCS_DIR", load_entries("flask-api" => SETTINGS).first.env_var
  end

  def test_each_entry_is_read_and_a_site_without_imports_has_none
    flask = SETTINGS.merge("repo" => "Open-Coding-Society/flask", "project" => "lessons/flask", "categories" => ["Flask"], "permalink_prefix" => "/flask/")

    assert_equal %w[spring flask], load_entries("spring" => SETTINGS, "flask" => flask).map(&:name)
    assert_empty load_config("title: Site\n")
    assert_empty load_config("")
  end

  def test_the_rest_of_the_site_config_may_use_anchors_aliases_and_dates
    others = "title: Site\nlaunched: 2026-01-15\ndefaults: &defaults\n  layout: post\nother:\n  <<: *defaults\n"
    text = others + YAML.dump("doc_imports" => { "spring" => SETTINGS }).delete_prefix("---\n")

    assert_equal %w[spring], load_config(text).map(&:name)
  end

  def test_each_mistake_names_the_setting_and_what_was_expected
    {
      SETTINGS.merge("repo" => "spring") => 'doc_imports.spring.repo: "spring" is not valid; expected Owner/Repository',
      SETTINGS.merge("ref" => "-x") => 'doc_imports.spring.ref: "-x" is not valid; expected a branch, a tag or a full 40-character commit SHA',
      SETTINGS.merge("path" => "/docs") => 'doc_imports.spring.path: "/docs" is not valid; expected a relative folder such as docs',
      SETTINGS.merge("path" => "../docs") => "doc_imports.spring.path: must not contain . or .. segments",
      SETTINGS.merge("permalink_prefix" => "spring") =>
        'doc_imports.spring.permalink_prefix: "spring" is not valid; expected a path that starts and ends with /, such as /spring/',
      SETTINGS.merge("project" => "spring") => 'doc_imports.spring.project: "spring" is not valid; expected a registered project such as lessons/spring',
      SETTINGS.merge("categories" => []) => "doc_imports.spring.categories: expected a list of category names, such as [Spring]",
      SETTINGS.merge("categories" => "Spring") => "doc_imports.spring.categories: expected a list of category names, such as [Spring]",
      SETTINGS.merge("branch" => "x") => "doc_imports.spring: unknown setting(s) branch; the settings are #{KEYS}",
      SETTINGS.reject { |key, _| key == "ref" } => "doc_imports.spring: missing setting(s) ref",
      "oops" => "doc_imports.spring: expected #{KEYS}"
    }.each { |settings, expected| assert_equal expected, message_for(settings) }
  end

  def test_an_import_name_must_be_usable_in_an_environment_variable
    assert_equal "doc_imports.Spring: the name must be lowercase letters, digits, - or _", message_for(SETTINGS, name: "Spring")
  end

  def test_imports_must_be_a_mapping
    error = assert_raises(RepoDocs::Error) { load_config("doc_imports: [spring]\n") }

    assert_match(/_config\.yml: doc_imports must map a name to its settings\z/, error.message)
  end

  def test_a_missing_or_broken_site_config_says_so_instead_of_raising_a_yaml_error
    Dir.mktmpdir do |dir|
      path = File.join(dir, "_config.yml")

      assert_equal "#{path} does not exist", assert_raises(RepoDocs::Error) { RepoDocs::Config.load(path) }.message

      File.write(path, "title: [unclosed\n")
      assert_match(/\A#{Regexp.escape(path)} is not valid YAML: /, assert_raises(RepoDocs::Error) { RepoDocs::Config.load(path) }.message)
    end
  end

  def site_imports
    RepoDocs::Config.load(File.join(ROOT, "_config.yml"))
  end

  def test_the_site_declares_at_least_one_import
    refute_empty site_imports
  end

  def test_every_site_import_has_a_registered_project_that_publishes_the_staged_docs
    registered = File.readlines(File.join(ROOT, "_projects", ".makeprojects")).map { |line| line.strip.split(":").first }
    site_imports.each do |config|
      project = File.join(ROOT, "_projects", config.project)
      assert_includes registered, config.project, "#{config.project} must be listed in _projects/.makeprojects"
      sources = JSON.parse(File.read(File.join(project, "distribution.json"))).fetch("files").map { |file| file["source"] }
      assert_includes sources, "imported-docs", "#{config.project}/distribution.json must publish the folder the importer stages"
    end
  end

  def test_staged_documents_cannot_be_committed
    site_imports.each do |config|
      staged = File.join("_projects", config.project, "imported-docs", "group", "2026-04-15-x.md")
      _out, status = Open3.capture2e("git", "check-ignore", "-q", staged, chdir: ROOT)

      assert status.success?, "#{staged} must be git-ignored: the documents belong to the other repository"
    end
  end

  def test_the_project_builds_stage_the_docs_before_they_build_the_projects
    makefile = File.readlines(File.join(ROOT, "Makefile"))
    %w[build-registered-projects build-dev-projects].each do |target|
      start = makefile.index { |line| line.start_with?("#{target}:") }
      refute_nil start, "the Makefile has no #{target} target"
      recipe = makefile.drop(start + 1).take_while { |line| line.start_with?("\t") }
      importing = recipe.index { |line| line.include?("import-repo-docs") }
      building = recipe.index { |line| line.include?("run_projects") }

      refute_nil importing, "#{target} must run import-repo-docs"
      assert_operator importing, :<, building, "#{target} must stage the docs before it builds the projects"
    end
  end
end
