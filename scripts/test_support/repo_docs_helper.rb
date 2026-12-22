require "fileutils"
require "open3"
require "tmpdir"
require "yaml"
require_relative "../repo_docs"

# Throwaway folders and git repositories for the repo_docs tests.
module RepoDocsHelper
  REPO = "Open-Coding-Society/spring".freeze
  GIT_IDENTITY = %w[-c user.name=Tester -c user.email=tester@example.com -c commit.gpgsign=false -c init.defaultBranch=main].freeze

  def import_config(**overrides)
    RepoDocs::ImportConfig.new(
      name: "spring", repo: REPO, path: "docs", ref: "master", project: "lessons/spring",
      categories: ["Spring"], permalink_prefix: "/spring/", **overrides
    )
  end

  # Writes files (relative path => content) under dir.
  def write_files(dir, files)
    files.each do |path, content|
      full = File.join(dir, path)
      FileUtils.mkdir_p(File.dirname(full))
      File.binwrite(full, content)
    end
    dir
  end

  def git(dir, *args)
    out, status = Open3.capture2e({ "GIT_TERMINAL_PROMPT" => "0" }, "git", *GIT_IDENTITY, *args, chdir: dir)
    raise "git #{args.join(" ")} failed in #{dir}:\n#{out}" unless status.success?

    out.strip
  end

  # Commits everything in dir and returns the new commit's SHA.
  def commit_all(dir, message = "change")
    git(dir, "add", "-A")
    git(dir, "commit", "-q", "-m", message)
    git(dir, "rev-parse", "HEAD")
  end

  # A document with a valid header; body is everything after it.
  def document(title, permalink, body = "Body.", description: "A description.")
    "# #{title}\n#{description}\n- permalink: #{permalink}\n\n#{body}\n"
  end

  # Runs the importer on a repository folder laid out like a local checkout.
  def run_import(pages_root, repo_root, config: import_config, **checkout)
    fields = { docs_dir: File.join(repo_root, config.path), root: repo_root, how: :env, tree: RepoDocs::FolderTree.new(repo_root) }
    RepoDocs::Importer.new(config, checkout: RepoDocs::Checkout.new(**fields.merge(checkout)), pages_root: pages_root).run
  end

  def staged_path(pages_root, relative, config: import_config)
    File.join(config.staging_dir(pages_root), relative)
  end

  def front_matter(staged_text)
    YAML.safe_load(staged_text.split("---\n", 3)[1])
  end

  def staged_body(staged_text)
    staged_text.split("---\n", 3)[2]
  end

  # What Jekyll does to a staged page: Liquid first, then GitHub-flavoured Markdown.
  def render_page(staged_text)
    Kramdown::Document.new(render_liquid(staged_body(staged_text)), input: "GFM", auto_ids: true, hard_wrap: false).to_html
  end

  # liquid 4.0.4 changes a literal string while parsing `raw`, which Ruby 3.4 reports on every call.
  def render_liquid(text)
    deprecated = Warning[:deprecated]
    Warning[:deprecated] = false
    Liquid::Template.parse(text).render("site" => { "title" => "SITE", "baseurl" => "" })
  ensure
    Warning[:deprecated] = deprecated
  end
end
