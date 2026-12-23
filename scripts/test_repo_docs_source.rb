require "minitest/autorun"
require_relative "test_support/repo_docs_helper"

# Where the docs come from: the environment variable, a sibling checkout, or a sparse fetch.
# The fetch uses a local bare repository in place of GitHub, so no test reaches the network.
class RepoDocsSourceTest < Minitest::Test
  include RepoDocsHelper

  UNREACHABLE = "file:///nowhere/repo.git".freeze
  KEYS = "# Keys\nHow keys work.\n- permalink: /spring/ai/keys/\n\n%s\n".freeze
  FILES = {
    "docs/ai/README.md" => "# AI\nReadings.\n",
    "docs/ai/keys.md" => format(KEYS, "First version."),
    "src/Main.java" => "class Main {}\n",
    "README.md" => "# Spring\n"
  }.freeze

  def setup
    @tmp = Dir.mktmpdir("repo-docs-source-")
    @pages = File.join(@tmp, "pages")
    FileUtils.mkdir_p(@pages)
    @logs = []
  end

  def teardown
    FileUtils.remove_entry(@tmp)
  end

  def resolve(env: {}, remote: UNREACHABLE, config: import_config(ref: "main"))
    RepoDocs::Source.new(config, pages_root: @pages, env: env, remote: remote, log: @logs.method(:<<)).resolve
  end

  def make_repository(name, files = FILES, remote: nil)
    dir = write_files(File.join(@tmp, name), files)
    git(dir, "init", "-q")
    git(dir, "remote", "add", "origin", remote) if remote
    commit_all(dir, "first")
    dir
  end

  def make_sibling(**options)
    make_repository("spring", remote: "https://github.com/#{REPO}.git", **options)
  end

  # A bare repository that serves partial clones as GitHub does; returns its URL.
  def make_bare_remote(work)
    bare = "#{work}.git"
    git(@tmp, "init", "-q", "--bare", bare)
    # --git-dir because git can be configured (safe.bareRepository=explicit) to ignore bare repositories it finds on its own.
    git(@tmp, "--git-dir=#{bare}", "config", "uploadpack.allowFilter", "true")
    git(@tmp, "--git-dir=#{bare}", "config", "uploadpack.allowAnySHA1InWant", "true")
    remote = "file://#{bare}"
    publish(work, remote)
    remote
  end

  def publish(work, remote)
    git(work, "push", "-q", remote.delete_prefix("file://"), "main")
  end

  def keys_text(checkout)
    File.read(File.join(checkout.docs_dir, "ai", "keys.md"))
  end

  def test_the_environment_variable_names_the_docs_of_a_checkout
    repo = make_repository("anywhere")
    sha = git(repo, "rev-parse", "HEAD")
    checkout = resolve(env: { "SPRING_DOCS_DIR" => File.join(repo, "docs") })

    assert_equal [:env, File.join(repo, "docs"), repo], [checkout.how, checkout.docs_dir, checkout.root]
    assert_equal [sha, "main", false], [checkout.sha, checkout.branch, checkout.dirty]
    assert_equal "from the environment #{repo}, branch main, #{sha[0, 7]}", checkout.describe
  end

  def test_a_folder_that_does_not_exist_is_an_error
    error = assert_raises(RepoDocs::Error) { resolve(env: { "SPRING_DOCS_DIR" => "/nowhere/docs" }) }

    assert_equal "SPRING_DOCS_DIR=/nowhere/docs is not a folder", error.message
  end

  def test_the_folder_must_end_with_the_docs_path_so_the_repository_root_is_known
    wrong = File.join(make_repository("anywhere"), "src")
    error = assert_raises(RepoDocs::Error) { resolve(env: { "SPRING_DOCS_DIR" => wrong }) }

    assert_equal "SPRING_DOCS_DIR=#{wrong} must end with docs (doc_imports.spring.path), " \
                 "so the repository root is known when links point outside the docs", error.message
  end

  def test_a_copy_of_the_docs_inside_another_repository_has_no_commit_of_its_own
    outer = make_repository("outer", { "notes.md" => "x" })
    copy = write_files(File.join(outer, "vendor", "copy"), "docs/ai/README.md" => "# AI\nReadings.\n")
    checkout = resolve(env: { "SPRING_DOCS_DIR" => File.join(copy, "docs") })

    assert_equal [nil, nil, false], [checkout.sha, checkout.branch, checkout.dirty]
    assert_equal "from the environment #{copy}, not a git checkout, so repository links use the configured ref", checkout.describe
  end

  def test_the_environment_variable_beats_a_sibling_checkout
    make_sibling
    other = make_repository("other")
    checkout = resolve(env: { "SPRING_DOCS_DIR" => File.join(other, "docs") })

    assert_equal [:env, other], [checkout.how, checkout.root]
  end

  def test_a_blank_environment_variable_is_ignored
    make_sibling

    assert_equal :sibling, resolve(env: { "SPRING_DOCS_DIR" => "  " }).how
  end

  def test_a_sibling_checkout_of_the_repository_is_used
    sibling = make_sibling
    checkout = resolve

    assert_equal [:sibling, sibling, File.join(sibling, "docs")], [checkout.how, checkout.root, checkout.docs_dir]
    assert_empty @logs
  end

  def test_any_remote_may_name_the_repository_in_any_spelling
    sibling = make_repository("spring", remote: "https://github.com/someone/spring.git")
    git(sibling, "remote", "add", "upstream", "git@github.com:open-coding-society/SPRING.git")

    assert_equal :sibling, resolve.how
  end

  def test_a_sibling_of_another_repository_is_skipped_with_a_note
    sibling = make_repository("spring", remote: "https://github.com/someone/spring.git")
    checkout = resolve(remote: make_bare_remote(make_repository("origin-work")))

    assert_equal :fetch, checkout.how
    assert_equal ["not using #{sibling}: none of its remotes is #{REPO}"], @logs
  end

  def test_a_sibling_without_a_remote_is_skipped_with_a_note
    sibling = make_repository("spring")
    checkout = resolve(remote: make_bare_remote(make_repository("origin-work")))

    assert_equal :fetch, checkout.how
    assert_equal ["not using #{sibling}: none of its remotes is #{REPO}"], @logs
  end

  def test_a_sibling_without_the_docs_folder_is_skipped_quietly
    make_repository("spring", { "README.md" => "x" }, remote: "https://github.com/#{REPO}.git")

    assert_equal :fetch, resolve(remote: make_bare_remote(make_repository("origin-work"))).how
    assert_empty @logs
  end

  def test_uncommitted_changes_in_the_docs_folder_are_noticed
    sibling = make_sibling
    refute resolve.dirty

    File.write(File.join(sibling, "README.md"), "changed outside the docs\n")
    refute resolve.dirty, "a change outside the docs folder does not matter"

    File.write(File.join(sibling, "docs", "ai", "keys.md"), "edited\n")
    assert resolve.dirty, "an edited document"
    assert_match(/, uncommitted changes in the docs folder\z/, resolve.describe)

    git(sibling, "checkout", "--", "docs")
    File.write(File.join(sibling, "docs", "ai", "new.md"), "new\n")
    assert resolve.dirty, "a new document"
  end

  def test_the_fetch_follows_a_branch_as_it_moves
    work = make_repository("origin-work")
    remote = make_bare_remote(work)
    first = resolve(remote: remote)

    assert_equal [:fetch, File.join(@pages, ".repo-docs-cache", "spring"), false], [first.how, first.root, first.dirty]
    assert_equal git(work, "rev-parse", "HEAD"), first.sha
    assert_includes keys_text(first), "First version."

    write_files(work, "docs/ai/keys.md" => format(KEYS, "Second version."))
    later = commit_all(work, "second")
    publish(work, remote)
    second = resolve(remote: remote)

    assert_equal later, second.sha
    assert_includes keys_text(second), "Second version."
  end

  def test_only_the_docs_are_downloaded_yet_every_file_of_the_commit_is_known
    checkout = resolve(remote: make_bare_remote(make_repository("origin-work")))

    assert File.exist?(File.join(checkout.docs_dir, "ai", "keys.md"))
    refute File.exist?(File.join(checkout.root, "src", "Main.java")), "the source folder stays on the server"
    assert_equal %w[blob tree tree], [checkout.tree.kind("src/Main.java"), checkout.tree.kind("src"), checkout.tree.kind("docs/ai")]
    assert_nil checkout.tree.kind("src/Gone.java")
  end

  def test_a_full_commit_sha_pins_the_docs_to_that_commit
    work = make_repository("origin-work")
    remote = make_bare_remote(work)
    pinned = git(work, "rev-parse", "HEAD")
    write_files(work, "docs/ai/keys.md" => format(KEYS, "Later version."))
    commit_all(work, "later")
    publish(work, remote)
    checkout = resolve(remote: remote, config: import_config(ref: pinned))

    assert_equal pinned, checkout.sha
    assert_includes keys_text(checkout), "First version."
  end

  def test_an_abbreviated_commit_is_refused_with_a_hint
    work = make_repository("origin-work")
    remote = make_bare_remote(work)
    short = git(work, "rev-parse", "HEAD")[0, 10]
    error = assert_raises(RepoDocs::Error) { resolve(remote: remote, config: import_config(ref: short)) }

    assert_includes error.message, "could not fetch #{short} from #{remote}"
    assert_includes error.message, "#{short} looks like an abbreviated commit; use a branch, a tag or the full 40-character SHA."
  end

  def test_an_unknown_branch_names_the_remote_and_the_ways_to_work_offline
    remote = make_bare_remote(make_repository("origin-work"))
    error = assert_raises(RepoDocs::Error) { resolve(remote: remote, config: import_config(ref: "no-such-branch")) }

    assert_includes error.message, "could not fetch no-such-branch from #{remote}"
    assert_includes error.message, "Work offline with SPRING_DOCS_DIR=<the repository's docs folder>, " \
                                   "or clone #{REPO} next to this repository (../spring)."
    refute_includes error.message, "abbreviated"
  end

  def test_a_repository_without_the_docs_folder_is_an_error
    remote = make_bare_remote(make_repository("origin-work", { "README.md" => "x" }))
    error = assert_raises(RepoDocs::Error) { resolve(remote: remote) }

    assert_equal "#{REPO} has no docs/ folder at main", error.message
  end

  def test_the_cache_follows_a_changed_remote
    first = make_bare_remote(make_repository("one"))
    second = make_bare_remote(make_repository("two", FILES.merge("docs/ai/keys.md" => format(KEYS, "From the second remote."))))
    resolve(remote: first)
    checkout = resolve(remote: second)

    assert_includes keys_text(checkout), "From the second remote."
    assert_equal second, git(checkout.root, "remote", "get-url", "origin")
  end

  # Only docs/ is on disk after a fetch, so a link to src/Main.java can be checked only against the commit's listing.
  def import_fetched(remote)
    config = import_config(ref: "main")
    checkout = RepoDocs::Source.new(config, pages_root: @pages, env: {}, remote: remote).resolve
    RepoDocs::Importer.new(config, checkout: checkout, pages_root: @pages).run
  end

  def keys_with_body(body)
    FILES.merge("docs/ai/keys.md" => format(KEYS, body))
  end

  def test_links_to_files_outside_the_docs_are_checked_against_the_commit_and_point_at_it
    work = make_repository("origin-work", keys_with_body("See [client](../../src/Main.java), [README](../../README.md) and [source](../../src/)."))
    remote = make_bare_remote(work)
    sha = git(work, "rev-parse", "HEAD")
    import_fetched(remote)
    staged = File.read(staged_path(@pages, "ai/2026-04-15-keys.md"))

    assert_includes staged, "[client](https://github.com/#{REPO}/blob/#{sha}/src/Main.java)"
    assert_includes staged, "[README](https://github.com/#{REPO}/blob/#{sha}/README.md)"
    assert_includes staged, "[source](https://github.com/#{REPO}/tree/#{sha}/src)"
  end

  def test_a_link_to_a_file_that_is_not_in_the_commit_is_still_an_error_in_a_fetch
    work = make_repository("origin-work", keys_with_body("See [client](../../src/Main.java) and [gone](../../src/Gone.java)."))
    error = assert_raises(RepoDocs::Error) { import_fetched(make_bare_remote(work)) }

    assert_equal ["1 problem in #{REPO}/docs:",
                  "  docs/ai/keys.md:5: `../../src/Gone.java` resolves to `src/Gone.java`, which is not in the repository " \
                  "(check the spelling, the letter case and the number of `../`)"], error.message.lines.map(&:chomp)
  end
end
