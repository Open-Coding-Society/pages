#!/usr/bin/env ruby
# frozen_string_literal: true

require "fileutils"
require "json"
require "open3"
require "yaml"

ROOT = File.expand_path("../../../..", __dir__)
REGISTRY = "_projects/.makeprojects"
KIT = "_projects/systems/ocs-in-a-kit"
KITS = %w[website business education].freeze
COMMON = %w[
  .gitignore .hintrc 404.html Gemfile Gemfile_Patch.rb LICENSE Makefile
  requirements.txt apple-touch-icon.png favicon-16x16.png favicon-32x32.png favicon.ico
  _data _includes _layouts _sass _themes assets images scripts
  _projects/_template
].freeze
# What every kit's _config.preview.yml has to decide. Any other setting in that file is copied too.
REQUIRED_SETTINGS = %w[spring courses_enabled messages_enabled profile_enabled personas_enabled school_verification_enabled].freeze
OPTIONAL_SASS_IMPORTS = {
  "systems/blogs" => %w[lesson-player],
  "systems/courses" => %w[announcement-calendar timeline],
  "systems/grades" => %w[projects/grades/submissions projects/grades/analytics-dashboard projects/grades/view-grades projects/grades/retrospective],
  "systems/profile" => %w[projects/profile/profile-gist-connection]
}.freeze

def fail_with(message)
  warn "Derivative staging: #{message}"
  exit 1
end

fail_with("usage: ruby #{__FILE__} #{KITS.join('|')} NEW_DIRECTORY") unless ARGV.length == 2 && KITS.include?(ARGV.first)
kit, directory = ARGV
manifest = ".#{kit}-managed-files.json"
destination = File.expand_path(directory)
fail_with("destination already exists: #{destination}") if File.exist?(destination) || File.symlink?(destination)
parent = File.dirname(destination)
fail_with("destination parent does not exist: #{parent}") unless File.directory?(parent)
destination = File.join(File.realpath(parent), File.basename(destination))
fail_with("destination must be outside the Pages checkout") if destination == ROOT || destination.start_with?("#{ROOT}/")

registry = File.readlines(File.join(ROOT, REGISTRY), chomp: true)
projects = registry.filter_map do |line|
  next if line.strip.empty? || line.lstrip.start_with?("#")

  path, tags = line.split(":", 2)
  path if tags.to_s.split(",").include?(kit)
end
projects.uniq!
sources = COMMON + projects.map { |project| "_projects/#{project}" }
sources.concat(Dir.glob(File.join(ROOT, "_projects/*/_includes")).map { |path| path.delete_prefix("#{ROOT}/") })
files, errors, status = Open3.capture3("git", "-C", ROOT, "ls-files", "-z", "--", *sources)
fail_with("cannot list tracked sources: #{errors.strip}") unless status.success?
files = files.split("\0")
missing = projects.reject { |project| files.any? { |file| file.start_with?("_projects/#{project}/") } }
fail_with("no tracked files for projects: #{missing.join(', ')}") unless missing.empty?

Dir.mkdir(destination)
managed = []
copy = lambda do |source, target = source|
  input = File.join(ROOT, source)
  fail_with("source is missing or is a symlink: #{source}") unless File.file?(input) && !File.symlink?(input)

  output = File.join(destination, target)
  FileUtils.mkdir_p(File.dirname(output))
  FileUtils.copy_file(input, output)
  File.chmod(File.stat(input).mode & 0o777, output)
  managed << target
end
files.each { |file| copy.call(file) }
{
  "_projects/systems/blogs/layouts/blogs.html" => "_layouts/blogs.html",
  "_projects/systems/blogs/layouts/post.html" => "_layouts/post.html",
  "_projects/systems/blogs/_includes/blog-catalog.html" => "_includes/blog-catalog.html",
  "_projects/systems/blogs/_includes/post_list_image_card.html" => "_includes/post_list_image_card.html",
  "_projects/systems/blogs/js/post-search.js" => "assets/js/blogs/post-search.js",
  "_projects/systems/blogs/js/lesson-completion.js" => "assets/js/lesson-completion.js",
  "_projects/systems/blogs/js/lesson-completion-bigsix.js" => "assets/js/lesson-completion-bigsix.js",
  "_projects/systems/blogs/sass/blogs.scss" => "_sass/open-coding/blogs.scss",
  "_projects/systems/courses/reader/redirect.html" => "_layouts/projects/courses/reader-redirect.html"
}.each { |source, target| copy.call(source, target) }
sass_path = File.join(destination, "_sass/open-coding/_main.scss")
sass = File.read(sass_path)
OPTIONAL_SASS_IMPORTS.each do |project, imports|
  next if projects.include?(project)

  imports.each do |import|
    line = %(@import "#{import}";\n)
    fail_with("expected one Sass import for #{project}: #{import}") unless sass.scan(line).length == 1
    sass = sass.sub(line, "")
  end
end
File.write(sass_path, sass)
copy.call("#{KIT}/#{kit}/index.md", "index.md")
copy.call("#{KIT}/#{kit}/README.md", "README.md")
if kit == "website"
  copy.call("_projects/lessons/newbies/examples/about.md", "navigation/about.md")
  copy.call("#{KIT}/website/jekyll-gh-pages.yml", ".github/workflows/jekyll-gh-pages.yml")
end

selected = registry.select do |line|
  !line.strip.empty? && !line.lstrip.start_with?("#") && projects.include?(line.split(":", 2).first)
end
File.write(File.join(destination, REGISTRY), "# #{kit.capitalize} trial projects\n#{selected.join("\n")}\n")
managed << REGISTRY

config = YAML.safe_load_file(File.join(ROOT, "_config.yml"))
config["github_repo"] = kit
config["baseurl"] = "/#{kit}"
preview = YAML.safe_load_file(File.join(ROOT, KIT, kit, "_config.preview.yml"))
missing_settings = REQUIRED_SETTINGS - preview.keys
fail_with("#{kit}/_config.preview.yml doesn't set: #{missing_settings.join(', ')}") unless missing_settings.empty?
config.merge!(preview.reject { |key, _| key == "minima" || key == "#{kit}_preview" })
navigation = preview.fetch("minima").fetch("nav_pages").dup
navigation[0] = "index.md"
navigation[-1] = "navigation/about.md" if kit == "website"
config.fetch("minima")["nav_pages"] = navigation
File.write(File.join(destination, "_config.yml"), YAML.dump(config))
managed << "_config.yml"
# Pages' login and profile link to /support, whose Pages version needs a school Google account.
copy.call("#{KIT}/shared/support.md", "navigation/support.md") if config["spring"]
# Pages runs at a domain root; a kit runs under its base path, and may not have Messages.
web_manifest = JSON.parse(File.read(File.join(ROOT, "manifest.json")))
web_manifest["start_url"] = config["messages_enabled"] ? "/#{kit}/dm" : "/#{kit}/"
web_manifest["scope"] = "/#{kit}/"
web_manifest["icons"].each { |icon| icon["src"] = "/#{kit}#{icon["src"]}" }
File.write(File.join(destination, "manifest.json"), JSON.pretty_generate(web_manifest) + "\n")
managed << "manifest.json"
managed << manifest
File.write(File.join(destination, manifest), JSON.pretty_generate(managed.uniq.sort) + "\n")

puts "Staged #{managed.uniq.length} files in #{destination}."
puts "The staged site must be built and reviewed before it is published."
