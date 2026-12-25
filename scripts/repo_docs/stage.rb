require "fileutils"

module RepoDocs
  # Makes a folder hold exactly the given files. Only files whose content changed are written, so
  # a file watcher sees real edits and nothing else.
  class Stage
    def initialize(dir)
      @dir = dir
    end

    # files maps a path relative to the folder to its content. Returns [written, removed] counts.
    def sync(files)
      FileUtils.mkdir_p(@dir)
      stale = existing_files - files.keys
      stale.each { |path| File.delete(File.join(@dir, path)) }
      written = files.count { |path, content| write(path, content) }
      prune_empty_folders
      [written, stale.length]
    end

    private

    def existing_files
      Dir.glob("**/*", File::FNM_DOTMATCH, base: @dir).select { |path| File.file?(File.join(@dir, path)) }
    end

    def write(path, content)
      full = File.join(@dir, path)
      return false if File.file?(full) && File.binread(full) == content.b

      FileUtils.mkdir_p(File.dirname(full))
      File.write(full, content)
      true
    end

    # "**/*/" skips the folder itself; "**/" would list it too, and an empty stage must not be removed.
    def prune_empty_folders
      Dir.glob("**/*/", base: @dir).sort_by { |path| -path.count("/") }.each do |path|
        folder = File.join(@dir, path)
        Dir.rmdir(folder) if Dir.empty?(folder)
      end
    end
  end
end
