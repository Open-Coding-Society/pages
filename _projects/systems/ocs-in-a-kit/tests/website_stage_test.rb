# frozen_string_literal: true

require "fileutils"
require "json"
require "minitest/autorun"
require "open3"
require "tmpdir"
require "yaml"

class WebsiteStageTest < Minitest::Test
  SCRIPT = File.expand_path("../scripts/website_stage.rb", __dir__)
  ROOT = File.expand_path("../../../..", __dir__)

  def test_stages_the_website_preview_with_shared_sources_and_a_managed_file_list
    Dir.mktmpdir do |dir|
      destination = File.join(dir, "website")
      output, error, status = Open3.capture3("ruby", SCRIPT, destination)

      assert status.success?, error
      assert_includes output, "must be built and reviewed"
      assert_equal File.read(File.join(ROOT, "_projects/lessons/about/examples/about.md")),
                   File.read(File.join(destination, "navigation/about.md"))
      assert File.file?(File.join(destination, "_projects/lessons/about/_includes/about-example.html"))
      assert_equal File.read(File.join(ROOT, "_projects/systems/ocs-in-a-kit/website/index.md")),
                   File.read(File.join(destination, "index.md"))
      about = YAML.safe_load(File.read(File.join(destination, "navigation/about.md")).split("---", 3)[1])
      (about.fetch("gallery_images") + ["familytree.png"]).each do |image|
        assert File.file?(File.join(destination, "_projects/lessons/about/images", image)), image
      end
      assert Dir.exist?(File.join(destination, "images"))
      assert File.file?(File.join(destination, "_projects/systems/ui-builder/pages/editor.md"))
      assert File.file?(File.join(destination, "_projects/systems/ui-builder/distribution.json"))
      assert File.file?(File.join(destination, "_projects/systems/ui-builder/data/ui_builder_school.yml"))
      assert File.file?(File.join(destination, "_projects/systems/gamebuilder/index.md"))
      assert File.file?(File.join(destination, "_projects/systems/gamebuilder/distribution.json"))
      assert File.file?(File.join(destination, "_projects/systems/ocs-in-a-kit/website/README.md"))
      assert File.file?(File.join(destination, "_projects/systems/ocs-in-a-kit/scripts/website_sync.rb"))
      assert File.file?(File.join(destination, "_projects/systems/gamebuilder/images/bg/desert.png"))
      templates = JSON.parse(File.read(File.join(destination, "_projects/systems/gamebuilder/js/game-templates.json")))
      templates.each do |template|
        template.fetch("assets", {}).each_value do |items|
          items.each do |item|
            prefix = "/images/projects/gamebuilder/"
            assert item.fetch("src").start_with?(prefix), item.fetch("src")
            assert File.file?(File.join(destination, "_projects/systems/gamebuilder/images", item.fetch("src").delete_prefix(prefix))), item.fetch("src")
          end
        end
      end
      assert File.file?(File.join(destination, "_projects/games/gamify/levels/GameLevelDesert.js"))
      assert File.file?(File.join(destination, "_projects/games/gamify/images/desert.png"))
      assert File.file?(File.join(destination, "_projects/games/gamify/images/lessons/github-vscode-session.png"))
      assert File.file?(File.join(destination, "_projects/games/gamify/index.ipynb"))
      assert File.file?(File.join(destination, "assets/js/GameEnginev1.1/essentials/Player.js"))
      assert File.file?(File.join(destination, "assets/js/vendor/acorn-LICENSE"))
      refute File.exist?(File.join(destination, "_posts"))
      config = YAML.safe_load_file(File.join(destination, "_config.yml"))
      assert_equal %w[index.md navigation/projects/topics/topics.md navigation/about.md], config.fetch("minima").fetch("nav_pages")
      preview = YAML.safe_load_file(File.join(destination, "_projects/systems/ocs-in-a-kit/website/_config.preview.yml"))
      assert_equal false, preview.fetch("website_preview")
      assert_equal config.fetch("minima").fetch("nav_pages"), preview.fetch("minima").fetch("nav_pages")
      managed = JSON.parse(File.read(File.join(destination, ".website-managed-files.json")))
      %w[README.md index.md _config.yml _projects/.makeprojects .github/workflows/jekyll-gh-pages.yml
         .website-managed-files.json navigation/about.md].each { |path| assert_includes managed, path }
    end
  end

  def test_refuses_to_change_an_existing_destination
    Dir.mktmpdir do |dir|
      marker = File.join(dir, "keep")
      File.write(marker, "keep")
      _, error, status = Open3.capture3("ruby", SCRIPT, dir)

      refute status.success?
      assert_includes error, "destination already exists"
      assert_equal "keep", File.read(marker)
      assert_equal ["keep"], Dir.children(dir)
    end
  end
end
