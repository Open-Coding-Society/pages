module RepoDocs
  # What a repository holds, for checking that a link target exists. Both kinds answer
  # `kind(path)` with "blob" (a file), "tree" (a folder) or nil, for a path relative to the
  # repository root. Names are matched exactly, so a link that only works on a case-insensitive
  # filesystem (macOS) is an error here instead of a dead link on Linux.

  # The files on disk: a local checkout, which may hold changes that are not committed yet.
  class FolderTree
    def initialize(root)
      @root = root
    end

    def kind(path)
      current = @root
      parts = path.split("/").reject(&:empty?)
      return nil if parts.first == ".git"

      parts.each do |part|
        return nil unless File.directory?(current) && Dir.children(current).include?(part)

        current = File.join(current, part)
      end
      File.directory?(current) ? "tree" : "blob"
    end
  end

  # The committed tree. A fetch checks out only the docs folder, so the files a document links
  # to (source code, the README) are not on disk, but the commit still lists every one of them.
  class CommitTree
    # listing is the output of `git ls-tree -r -t -z`: "<mode> <type> <object>\t<path>" entries.
    def initialize(listing)
      @kinds = { "" => "tree" }
      listing.b.force_encoding(Encoding::UTF_8).scrub.split("\0").each do |entry|
        info, path = entry.split("\t", 2)
        next if path.nil?

        # A submodule is listed as a commit; GitHub opens it as a folder.
        @kinds[path] = info.split(" ")[1] == "blob" ? "blob" : "tree"
      end
    end

    def kind(path)
      @kinds[path.split("/").reject(&:empty?).join("/")]
    end
  end
end
