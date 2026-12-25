require "yaml"
require_relative "header"
require_relative "links"
require_relative "stage"

module RepoDocs
  # folder and label are nil for a document that sits directly in the docs folder.
  Document = Struct.new(:path, :relative, :folder, :label, :name, :header, :lines, keyword_init: true) do
    def staged_path
      [folder, "#{Importer::DATE}-#{name}.md"].compact.join("/")
    end
  end
  Group = Struct.new(:folder, :label, :documents, keyword_init: true)
  Result = Struct.new(:groups, :loose, :skipped, :written, :removed, :warnings, keyword_init: true)

  # Reads the documents of one configured repository and stages them as Jekyll posts.
  #
  # Every first-level folder of the docs folder is a group: the Markdown files in it are its
  # documents, and its name (the `# Name` that starts its README.md, otherwise the folder's name)
  # titles the Topics card. Markdown files directly in the docs folder belong to no group. A folder
  # that holds a file named docs-ignore is left out, for resources such as SQL or templates. Every
  # problem found is collected and reported together, so one build shows everything to fix.
  class Importer
    # A fixed date keeps the build output identical from run to run; permalinks carry the real address.
    DATE = "2026-04-15".freeze
    IGNORE_MARKER = "docs-ignore".freeze
    FOLDER = /\A[a-z0-9][a-z0-9_-]*\z/
    FILENAME = /\A[A-Za-z0-9._-]+\.md\z/

    def initialize(config, checkout:, pages_root:)
      @config = config
      @checkout = checkout
      @pages_root = pages_root
      @errors = []
      @warnings = []
      @skipped = []
    end

    def run
      groups = read_groups
      loose = read_loose
      documents = groups.flat_map(&:documents) + loose
      permalinks = check_permalinks(documents)
      check_names(documents)
      files = documents.to_h { |document| [document.staged_path, render(document, permalinks)] }
      raise Error, problems unless @errors.empty?

      warn_about(groups, documents)
      written, removed = Stage.new(@config.staging_dir(@pages_root)).sync(files)
      Result.new(groups: groups, loose: loose, skipped: @skipped, written: written, removed: removed, warnings: @warnings)
    end

    private

    def read_groups
      raise Error, "#{@checkout.docs_dir} is not a folder" unless File.directory?(@checkout.docs_dir)

      folders = Dir.children(@checkout.docs_dir).sort.select do |name|
        !name.start_with?(".") && File.directory?(folder_path(name))
      end
      groups = folders.filter_map { |folder| read_group(folder) }
      check_labels(groups)
      groups
    end

    def read_group(folder)
      return skip(folder, "it has a #{IGNORE_MARKER} file") if File.file?(File.join(folder_path(folder), IGNORE_MARKER))

      label = group_label(folder)
      documents = read_documents(folder, label)
      has_readme = File.file?(File.join(folder_path(folder), "README.md"))
      return skip(folder, "no Markdown documents") if documents.empty? && !has_readme

      @errors << "#{relative(folder_path(folder))}: rename the folder to lowercase letters, digits, - and _" unless folder.match?(FOLDER)
      Group.new(folder: folder, label: label, documents: documents)
    end

    # The `# Name` that starts the folder's README.md; without one, the folder's name.
    def group_label(folder)
      readme = File.join(folder_path(folder), "README.md")
      return folder_name(folder) unless File.file?(readme)

      first = read_lines(readme).first.to_s
      unless first.match?(/\A# \S/)
        @warnings << "#{relative(readme)}:1: start the README with `# Group name` to name the group; it is called \"#{folder_name(folder)}\" after its folder"
        return folder_name(folder)
      end

      label = Header.plain_text(first.delete_prefix("# "))
      @errors << "#{relative(readme)}:1: the group name must not contain {{ or {%" if label.match?(/\{\{|\{%/)
      label
    rescue Error => e
      @errors << e.message
      folder_name(folder)
    end

    # email-templates becomes "Email Templates".
    def folder_name(folder)
      folder.split(/[-_]/).reject(&:empty?).map(&:capitalize).join(" ")
    end

    def skip(folder, reason)
      @skipped << [folder, reason]
      nil
    end

    def check_labels(groups)
      groups.group_by { |group| group.label.downcase }.each_value do |same|
        next if same.length < 2

        @errors << "#{same.map(&:folder).join(" and ")} have the same group name `#{same.first.label}`; give each folder its own"
      end
    end

    def read_documents(folder, label)
      documents = []
      Dir.children(folder_path(folder)).sort.each do |entry|
        next if entry.start_with?(".") || entry == "README.md"

        full = File.join(folder_path(folder), entry)
        if File.directory?(full)
          reject_nested(full)
        elsif entry.end_with?(".md")
          document = read_document(folder, label, full, entry)
          documents << document if document
        end
      end
      documents
    end

    # The Markdown files directly in the docs folder; folders are groups and are read above.
    def read_loose
      Dir.children(@checkout.docs_dir).sort.filter_map do |entry|
        full = File.join(@checkout.docs_dir, entry)
        next if entry.start_with?(".") || entry == "README.md" || !entry.end_with?(".md") || !File.file?(full)

        read_document(nil, nil, full, entry)
      end
    end

    def reject_nested(folder)
      count = Dir.glob("**/*.md", base: folder).length
      return if count.zero?

      @errors << "#{relative(folder)}: documents sit directly in their group folder, but this folder holds #{count} Markdown file(s)"
    end

    def read_document(folder, label, path, entry)
      unless entry.match?(FILENAME)
        @errors << "#{relative(path)}: rename the file to use only letters, digits, . - and _"
        return
      end

      lines = read_lines(path)
      header = Header.parse(lines, path: relative(path))
      Document.new(path: path, relative: relative(path), folder: folder, label: label, name: entry.delete_suffix(".md"),
                   header: header, lines: lines)
    rescue Error => e
      @errors << e.message
      nil
    end

    def check_permalinks(documents)
      seen = {}
      documents.each do |document|
        permalink = document.header.permalink
        unless permalink.start_with?(@config.permalink_prefix)
          @errors << "#{document.relative}:1: permalink #{permalink} must start with #{@config.permalink_prefix} (doc_imports.#{@config.name}.permalink_prefix)"
        end
        if (other = seen[permalink.chomp("/")])
          @errors << "#{document.relative}:1: permalink #{permalink} is already used by #{other.relative}"
        else
          seen[permalink.chomp("/")] = document
        end
      end
      documents.to_h { |document| [document.path, document.header.permalink] }
    end

    # The repository refers to a document by its file name alone, so a name must find exactly one document
    # (a group's README.md is not a document). Letter case is ignored, as `find -iname` and macOS do.
    def check_names(documents)
      seen = {}
      documents.each do |document|
        key = File.basename(document.path).downcase
        if (other = seen[key])
          @errors << "#{document.relative}:1: the file name #{File.basename(document.path)} is already used by #{other.relative}; " \
                     "documents are referred to by file name alone, so give each a unique name"
        else
          seen[key] = document
        end
      end
    end

    def render(document, permalinks)
      links = Links.new(path: document.path, root: @checkout.root, permalinks: permalinks, tree: @checkout.tree,
                        repo: @config.repo, ref: @checkout.sha || @config.ref, errors: @errors)
      start = document.header.body_start
      body = links.rewrite(document.lines[start..] || [], start + 1)
      "#{front_matter(document)}\n#{body.join("\n").rstrip}\n"
    end

    def front_matter(document)
      header = document.header
      data = {
        "layout" => "post", "title" => header.title, "description" => header.description, "permalink" => header.permalink,
        "categories" => @config.categories
      }
      data["topic_group"] = document.label if document.label
      # The folder owns topic_group even when the document has no group.
      data.merge!(header.fields.except(*data.keys, "topic_group"))
      note = "# Imported from #{@config.repo}/#{document.relative}; regenerated by scripts/import_repo_docs.rb, so edit it there."
      "---\n#{note}\n#{data.to_yaml(line_width: -1).delete_prefix("---\n")}---\n"
    end

    def warn_about(groups, documents)
      @warnings << "#{@config.repo}/#{@config.path} has no documents, so nothing is published" if documents.empty?
      groups.select { |group| group.documents.empty? }.each { |group| @warnings << "#{group.folder}/ has a README.md but no documents" }
      return unless @checkout.dirty

      @warnings << "#{@config.path}/ has uncommitted changes; repository links point at commit #{@checkout.sha[0, 7]}, so links to files that are not pushed yet will not work"
    end

    def read_lines(path)
      text = File.read(path, encoding: "bom|utf-8")
      raise Error, "#{relative(path)} is not valid UTF-8" unless text.valid_encoding?

      text.gsub("\r\n", "\n").split("\n", -1)
    end

    def folder_path(folder)
      File.join(@checkout.docs_dir, folder)
    end

    def relative(path)
      path.delete_prefix("#{@checkout.root}/")
    end

    def problems
      "#{@errors.length} problem#{"s" unless @errors.length == 1} in #{@config.repo}/#{@config.path}:\n#{@errors.map { |error| "  #{error}" }.join("\n")}"
    end
  end
end
