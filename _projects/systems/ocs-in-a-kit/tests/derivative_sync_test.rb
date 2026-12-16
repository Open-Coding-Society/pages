# frozen_string_literal: true

require "fileutils"
require "json"
require "minitest/autorun"
require "open3"
require "tmpdir"
require_relative "../scripts/derivative_sync"

class DerivativeSyncTest < Minitest::Test
  WEBSITE_MANIFEST = DerivativeSync::MANIFESTS.fetch("website")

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
      write(source, WEBSITE_MANIFEST, JSON.generate(["index.md", WEBSITE_MANIFEST]))
      write(target, "index.md", "old")
      write(target, "removed.md", "old")
      write(target, "_projects/systems/courses/index.md", "old")
      write(target, "_projects/games/cs-pathway/index.md", "old")
      write(target, "_projects/systems/courses/personal.md", "keep")
      write(target, "personal.md", "keep")
      write(target, WEBSITE_MANIFEST, JSON.generate(["index.md", "removed.md", "_projects/systems/courses/index.md", "_projects/games/cs-pathway/index.md", WEBSITE_MANIFEST]))

      script = File.expand_path("../scripts/derivative_sync.rb", __dir__)
      _, error, status = Open3.capture3("ruby", script, "website", source, target)
      assert status.success?, error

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
      write(source, WEBSITE_MANIFEST, JSON.generate(["index.md", WEBSITE_MANIFEST]))
      write(target, "index.md", "old")
      write(target, WEBSITE_MANIFEST, JSON.generate(["../outside"]))

      assert_raises(RuntimeError) { DerivativeSync.run(source, target, kit: "website") }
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
      write(source, WEBSITE_MANIFEST, JSON.generate(["assets/file.txt", WEBSITE_MANIFEST]))
      File.symlink(outside, File.join(target, "assets"))

      assert_raises(RuntimeError) { DerivativeSync.run(source, target, kit: "website") }
      refute File.exist?(File.join(outside, "file.txt"))
    end
  end

  def test_business_sync_removes_only_business_managed_files
    Dir.mktmpdir do |dir|
      source = File.join(dir, "source")
      target = File.join(dir, "target")
      FileUtils.mkdir_p([source, File.join(target, ".git")])
      manifest = DerivativeSync::MANIFESTS.fetch("business")
      write(source, "index.md", "business")
      write(source, manifest, JSON.generate(["index.md", manifest]))
      write(target, "index.md", "old")
      write(target, "removed.md", "old")
      write(target, ".github/workflows/jekyll.yml", "business deployment")
      write(target, ".website-managed-files.json", JSON.generate(["untouched.md"]))
      write(target, "untouched.md", "keep")
      write(target, manifest, JSON.generate(["index.md", "removed.md", manifest]))

      DerivativeSync.run(source, target, kit: "business")

      assert_equal "business", File.read(File.join(target, "index.md"))
      refute File.exist?(File.join(target, "removed.md"))
      assert_equal "business deployment", File.read(File.join(target, ".github/workflows/jekyll.yml"))
      assert_equal "keep", File.read(File.join(target, "untouched.md"))
    end
  end

  def test_business_sync_rejects_an_unsafe_previous_manifest
    Dir.mktmpdir do |dir|
      source = File.join(dir, "source")
      target = File.join(dir, "target")
      FileUtils.mkdir_p([source, File.join(target, ".git")])
      manifest = DerivativeSync::MANIFESTS.fetch("business")
      write(source, "index.md", "new")
      write(source, manifest, JSON.generate(["index.md", manifest]))
      write(target, "index.md", "old")
      write(target, manifest, JSON.generate(["../outside"]))

      assert_raises(RuntimeError) { DerivativeSync.run(source, target, kit: "business") }
      assert_equal "old", File.read(File.join(target, "index.md"))
    end
  end
end
