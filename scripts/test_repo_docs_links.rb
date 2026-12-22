require "minitest/autorun"
require "liquid"
require_relative "test_support/repo_docs_helper"

# How a document body is rewritten for the site, and the two views of the repository it is
# checked against: the files on disk (a local checkout) and the commit's tree (a fetch).
class RepoDocsLinksTest < Minitest::Test
  include RepoDocsHelper

  BLOB = "https://github.com/#{REPO}/blob/abc1234".freeze
  TREE = "https://github.com/#{REPO}/tree/abc1234".freeze

  def setup
    @root = Dir.mktmpdir("repo-docs-links-")
    write_files(@root, {
      "README.md" => "root", "src/Main.java" => "class Main {}", "src/dir/x.txt" => "x",
      "docs/ai/a.md" => "a", "docs/ai/b.md" => "b", "docs/ai/a b.txt" => "with a space"
    })
    @errors = []
  end

  def teardown
    FileUtils.remove_entry(@root)
  end

  # Rewrites lines of docs/ai/a.md, the way the importer does, starting at line 10.
  def rewrite(*lines, tree: RepoDocs::FolderTree.new(@root))
    RepoDocs::Links.new(
      path: File.join(@root, "docs/ai/a.md"), root: @root, permalinks: { File.join(@root, "docs/ai/b.md") => "/spring/ai/b/" },
      tree: tree, repo: REPO, ref: "abc1234", errors: @errors
    ).rewrite(lines, 10)
  end

  def test_a_link_to_another_imported_document_becomes_its_page_and_keeps_the_fragment
    assert_equal ["See [B]({{ site.baseurl }}/spring/ai/b/#why-it-works) and [plain]({{ site.baseurl }}/spring/ai/b/)."],
                 rewrite("See [B](b.md#why-it-works) and [plain](./b.md).")
    assert_empty @errors
  end

  def test_a_file_or_folder_in_the_repository_becomes_a_github_link_at_the_imported_commit
    assert_equal [
      "[code](#{BLOB}/src/Main.java#L3) [dir](#{TREE}/src/dir) [readme](#{BLOB}/README.md) [root](#{TREE})",
      "[from the root](#{BLOB}/src/Main.java)"
    ], rewrite("[code](../../src/Main.java#L3) [dir](../../src/dir) [readme](../../README.md) [root](../../)", "[from the root](/src/Main.java)")
    assert_empty @errors
  end

  def test_nothing_else_is_touched
    lines = ["[top](#top) [web](https://example.com/a?b=1#c) [mail](mailto:a@b.c) [cdn](//cdn.example.com/x)", "plain text, no links"]

    assert_equal lines, rewrite(*lines)
    assert_empty @errors
  end

  def test_code_spans_and_fenced_blocks_keep_their_links
    lines = ["`[x](missing.md)` and ``[y](missing.md)``", "  ```md", "[z](missing.md)", "  ```", "~~~", "[w](missing.md)", "~~~", "[after](b.md)"]

    assert_equal lines[0..6] + ["[after]({{ site.baseurl }}/spring/ai/b/)"], rewrite(*lines)
    assert_empty @errors
  end

  def test_a_link_whose_label_is_code_or_an_image_is_followed
    assert_equal ["[`Main.java`](#{BLOB}/src/Main.java)", "[![badge](https://img.example/x.svg)]({{ site.baseurl }}/spring/ai/b/)"],
                 rewrite("[`Main.java`](../../src/Main.java)", "[![badge](https://img.example/x.svg)](b.md)")
    assert_empty @errors
  end

  def test_reference_definitions_titles_angle_brackets_and_percent_encoding
    assert_equal [
      "[ref]: {{ site.baseurl }}/spring/ai/b/#sec",
      "[titled]({{ site.baseurl }}/spring/ai/b/ \"The B document\")",
      "[spaced](#{BLOB}/docs/ai/a%20b.txt) [encoded](#{BLOB}/docs/ai/a%20b.txt)"
    ], rewrite("[ref]: b.md#sec", "[titled](b.md \"The B document\")", "[spaced](<a b.txt>) [encoded](a%20b.txt)")
    assert_empty @errors
  end

  def test_a_missing_target_is_reported_with_its_line_and_left_as_written
    assert_equal ["fine", "[x](nope.md)"], rewrite("fine", "[x](nope.md)")
    assert_equal ["docs/ai/a.md:11: `nope.md` resolves to `docs/ai/nope.md`, which is not in the repository " \
                  "(check the spelling, the letter case and the number of `../`)"], @errors
  end

  def test_names_must_match_the_letter_case_exactly
    rewrite("[x](../../SRC/Main.java)", "[y](../../readme.md)")

    assert_equal 2, @errors.length
    assert_includes @errors.first, "`../../SRC/Main.java` resolves to `SRC/Main.java`, which is not in the repository"
    assert_includes @errors.last, "`../../readme.md` resolves to `readme.md`, which is not in the repository"
  end

  def test_a_link_that_leaves_the_repository_is_an_error
    rewrite("[x](../../../elsewhere.md)")

    assert_equal ["docs/ai/a.md:10: `../../../elsewhere.md` points outside the repository"], @errors
  end

  def test_a_link_with_an_encoded_null_byte_is_an_error_not_a_crash
    rewrite("[x](a%00b.md)", "[y](%E9.md)")

    assert_equal "docs/ai/a.md:10: `a%00b.md` is not a valid file name", @errors.first
    assert_match(/docs\/ai\/a\.md:11: `%E9\.md` resolves to /, @errors.last)
  end

  def test_relative_images_and_relative_html_are_errors_and_https_ones_are_fine
    rewrite("![diagram](diagram.png)", "<img src=\"x.png\">", "![ok](https://example.com/d.png) <a href=\"https://example.com\">ok</a>",
            "`<img src=\"in-code.png\">`")

    assert_equal [
      "docs/ai/a.md:10: the relative image `diagram.png` would not be published; link to an https URL instead",
      "docs/ai/a.md:11: the relative link `x.png` in HTML would not work on the site; use a Markdown link"
    ], @errors
  end

  def test_liquid_in_a_document_is_shown_as_text
    lines = [
      "Plain {{ site.title }} and {% if true %}yes{% endif %} and EFF{{\"x\"}}", "`{{ in_code }}`", "```liquid", "{% raw %}{{ nested }}{% endraw %}", "```",
      "{{{ three braces", "{% endraw %}"
    ]
    escaped = rewrite(*lines)

    refute_equal lines, escaped
    assert_equal lines.join("\n"), render_liquid(escaped.join("\n"))
  end

  def test_the_same_rules_hold_when_the_files_come_from_a_commit_listing
    listing = ["100644 blob 1\tREADME.md", "040000 tree 2\tsrc", "100644 blob 3\tsrc/Main.java", "040000 tree 4\tsrc/dir",
               "100644 blob 5\tdocs/ai/b.md"].join("\0") << "\0"

    assert_equal ["[code](#{BLOB}/src/Main.java) [dir](#{TREE}/src/dir) [readme](#{BLOB}/README.md)", "[gone](nope.md)"],
                 rewrite("[code](../../src/Main.java) [dir](../../src/dir) [readme](../../README.md)", "[gone](nope.md)",
                         tree: RepoDocs::CommitTree.new(listing))
    assert_equal ["docs/ai/a.md:11: `nope.md` resolves to `docs/ai/nope.md`, which is not in the repository " \
                  "(check the spelling, the letter case and the number of `../`)"], @errors
  end

  def test_a_commit_listing_tells_files_folders_and_submodules_by_exact_name
    listing = ["100644 blob 1\tREADME.md", "040000 tree 2\tsrc", "100644 blob 3\tsrc/Main.java", "160000 commit 4\tvendor/sub",
               "100644 blob 5\tdocs/a b é.md"].join("\0") << "\0"
    tree = RepoDocs::CommitTree.new(listing)

    assert_equal %w[blob tree tree blob tree blob], ["README.md", "src", "src/", "src/Main.java", "vendor/sub", "docs/a b é.md"].map { |path| tree.kind(path) }
    assert_equal "tree", tree.kind(""), "the root is a folder"
    assert_nil tree.kind("readme.md")
    assert_nil tree.kind("src/Main")
  end

  def test_the_files_on_disk_never_include_git_internals
    write_files(@root, ".git/config" => "[core]")

    assert_nil RepoDocs::FolderTree.new(@root).kind(".git/config")
    assert_nil RepoDocs::FolderTree.new(@root).kind(".git")
  end
end
