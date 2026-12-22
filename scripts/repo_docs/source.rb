require "fileutils"
require "open3"

module RepoDocs
  # The checkout the importer reads, and what is known about it. tree says which paths exist,
  # for checking that a document's links point at something.
  Checkout = Struct.new(:docs_dir, :root, :how, :tree, :sha, :branch, :dirty, keyword_init: true) do
    def describe
      origin = { env: "from the environment", sibling: "sibling checkout", fetch: "fetched" }.fetch(how)
      parts = ["#{origin} #{root}"]
      parts << "branch #{branch}" if branch && branch != "HEAD"
      parts << (sha ? sha[0, 7] : "not a git checkout, so repository links use the configured ref")
      parts << "uncommitted changes in the docs folder" if dirty
      parts.join(", ")
    end
  end

  # Finds the docs: a folder named by an environment variable, then a sibling checkout of the
  # repository, then a sparse fetch of the configured ref into a git-ignored cache. The ref is a
  # branch or tag (follow it) or a full commit SHA (pin it).
  class Source
    CACHE = ".repo-docs-cache".freeze
    GIT_ENV = { "GIT_TERMINAL_PROMPT" => "0" }.freeze

    # remote is where the fetch reads from; tests point it at a local repository.
    def initialize(config, pages_root:, env: ENV, remote: nil, log: nil)
      @config = config
      @pages_root = pages_root
      @env = env
      @remote = remote || "https://github.com/#{config.repo}.git"
      @log = log || ->(_message) {}
    end

    def resolve
      from_env || from_sibling || fetch
    end

    private

    def from_env
      value = @env[@config.env_var].to_s.strip
      return if value.empty?

      docs_dir = File.expand_path(value)
      raise Error, "#{@config.env_var}=#{value} is not a folder" unless File.directory?(docs_dir)

      suffix = "/#{@config.path}"
      unless docs_dir.end_with?(suffix)
        raise Error, "#{@config.env_var}=#{value} must end with #{@config.path} (doc_imports.#{@config.name}.path), " \
                     "so the repository root is known when links point outside the docs"
      end

      inspect_checkout(docs_dir, docs_dir.delete_suffix(suffix), :env)
    end

    def from_sibling
      root = File.expand_path("../#{@config.repo_name}", @pages_root)
      docs_dir = File.join(root, @config.path)
      return unless File.directory?(docs_dir)

      remotes = git_try(root, "config", "--get-regexp", '^remote\..*\.url$').to_s
      unless remotes.lines.any? { |line| same_repository?(line.split.last.to_s) }
        @log.call("not using #{root}: none of its remotes is #{@config.repo}")
        return
      end

      inspect_checkout(docs_dir, root, :sibling)
    end

    def fetch
      dir = File.join(@pages_root, CACHE, @config.name)
      FileUtils.mkdir_p(dir)
      git(dir, "init", "-q", ".") unless File.directory?(File.join(dir, ".git"))
      configure_remote(dir)
      git(dir, "sparse-checkout", "init", "--cone")
      git(dir, "sparse-checkout", "set", @config.path)
      fetch_ref(dir)
      git(dir, "checkout", "-q", "-f", "FETCH_HEAD")

      docs_dir = File.join(dir, @config.path)
      raise Error, "#{@config.repo} has no #{@config.path}/ folder at #{@config.ref}" unless File.directory?(docs_dir)

      # Only the docs folder is on disk, so the commit's own listing tells which other files exist.
      inspect_checkout(docs_dir, dir, :fetch, tree: CommitTree.new(capture(dir, "ls-tree", "-r", "-t", "-z", "HEAD")))
    end

    def configure_remote(dir)
      current = git_try(dir, "remote", "get-url", "origin")
      if current.nil?
        git(dir, "remote", "add", "origin", @remote)
      elsif current != @remote
        git(dir, "remote", "set-url", "origin", @remote)
      end
    end

    # A depth-1 fetch without file contents: the checkout that follows downloads only the docs.
    def fetch_ref(dir)
      git(dir, "fetch", "-q", "--depth", "1", "--filter=blob:none", "origin", @config.ref)
    rescue Error => e
      hint = @config.ref.match?(/\A\h{7,39}\z/) ? "\n  #{@config.ref} looks like an abbreviated commit; use a branch, a tag or the full 40-character SHA." : ""
      raise Error, "could not fetch #{@config.ref} from #{@remote}\n  #{e.message}#{hint}\n" \
                   "  Work offline with #{@config.env_var}=<the repository's #{@config.path} folder>, " \
                   "or clone #{@config.repo} next to this repository (../#{@config.repo_name})."
    end

    # The commit is known only when root is itself a git checkout (not a copy inside another repository).
    def inspect_checkout(docs_dir, root, how, tree: FolderTree.new(root))
      toplevel = git_try(root, "rev-parse", "--show-toplevel")
      in_repo = !toplevel.nil? && File.realpath(toplevel) == File.realpath(root)
      Checkout.new(
        docs_dir: docs_dir, root: root, how: how, tree: tree,
        sha: in_repo ? git_try(root, "rev-parse", "HEAD") : nil,
        branch: in_repo ? git_try(root, "rev-parse", "--abbrev-ref", "HEAD") : nil,
        dirty: in_repo && !git_try(root, "status", "--porcelain", "--", @config.path).to_s.empty?
      )
    end

    def same_repository?(url)
      match = url.match(%r{github\.com[:/]([^/]+/[^/]+?)(?:\.git)?/?\z}i)
      !match.nil? && match[1].casecmp?(@config.repo)
    end

    def git(dir, *args)
      capture(dir, *args).strip
    end

    # The output exactly as git printed it (git(...) trims it, which would eat a name that ends in a space).
    def capture(dir, *args)
      out, err, status = Open3.capture3(GIT_ENV, "git", *args, chdir: dir)
      raise Error, "git #{args.join(" ")}: #{err.strip}" unless status.success?

      out
    rescue SystemCallError => e
      raise Error, "git could not run in #{dir} (is it installed?): #{e.message}"
    end

    def git_try(dir, *args)
      git(dir, *args)
    rescue Error
      nil
    end
  end
end
