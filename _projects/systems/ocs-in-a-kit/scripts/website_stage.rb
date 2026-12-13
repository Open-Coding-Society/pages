#!/usr/bin/env ruby
# frozen_string_literal: true

require "fileutils"
require "open3"

ROOT = File.expand_path("../../../..", __dir__)
SOURCES = %w[
  LICENSE
  _includes/runners
  _sass/open-coding
  assets/js/GameEnginev1
  assets/js/GameEnginev1.1
  assets/js/pages/runners
  assets/js/vendor/acorn.mjs
  assets/js/vendor/acorn-LICENSE
  assets/js/vendor/README.md
  _projects/games/gamify
  _projects/systems/gamebuilder
  _projects/systems/ui-builder
].freeze
ABOUT = "_projects/lessons/about/examples/about.md"
ABOUT_INCLUDE = "_projects/lessons/about/_includes/about-example.html"
ABOUT_DISTRIBUTION = "_projects/lessons/about/distribution.json"
INDEX = "_projects/systems/ocs-in-a-kit/website/index.md"

def fail_with(message)
  warn "Website staging: #{message}"
  exit 1
end

fail_with("usage: ruby _projects/systems/ocs-in-a-kit/scripts/website_stage.rb NEW_DIRECTORY") unless ARGV.length == 1
destination = File.expand_path(ARGV.first)
fail_with("destination already exists: #{destination}") if File.exist?(destination) || File.symlink?(destination)
parent = File.dirname(destination)
fail_with("destination parent does not exist: #{parent}") unless File.directory?(parent)
resolved_parent = File.realpath(parent)
resolved_destination = File.join(resolved_parent, File.basename(destination))
fail_with("destination must be outside the Pages checkout") if resolved_destination == ROOT || resolved_destination.start_with?("#{ROOT}/")

files, errors, status = Open3.capture3("git", "-C", ROOT, "ls-files", "-z", "--", *SOURCES)
fail_with("cannot list tracked sources: #{errors.strip}") unless status.success?
files = files.split("\0").reject do |path|
  (path.split("/") & %w[test tests]).any? ||
    (path.start_with?("_projects/systems/gamebuilder/notebooks/") && path.end_with?(".ipynb"))
end
missing = SOURCES.reject { |source| files.any? { |file| file == source || file.start_with?("#{source}/") } }
fail_with("no tracked files for: #{missing.join(', ')}") unless missing.empty?
files.concat([ABOUT, ABOUT_INCLUDE, ABOUT_DISTRIBUTION, INDEX])
%w[
  _projects/games/gamify/images
  _projects/lessons/about/images
  _projects/systems/gamebuilder/images
].each do |directory|
  images = Dir.glob(File.join(ROOT, directory, "**", "*")).select { |path| File.file?(path) }
  fail_with("no images in #{directory}") if images.empty?
  files.concat(images.map { |path| path.delete_prefix("#{ROOT}/") })
end
files.uniq!
files.each do |path|
  absolute = File.join(ROOT, path)
  fail_with("source is missing or is a symlink: #{path}") unless File.file?(absolute) && !File.symlink?(absolute)
end

Dir.mkdir(resolved_destination)
files.each do |path|
  target = case path
           when ABOUT then "navigation/about.md"
           when INDEX then "index.md"
           else path
           end
  output = File.join(resolved_destination, target)
  FileUtils.mkdir_p(File.dirname(output))
  FileUtils.copy_file(File.join(ROOT, path), output)
end

puts "Staged #{files.length} source files in #{resolved_destination}."
puts "This is an incomplete source bundle, not a buildable or publishable Website preview."
