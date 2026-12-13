#!/usr/bin/env ruby
# frozen_string_literal: true

require "fileutils"
require "json"
require "open3"
require "yaml"

ROOT = File.expand_path("../../../..", __dir__)
REGISTRY = "_projects/.makeprojects"
KIT = "_projects/systems/ocs-in-a-kit"
COMMON = %w[
  .gitignore .hintrc 404.html Gemfile Gemfile_Patch.rb LICENSE Makefile
  requirements.txt _data _includes _layouts _sass _themes assets images scripts
  _projects/_template
].freeze
MANIFEST = ".website-managed-files.json"

def fail_with(message)
  warn "Website staging: #{message}"
  exit 1
end

fail_with("usage: ruby #{__FILE__} NEW_DIRECTORY") unless ARGV.length == 1
destination = File.expand_path(ARGV.first)
fail_with("destination already exists: #{destination}") if File.exist?(destination) || File.symlink?(destination)
parent = File.dirname(destination)
fail_with("destination parent does not exist: #{parent}") unless File.directory?(parent)
destination = File.join(File.realpath(parent), File.basename(destination))
fail_with("destination must be outside the Pages checkout") if destination == ROOT || destination.start_with?("#{ROOT}/")

registry = File.readlines(File.join(ROOT, REGISTRY), chomp: true)
projects = registry.filter_map do |line|
  next if line.strip.empty? || line.lstrip.start_with?("#")

  path, tags = line.split(":", 2)
  path if (tags.to_s.split(",") & %w[dev website]).any?
end
projects << "systems/ocs-in-a-kit"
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
%w[
  website/README.md website/jekyll-gh-pages.yml scripts/website_sync.rb tests/website_sync_test.rb
].each { |path| copy.call("#{KIT}/#{path}") }
copy.call("#{KIT}/website/index.md", "index.md")
copy.call("_projects/lessons/about/examples/about.md", "navigation/about.md")
copy.call("#{KIT}/website/README.md", "README.md")
copy.call("#{KIT}/website/jekyll-gh-pages.yml", ".github/workflows/jekyll-gh-pages.yml")

selected = registry.select do |line|
  !line.strip.empty? && !line.lstrip.start_with?("#") && projects.include?(line.split(":", 2).first)
end
selected << "systems/ocs-in-a-kit" unless selected.any? { |line| line.split(":", 2).first == "systems/ocs-in-a-kit" }
File.write(File.join(destination, REGISTRY), "# Website trial projects\n#{selected.join("\n")}\n")
managed << REGISTRY

config = YAML.safe_load_file(File.join(ROOT, "_config.yml"))
config["github_repo"] = "website"
config["baseurl"] = "/website"
navigation = %w[index.md navigation/projects/topics/topics.md navigation/about.md]
config.fetch("minima")["nav_pages"] = navigation
File.write(File.join(destination, "_config.yml"), YAML.dump(config))
managed << "_config.yml"
preview_config = "#{KIT}/website/_config.preview.yml"
File.write(File.join(destination, preview_config), YAML.dump("website_preview" => false, "minima" => { "nav_pages" => navigation }))
managed << preview_config
managed << MANIFEST
File.write(File.join(destination, MANIFEST), JSON.pretty_generate(managed.uniq.sort) + "\n")

puts "Staged #{managed.uniq.length} files in #{destination}."
puts "The staged site must be built and reviewed before it is published."
