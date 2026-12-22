require "minitest/autorun"
require "stringio"
require_relative "test_support/repo_docs_helper"

# The import_repo_docs command: what it prints, what it stages and when it fails the build.
class RepoDocsCommandTest < Minitest::Test
  include RepoDocsHelper

  SETTINGS = {
    "repo" => REPO, "path" => "docs", "ref" => "master", "project" => "lessons/spring",
    "categories" => ["Spring"], "permalink_prefix" => "/spring/"
  }.freeze

  def setup
    @tmp = Dir.mktmpdir("repo-docs-command-")
    @pages = File.join(@tmp, "pages")
    @repo = File.join(@tmp, "repo")
    FileUtils.mkdir_p(File.join(@pages, "_projects", "lessons", "spring"))
    write_config("spring" => SETTINGS)
    write_files(@repo, {
      "docs/ai/README.md" => "# AI\nReadings.\n",
      "docs/ai/keys.md" => document("Keys", "/spring/ai/keys/"),
      "docs/ai/routing.md" => document("Routing", "/spring/ai/routing/"),
      "docs/email-templates/preview.html" => "<p>A preview, not a reading.</p>"
    })
  end

  def teardown
    FileUtils.remove_entry(@tmp)
  end

  def write_config(entries)
    File.write(File.join(@pages, "_config.yml"), YAML.dump("doc_imports" => entries))
  end

  # Runs the command against the docs in @repo and returns [exit status, stdout lines, stderr lines].
  def run_command(*argv, env: { "SPRING_DOCS_DIR" => File.join(@repo, "docs") })
    out = StringIO.new
    err = StringIO.new
    status = RepoDocs::Command.new(argv, root: @pages, env: env, out: out, err: err).run
    [status, out.string.lines.map(&:chomp), err.string.lines.map(&:chomp)]
  end

  def staged?(relative = "ai/2026-04-15-keys.md")
    File.exist?(staged_path(@pages, relative))
  end

  def test_an_import_reports_each_group_what_was_skipped_and_what_was_staged
    status, out, err = run_command

    assert_equal 0, status
    assert_empty err
    assert_equal [
      "import_repo_docs: spring ← #{REPO} (docs/, from the environment #{@repo}, not a git checkout, so repository links use the configured ref)",
      "  ai: 2 documents in the group \"AI\"",
      "  skipped email-templates/: no Markdown documents",
      "  staged 2 documents in _projects/lessons/spring/imported-docs (2 written, 0 removed)"
    ], out
  end

  def test_documents_outside_a_group_folder_and_ignored_folders_are_reported
    write_files(@repo, {
      "docs/loose.md" => document("Loose", "/spring/loose/"), "docs/other.md" => document("Other", "/spring/other/"),
      "docs/migrations/docs-ignore" => "SQL files, not readings.\n"
    })
    status, out, _err = run_command

    assert_equal 0, status
    assert_equal [
      "  ai: 2 documents in the group \"AI\"",
      "  docs/: 2 documents outside a group folder",
      "  skipped email-templates/: no Markdown documents",
      "  skipped migrations/: it has a docs-ignore file",
      "  staged 4 documents in _projects/lessons/spring/imported-docs (4 written, 0 removed)"
    ], out.drop(1)
  end

  def test_a_second_run_writes_nothing_and_one_document_is_singular
    run_command
    File.delete(File.join(@repo, "docs", "ai", "routing.md"))
    _status, out, _err = run_command

    assert_equal "  ai: 1 document in the group \"AI\"", out[1]
    assert_equal "  staged 1 document in _projects/lessons/spring/imported-docs (0 written, 1 removed)", out.last
  end

  def test_docs_without_any_document_publish_nothing_and_say_so
    FileUtils.rm_rf(File.join(@repo, "docs", "ai"))
    status, out, _err = run_command

    assert_equal 0, status
    assert_includes out, "  warning: #{REPO}/docs has no documents, so nothing is published"
    assert_equal "  staged 0 documents in _projects/lessons/spring/imported-docs (0 written, 0 removed)", out.last
    assert File.directory?(File.join(@pages, "_projects", "lessons", "spring", "imported-docs")), "the project's source folder must exist, or its build fails"
  end

  def test_projects_limit_the_imports_to_those_projects
    [["--projects", "lessons/spring"], ["--projects", "systems/courses lessons/spring"], ["--projects", "systems/courses,lessons/spring"], []].each do |argv|
      FileUtils.rm_rf(File.join(@pages, "_projects", "lessons", "spring", "imported-docs"))
      _status, out, _err = run_command(*argv)

      refute_empty out, "#{argv.inspect} should import"
      assert staged?, "#{argv.inspect} should stage the documents"
    end
  end

  def test_other_projects_or_a_blank_list_import_nothing
    [["--projects", "systems/courses"], ["--projects", ""], ["--projects", " , "]].each do |argv|
      status, out, err = run_command(*argv)

      assert_equal [0, [], []], [status, out, err], argv.inspect
      refute File.exist?(File.join(@pages, "_projects", "lessons", "spring", "imported-docs")), "#{argv.inspect} must not touch the project"
    end
  end

  def test_a_site_without_imports_is_silent
    File.write(File.join(@pages, "_config.yml"), "title: Site\n")

    assert_equal [0, [], []], run_command
  end

  def test_an_unknown_option_or_a_missing_argument_fails_the_build
    assert_equal [1, [], ["import_repo_docs: invalid option: --bogus"]], run_command("--bogus")
    assert_equal [1, [], ["import_repo_docs: missing argument: --projects"]], run_command("--projects")
  end

  def test_a_bad_document_fails_with_every_problem_and_stages_nothing
    write_files(@repo, "docs/ai/keys.md" => document("Keys", "/spring/ai/keys/", "See [gone](gone.md)."))
    write_files(@repo, "docs/ai/routing.md" => "# Routing\n")
    status, out, err = run_command

    assert_equal 1, status
    assert_equal "import_repo_docs: 2 problems in #{REPO}/docs:", err.first
    assert_equal 3, err.length
    assert_equal 1, out.length, "only the line naming the checkout is printed"
    refute staged?
  end

  def test_a_bad_setting_fails_with_its_name
    write_config("spring" => SETTINGS.merge("ref" => "-x"))

    assert_equal [1, [], ["import_repo_docs: doc_imports.spring.ref: \"-x\" is not valid; " \
                          "expected a branch, a tag or a full 40-character commit SHA"]], run_command
  end

  def test_a_project_that_does_not_exist_fails_with_its_name
    FileUtils.rm_rf(File.join(@pages, "_projects", "lessons", "spring"))

    assert_equal [1, [], ["import_repo_docs: doc_imports.spring.project: _projects/lessons/spring does not exist"]], run_command
  end

  def test_a_bad_docs_folder_variable_fails_with_its_name
    status, _out, err = run_command(env: { "SPRING_DOCS_DIR" => File.join(@tmp, "nowhere", "docs") })

    assert_equal 1, status
    assert_equal ["import_repo_docs: SPRING_DOCS_DIR=#{File.join(@tmp, "nowhere", "docs")} is not a folder"], err
  end
end
