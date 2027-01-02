# frozen_string_literal: true

require "fileutils"
require "json"
require "minitest/autorun"
require "open3"
require "tmpdir"
require "yaml"

class DerivativeStageTest < Minitest::Test
  SCRIPT = File.expand_path("../scripts/derivative_stage.rb", __dir__)
  ROOT = File.expand_path("../../../..", __dir__)

  def test_stages_the_website_preview_with_shared_sources_and_a_managed_file_list
    Dir.mktmpdir do |dir|
      destination = File.join(dir, "website")
      output, error, status = Open3.capture3("ruby", SCRIPT, "website", destination)

      assert status.success?, error
      assert_includes output, "must be built and reviewed"
      assert_equal File.read(File.join(ROOT, "_projects/lessons/newbies/examples/about.md")),
                   File.read(File.join(destination, "navigation/about.md"))
      assert File.file?(File.join(destination, "_projects/lessons/newbies/_includes/about-example.html"))
      assert File.file?(File.join(destination, "_projects/lessons/newbies/index.md"))
      assert File.file?(File.join(destination, "_projects/lessons/newbies/notebooks/2026-12-02-about-builder-lesson.ipynb"))
      assert File.file?(File.join(destination, "_projects/lessons/newbies/docs/2023-08-23-github_pages-markdown.md"))
      refute Dir.exist?(File.join(destination, "_projects/lessons/flask"))
      assert_equal File.read(File.join(ROOT, "_projects/systems/ocs-in-a-kit/website/index.md")),
                   File.read(File.join(destination, "index.md"))
      about = YAML.safe_load(File.read(File.join(destination, "navigation/about.md")).split("---", 3)[1])
      (about.fetch("gallery_images") + ["familytree.png"]).each do |image|
        assert File.file?(File.join(destination, "_projects/lessons/newbies/about-images", image)), image
      end
      assert Dir.exist?(File.join(destination, "images"))
      assert File.file?(File.join(destination, "_projects/systems/ui-builder/pages/editor.md"))
      assert File.file?(File.join(destination, "_projects/systems/ui-builder/distribution.json"))
      assert File.file?(File.join(destination, "_projects/systems/ui-builder/data/ui_builder_school.yml"))
      assert File.file?(File.join(destination, "_projects/systems/gamebuilder/index.md"))
      assert File.file?(File.join(destination, "_projects/systems/gamebuilder/distribution.json"))
      assert File.file?(File.join(destination, "_projects/systems/gamebuilder/_includes/gamebuilder-menu.html"))
      %w[onboarding class_manage grades events blogs calls help-desk ocs-in-a-kit courses messages].each do |project|
        refute Dir.exist?(File.join(destination, "_projects/systems", project)), project
      end
      %w[login microblog profile topics].each do |project|
        assert Dir.exist?(File.join(destination, "_projects/systems", project)), project
      end
      refute Dir.exist?(File.join(destination, "_projects/games/cs-pathway"))
      refute Dir.exist?(File.join(destination, "_projects/games/racing-game"))
      refute Dir.exist?(File.join(destination, "_projects/games/platformer3x"))
      assert File.file?(File.join(destination, "_projects/systems/gamebuilder/images/bg/desert.png"))
      %w[deerMaleCalciumtrice.png tux.png narwhal_boss.png santa.png].each do |name|
        assert File.file?(File.join(destination, "_projects/systems/gamebuilder/images/templates/platform/sprites", name)), name
      end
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
      sass = File.read(File.join(destination, "_sass/open-coding/_main.scss"))
      assert_includes sass, '@import "blogs";'
      refute_includes sass, '@import "announcement-calendar";'
      refute_includes sass, '@import "projects/grades/submissions";'
      assert_includes sass, '@import "projects/profile/profile-gist-connection";'
      assert_includes sass, '@import "projects/microblog/microblog";'
      refute File.exist?(File.join(destination, "_posts"))
      config = YAML.safe_load_file(File.join(destination, "_config.yml"))
      assert_equal %w[index.md navigation/projects/topics/topics.md navigation/about.md], config.fetch("minima").fetch("nav_pages")
      assert_equal false, config["courses_enabled"]
      assert_equal false, config["messages_enabled"]
      assert_equal false, config["spring"]
      assert_equal true, config["profile_enabled"]
      assert_equal false, config["personas_enabled"]
      assert_equal false, config["school_verification_enabled"]
      assert_equal false, config["ocs_ai_url"]
      refute config.key?("website_preview")
      projects = File.readlines(File.join(destination, "_projects/.makeprojects"), chomp: true)
                     .reject { |line| line.empty? || line.start_with?("#") }.map { |line| line.split(":").first }
      assert_equal %w[games/gamify lessons/newbies systems/profile systems/login systems/microblog systems/runners systems/topics systems/gamebuilder systems/ui-builder systems/tour], projects
      _, publish_error, published = Open3.capture3("ruby", File.join(destination, "scripts/publish_project.rb"),
                                                    "publish", File.join(destination, "_projects/lessons/newbies"), destination)
      assert published.success?, publish_error
      assert File.file?(File.join(destination, "_includes/projects/about/about-example.html"))
      assert File.file?(File.join(destination, "images/projects/about/familytree.png"))
      managed = JSON.parse(File.read(File.join(destination, ".website-managed-files.json")))
      %w[README.md index.md _config.yml _projects/.makeprojects .github/workflows/jekyll-gh-pages.yml
         .website-managed-files.json navigation/about.md].each { |path| assert_includes managed, path }
      refute managed.any? { |path| path.start_with?("_projects/systems/onboarding/") }
      assert_includes managed, "_layouts/projects/courses/reader-redirect.html"
      assert_includes managed, "_includes/blog-catalog.html"
      assert_equal File.read(File.join(ROOT, "_projects/systems/blogs/layouts/post.html")),
                   File.read(File.join(destination, "_layouts/post.html"))
      assert_includes managed, "_layouts/post.html"
      %w[lesson-completion.js lesson-completion-bigsix.js].each do |file|
        assert_includes managed, "assets/js/#{file}"
        assert File.file?(File.join(destination, "assets/js", file))
      end
    end
  end

  def test_refuses_to_change_an_existing_destination
    Dir.mktmpdir do |dir|
      marker = File.join(dir, "keep")
      File.write(marker, "keep")
      _, error, status = Open3.capture3("ruby", SCRIPT, "website", dir)

      refute status.success?
      assert_includes error, "destination already exists"
      assert_equal "keep", File.read(marker)
      assert_equal ["keep"], Dir.children(dir)
    end
  end

  def test_stages_business_with_its_selected_projects_and_spring
    Dir.mktmpdir do |dir|
      destination = File.join(dir, "business")
      _, error, status = Open3.capture3("ruby", SCRIPT, "business", destination)
      assert status.success?, error

      config = YAML.safe_load_file(File.join(destination, "_config.yml"))
      assert_equal true, config.fetch("spring")
      assert_equal false, config.fetch("courses_enabled")
      assert_equal true, config.fetch("messages_enabled")
      assert_equal true, config.fetch("profile_enabled")
      assert_equal true, config.fetch("personas_enabled")
      assert_equal false, config.fetch("school_verification_enabled")
      assert_equal "https://ai.opencodingsociety.com", config.fetch("ocs_ai_url")
      assert_equal "/business", config.fetch("baseurl")
      %w[calendar events microblog messages calls scraper gamebuilder ui-builder profile runners].each do |project|
        assert Dir.exist?(File.join(destination, "_projects/systems", project)), project
      end
      refute Dir.exist?(File.join(destination, "_projects/systems/courses"))
      refute Dir.exist?(File.join(destination, "_projects/lessons/newbies"))
      refute Dir.exist?(File.join(destination, "_projects/lessons/flask"))
      refute Dir.exist?(File.join(destination, "_projects/games/platformer3x"))
      assert File.file?(File.join(destination, "_projects/systems/scraper/distribution.json"))
      _, publish_error, published = Open3.capture3("ruby", File.join(destination, "scripts/publish_project.rb"),
                                                    "publish", File.join(destination, "_projects/systems/scraper"), destination)
      assert published.success?, publish_error
      assert File.file?(File.join(destination, "_posts/projects/scraper/2026-04-15-scraper-index.md"))
      assert File.file?(File.join(destination, ".business-managed-files.json"))
      refute File.exist?(File.join(destination, ".website-managed-files.json"))
      refute File.exist?(File.join(destination, ".github/workflows/jekyll-gh-pages.yml"))
    end
  end

  def test_stages_education_with_classroom_projects_courses_and_spring
    Dir.mktmpdir do |dir|
      destination = File.join(dir, "education")
      _, error, status = Open3.capture3("ruby", SCRIPT, "education", destination)
      assert status.success?, error

      config = YAML.safe_load_file(File.join(destination, "_config.yml"))
      assert_equal "education", config.fetch("github_repo")
      assert_equal "/education", config.fetch("baseurl")
      assert_equal true, config.fetch("spring")
      assert_equal true, config.fetch("courses_enabled")
      assert_equal true, config.fetch("messages_enabled")
      assert_equal true, config.fetch("profile_enabled")
      assert_equal true, config.fetch("personas_enabled")
      assert_equal false, config.fetch("school_verification_enabled")
      assert_equal true, config.fetch("calls").fetch("enabled")
      assert_equal %w[index.md navigation/projects/courses/course.md navigation/projects/topics/topics.md
                      navigation/projects/grades/index.md navigation/projects/calendar/index.md],
                   config.fetch("minima").fetch("nav_pages")
      assert_equal File.read(File.join(ROOT, "_projects/systems/ocs-in-a-kit/education/index.md")),
                   File.read(File.join(destination, "index.md"))
      assert_equal File.read(File.join(ROOT, "_projects/systems/ocs-in-a-kit/education/README.md")),
                   File.read(File.join(destination, "README.md"))
      %w[courses blogs grades class_manage help-desk lesson-feedback calendar events messages calls microblog
         profile login runners topics gamebuilder ui-builder].each do |project|
        assert Dir.exist?(File.join(destination, "_projects/systems", project)), project
      end
      %w[python flask java javascript lesson-builder].each do |lesson|
        assert Dir.exist?(File.join(destination, "_projects/lessons", lesson)), lesson
      end
      flask = File.join(destination, "_projects/lessons/flask")
      %w[python_flask.yml python_flask_api.yml].each do |name|
        refute File.exist?(File.join(destination, "_data", name)), "Map must not travel with shared data: #{name}"
        YAML.safe_load_file(File.join(flask, "data", name)).fetch("Topics").each do |topic|
          image = topic.fetch("image").delete_prefix("projects/flask/")
          assert File.file?(File.join(flask, "images", image)), image
        end
      end
      assert File.file?(File.join(flask, "_includes/nav.html"))
      assert File.file?(File.join(flask, "plugins/legacy_routes.rb"))
      assert Dir.exist?(File.join(destination, "_projects/games/gamify"))
      %w[pages/game.md js/GameControl.js notebooks/2025-01-07-CSSE-platform.ipynb].each do |path|
        assert File.file?(File.join(destination, "_projects/games/platformer3x", path)), path
      end
      %w[onboarding scraper capstone ocs-in-a-kit].each do |project|
        refute Dir.exist?(File.join(destination, "_projects/systems", project)), project
      end
      %w[newbies spring csa1 csa2 cs112 cs113].each do |lesson|
        refute Dir.exist?(File.join(destination, "_projects/lessons", lesson)), lesson
      end
      refute Dir.exist?(File.join(destination, "_projects/games/cs-pathway"))
      sass = File.read(File.join(destination, "_sass/open-coding/_main.scss"))
      %w[announcement-calendar timeline projects/grades/submissions projects/profile/profile-gist-connection].each do |import|
        assert_includes sass, %(@import "#{import}";)
      end
      projects = File.readlines(File.join(destination, "_projects/.makeprojects"), chomp: true)
      assert_equal "# Education trial projects", projects.first
      assert projects.drop(1).all? { |line| line.split(":", 2).last.split(",").include?("education") }
      managed = JSON.parse(File.read(File.join(destination, ".education-managed-files.json")))
      %w[README.md index.md _config.yml _projects/.makeprojects .education-managed-files.json].each do |path|
        assert_includes managed, path
      end
      refute File.exist?(File.join(destination, ".business-managed-files.json"))
      refute File.exist?(File.join(destination, ".website-managed-files.json"))
      refute File.exist?(File.join(destination, ".github/workflows/jekyll-gh-pages.yml"))
      refute File.exist?(File.join(destination, "navigation/about.md"))
    end
  end

  def test_every_kit_gets_icons_a_manifest_under_its_base_path_and_support_with_spring
    { "website" => "/website/", "business" => "/business/dm", "education" => "/education/dm" }.each do |kit, start|
      Dir.mktmpdir do |dir|
        destination = File.join(dir, kit)
        _, error, status = Open3.capture3("ruby", SCRIPT, kit, destination)
        assert status.success?, error
        # The shared layout's class for full_width pages (Messages, Calls, Topics) needs its style in every
        # kit. It was once in Capstone, which no kit has, so those pages were 800px wide.
        assert_includes File.read(File.join(destination, "_includes/themes/minima/base.html")), "page.full_width %} capstone-page"
        assert_includes File.read(File.join(destination, "_sass/open-coding/_main.scss")), %(@import "base/full-width";)
        assert_includes File.read(File.join(destination, "_sass/open-coding/base/_full-width.scss")), ".capstone-page > .wrapper"
        managed = JSON.parse(File.read(File.join(destination, ".#{kit}-managed-files.json")))
        %w[favicon.ico favicon-16x16.png favicon-32x32.png apple-touch-icon.png manifest.json].each do |path|
          assert File.file?(File.join(destination, path)), path
          assert_includes managed, path
        end
        web_manifest = JSON.parse(File.read(File.join(destination, "manifest.json")))
        assert_equal start, web_manifest.fetch("start_url")
        assert_equal "/#{kit}/", web_manifest.fetch("scope")
        assert_equal ["/#{kit}/apple-touch-icon.png"], web_manifest.fetch("icons").map { |icon| icon.fetch("src") }
        support = File.join(destination, "navigation/support.md")
        assert_equal kit != "website", File.file?(support)
        refute_includes File.read(support), "powayusd" if kit != "website"
      end
    end
  end

  def test_rejects_an_unknown_derivative
    Dir.mktmpdir do |dir|
      destination = File.join(dir, "unknown")
      _, error, status = Open3.capture3("ruby", SCRIPT, "vanilla", destination)

      refute status.success?
      assert_includes error, "website|business|education"
      refute File.exist?(destination)
    end
  end

  def test_business_transfer_stages_actual_sources_and_preserves_business_workflow
    assert_transfer_preserves_target_workflow("business", "_projects/systems/profile/index.md")
  end

  def test_education_transfer_stages_actual_sources_and_preserves_education_workflow
    assert_transfer_preserves_target_workflow("education", "_projects/systems/courses/pages/course.md")
  end

  def assert_transfer_preserves_target_workflow(kit, sample)
    workflow = YAML.safe_load_file(File.join(ROOT, ".github/workflows/#{kit}-transfer.yml"))
    assert workflow.fetch(true).key?("workflow_dispatch")
    steps = workflow.fetch("jobs").fetch("prepare").fetch("steps")
    assert_equal kit, steps.find { |step| step["id"] == "app-token" }.dig("with", "repositories")
    stage = steps.find { |step| step["name"] == "Stage and transfer sources" }
    bundle = steps.index { |step| step.dig("with", "working-directory") == "#{kit}-checkout" && step.dig("with", "bundler-cache") == true }
    build = steps.index { |step| step["name"] == "Build and verify #{kit.capitalize}" }
    push = steps.index { |step| step["name"] == "Push review branch" }
    assert_operator steps.index(stage), :<, bundle
    assert_operator bundle, :<, build
    assert_operator build, :<, push

    Dir.mktmpdir do |dir|
      target = File.join(dir, "target")
      Dir.mkdir(target)
      _, error, status = Open3.capture3("git", "init", "-q", target)
      assert status.success?, error
      workflow_path = File.join(target, ".github/workflows/jekyll.yml")
      FileUtils.mkdir_p(File.dirname(workflow_path))
      File.write(workflow_path, "keep deployment")
      File.write(File.join(target, "old.md"), "old")
      manifest = ".#{kit}-managed-files.json"
      File.write(File.join(target, manifest), JSON.generate([manifest, "old.md"]))
      _, error, status = Open3.capture3("git", "-C", target, "add", ".")
      assert status.success?, error
      env = {
        "STAGED" => File.join(dir, "source"), "TARGET" => target,
        "PATHSPEC" => File.join(dir, "paths"), "INCOMING" => File.join(dir, "incoming")
      }
      _, error, status = Open3.capture3(env, "bash", "-c", stage.fetch("run"), chdir: ROOT)
      assert status.success?, error
      assert_equal "keep deployment", File.read(workflow_path)
      refute File.exist?(File.join(target, "old.md"))
      assert File.file?(File.join(target, sample))
      assert_includes File.binread(env.fetch("PATHSPEC")).split("\0"), "old.md"
      assert_includes File.binread(env.fetch("INCOMING")).split("\0"), manifest
    end
  end
end
