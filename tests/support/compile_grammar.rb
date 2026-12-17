# Compiles the whole ocs__ grammar the way the site build does (Ruby Sass 3.7.4, Jekyll's
# compiler) and prints the CSS, for tests/ocs_*.test.mjs. Partials that only a full build
# generates (git-ignored, such as projects/all) are replaced by empty stand-ins, and the capstone
# primitives load after the grammar, as _sass/minima/custom-styles.scss loads them.
# Usage: ruby -E UTF-8:UTF-8 tests/support/compile_grammar.rb <repo root> <scratch folder>
require "sass"
require "fileutils"

# The Sass files git counts as source: tracked, or new and not ignored. Empty without git.
def source_files(root)
  out = IO.popen(["git", "-C", root, "ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", "_sass"],
                 err: File::NULL, &:read)
  $?.success? ? out.split("\0") : []
rescue SystemCallError
  []
end

root = File.expand_path(ARGV.fetch(0))
stub = File.expand_path(ARGV.fetch(1))
FileUtils.mkdir_p(stub)

# After a full build the generated partials exist too, with every project's own styles in them,
# and the tests would read those as grammar. Compile a copy of the source files instead, so a
# built checkout compiles the same grammar as a bare one.
sources = source_files(root)
unless sources.empty?
  copy = File.join(stub, "source")
  sources.each do |path|
    next unless File.file?(File.join(root, path))
    FileUtils.mkdir_p(File.join(copy, File.dirname(path)))
    FileUtils.cp(File.join(root, path), File.join(copy, path))
  end
  root = copy
end

main = File.read(File.join(root, "_sass/open-coding/_main.scss"))
main.scan(/^@import\s+"([^"]+)";/).flatten.each do |name|
  dir = File.dirname(name)
  base = File.basename(name)
  found = [File.join(root, "_sass/open-coding"), File.join(root, "_sass")].any? do |prefix|
    ["_#{base}.scss", "#{base}.scss", "_#{base}", base].any? { |file| File.file?(File.join(prefix, dir, file)) }
  end
  next if found
  path = File.join(stub, dir, "_#{base}.scss")
  FileUtils.mkdir_p(File.dirname(path))
  File.write(path, "// stand-in for a generated partial\n")
end

entry = File.join(stub, "entry.scss")
File.write(entry, <<~SCSS)
  @import "root-color-map";
  @import "open-coding/main";
  @import "open-coding/elements/capstone/main";
  @import "open-coding/elements/capstone/checklists";
  @import "open-coding/elements/capstone/status-pills";
SCSS

print Sass::Engine.for_file(entry, syntax: :scss, style: :expanded,
                            load_paths: [stub, File.join(root, "_sass")], cache: false).render
