# frozen_string_literal: true

require "fileutils"
require "json"
require "minitest/autorun"
require "tmpdir"
require_relative "../scripts/website_sync"

class WebsiteSyncTest < Minitest::Test
  def write(root, path, text)
    destination = File.join(root, path)
    FileUtils.mkdir_p(File.dirname(destination))
    File.write(destination, text)
  end

  def test_replaces_incoming_files_removes_only_previous_managed_files
    Dir.mktmpdir do |dir|
      source = File.join(dir, "source")
      target = File.join(dir, "target")
      FileUtils.mkdir_p([source, File.join(target, ".git")])
      write(source, "index.md", "new")
      write(source, WebsiteSync::MANIFEST, JSON.generate(["index.md", WebsiteSync::MANIFEST]))
      write(target, "index.md", "old")
      write(target, "removed.md", "old")
      write(target, "_projects/systems/courses/index.md", "old")
      write(target, "_projects/games/cs-pathway/index.md", "old")
      write(target, "_projects/systems/courses/personal.md", "keep")
      write(target, "personal.md", "keep")
      write(target, WebsiteSync::MANIFEST, JSON.generate(["index.md", "removed.md", "_projects/systems/courses/index.md", "_projects/games/cs-pathway/index.md", WebsiteSync::MANIFEST]))

      WebsiteSync.run(source, target)

      assert_equal "new", File.read(File.join(target, "index.md"))
      refute File.exist?(File.join(target, "removed.md"))
      refute File.exist?(File.join(target, "_projects/systems/courses/index.md"))
      refute File.exist?(File.join(target, "_projects/games/cs-pathway/index.md"))
      assert_equal "keep", File.read(File.join(target, "_projects/systems/courses/personal.md"))
      assert_equal "keep", File.read(File.join(target, "personal.md"))
    end
  end

  def test_rejects_unsafe_previous_paths_before_changing_files
    Dir.mktmpdir do |dir|
      source = File.join(dir, "source")
      target = File.join(dir, "target")
      FileUtils.mkdir_p([source, File.join(target, ".git")])
      write(source, "index.md", "new")
      write(source, WebsiteSync::MANIFEST, JSON.generate(["index.md", WebsiteSync::MANIFEST]))
      write(target, "index.md", "old")
      write(target, WebsiteSync::MANIFEST, JSON.generate(["../outside"]))

      assert_raises(RuntimeError) { WebsiteSync.run(source, target) }
      assert_equal "old", File.read(File.join(target, "index.md"))
    end
  end

  def test_refuses_to_follow_a_target_symlink
    Dir.mktmpdir do |dir|
      source = File.join(dir, "source")
      target = File.join(dir, "target")
      outside = File.join(dir, "outside")
      FileUtils.mkdir_p([source, File.join(target, ".git"), outside])
      write(source, "assets/file.txt", "new")
      write(source, WebsiteSync::MANIFEST, JSON.generate(["assets/file.txt", WebsiteSync::MANIFEST]))
      File.symlink(outside, File.join(target, "assets"))

      assert_raises(RuntimeError) { WebsiteSync.run(source, target) }
      refute File.exist?(File.join(outside, "file.txt"))
    end
  end
end
