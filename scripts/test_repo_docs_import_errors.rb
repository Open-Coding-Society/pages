require "minitest/autorun"
require_relative "test_support/repo_docs_helper"

# What the importer reports when the docs are wrong: every problem at once, with the file and line,
# and nothing staged, so one bad document never leaves the site half updated.
class RepoDocsImportErrorsTest < Minitest::Test
  include RepoDocsHelper

  def setup
    @pages = Dir.mktmpdir("repo-docs-pages-")
    @repo = Dir.mktmpdir("repo-docs-repo-")
    write_files(@repo, "docs/ai/README.md" => "# AI\nReadings.\n")
  end

  def teardown
    FileUtils.remove_entry(@pages)
    FileUtils.remove_entry(@repo)
  end

  def problems(**options)
    error = assert_raises(RepoDocs::Error) { run_import(@pages, @repo, **options) }
    error.message.lines.map(&:chomp)
  end

  def test_every_problem_is_reported_together_and_nothing_is_staged
    write_files(@repo, {
      "docs/ai/dead-link.md" => document("Dead", "/spring/ai/dead/", "See [gone](gone.md).\n"),
      "docs/ai/no-description.md" => "# Title\n\n- permalink: /spring/ai/nd/\n",
      "docs/ai/one.md" => document("One", "/spring/ai/same/"),
      "docs/ai/two.md" => document("Two", "/spring/ai/same")
    })
    earlier = staged_path(@pages, "old/2026-04-15-old.md")
    write_files(File.dirname(earlier), "2026-04-15-old.md" => "published earlier")
    lines = problems

    assert_equal "3 problems in #{REPO}/docs:", lines.first
    assert_equal [
      "  docs/ai/no-description.md:2: add a one-line description under the title",
      "  docs/ai/two.md:1: permalink /spring/ai/same is already used by docs/ai/one.md",
      "  docs/ai/dead-link.md:5: `gone.md` resolves to `docs/ai/gone.md`, which is not in the repository " \
      "(check the spelling, the letter case and the number of `../`)"
    ], lines.drop(1)
    assert_equal "published earlier", File.read(earlier), "the earlier output is kept"
    refute File.exist?(staged_path(@pages, "ai")), "nothing from this run is written"
  end

  def test_a_single_problem_is_worded_in_the_singular
    write_files(@repo, "docs/ai/x.md" => "# X\nDesc.\n")

    assert_equal ["1 problem in #{REPO}/docs:", "  docs/ai/x.md:1: add `- permalink: /prefix/name/` to the header"], problems
  end

  def test_a_permalink_outside_the_configured_prefix_is_an_error
    write_files(@repo, "docs/ai/x.md" => document("X", "/other/x/"))

    assert_equal ["  docs/ai/x.md:1: permalink /other/x/ must start with /spring/ (doc_imports.spring.permalink_prefix)"], problems.drop(1)
  end

  # Other files refer to a document by its file name alone, so a name must find exactly one document.
  def test_two_documents_with_the_same_file_name_are_an_error_whatever_their_folders_or_letter_case
    write_files(@repo, {
      "docs/ai/guide.md" => document("AI guide", "/spring/ai/guide/"),
      "docs/profile/Guide.md" => document("Profile guide", "/spring/profile/guide/"),
      "docs/guide.md" => document("Loose guide", "/spring/guide/"),
      "docs/profile/README.md" => "# Profile\nReadings.\n"
    })
    reason = "documents are referred to by file name alone, so give each a unique name"

    assert_equal [
      "  docs/profile/Guide.md:1: the file name Guide.md is already used by docs/ai/guide.md; #{reason}",
      "  docs/guide.md:1: the file name guide.md is already used by docs/ai/guide.md; #{reason}"
    ], problems.drop(1)
  end

  def test_the_docs_folder_must_exist
    FileUtils.rm_rf(File.join(@repo, "docs"))

    assert_match(/docs is not a folder\z/, problems.first)
  end

  def test_a_messy_docs_folder_gets_one_clear_message_per_mistake
    write_files(@repo, {
      "docs/Bad_Folder/README.md" => "# Bad\nD.\n", "docs/Bad_Folder/x.md" => document("X", "/spring/bad/x/"),
      "docs/ai2/README.md" => "# ai\nD.\n",
      "docs/ai/sub/deep.md" => "nested", "docs/ai/bad name.md" => "x",
      "docs/liq/README.md" => "# Using {{ x }}\nD.\n",
      "docs/bytes/README.md" => "# Bytes\nD.\n", "docs/bytes/b.md" => "# B\xFF\nD.\n- permalink: /spring/b/\n"
    })
    lines = problems

    assert_equal "6 problems in #{REPO}/docs:", lines.first
    assert_equal [
      "ai and ai2 have the same group name `AI`; give each folder its own",
      "docs/Bad_Folder: rename the folder to lowercase letters, digits, - and _",
      "docs/ai/bad name.md: rename the file to use only letters, digits, . - and _",
      "docs/ai/sub: documents sit directly in their group folder, but this folder holds 1 Markdown file(s)",
      "docs/bytes/b.md is not valid UTF-8",
      "docs/liq/README.md:1: the group name must not contain {{ or {%"
    ], lines.drop(1).map(&:strip).sort
  end

  def test_a_folder_name_that_is_not_lowercase_is_an_error_even_without_a_readme
    write_files(@repo, "docs/Odd Folder/one.md" => document("One", "/spring/odd/one/"))

    assert_equal ["  docs/Odd Folder: rename the folder to lowercase letters, digits, - and _"], problems.drop(1)
  end

  def test_folders_whose_names_give_the_same_group_name_are_an_error
    write_files(@repo, "docs/email-templates/a.md" => document("A", "/spring/e1/a/"), "docs/email_templates/b.md" => document("B", "/spring/e2/b/"))

    assert_equal ["  email-templates and email_templates have the same group name `Email Templates`; give each folder its own"], problems.drop(1)
  end

  def test_a_readme_that_is_not_valid_utf8_is_an_error
    write_files(@repo, "docs/bytes/README.md" => "# B\xFFd\n", "docs/bytes/one.md" => document("One", "/spring/bytes/one/"))

    assert_equal ["  docs/bytes/README.md is not valid UTF-8"], problems.drop(1)
  end

  def test_a_document_directly_in_the_docs_folder_gets_the_same_checks_as_a_grouped_one
    write_files(@repo, {
      "docs/ai/one.md" => document("One", "/spring/same/"),
      "docs/loose.md" => document("Loose", "/spring/same/", "See [gone](gone.md)."),
      "docs/no-description.md" => "# Title\n\n- permalink: /spring/nd/\n",
      "docs/bad name.md" => "x"
    })

    assert_equal [
      "docs/bad name.md: rename the file to use only letters, digits, . - and _",
      "docs/loose.md:1: permalink /spring/same/ is already used by docs/ai/one.md",
      "docs/loose.md:5: `gone.md` resolves to `docs/gone.md`, which is not in the repository " \
      "(check the spelling, the letter case and the number of `../`)",
      "docs/no-description.md:2: add a one-line description under the title"
    ], problems.drop(1).map(&:strip).sort
  end
end
