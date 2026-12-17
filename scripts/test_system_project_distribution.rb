require "minitest/autorun"
require "tmpdir"
require "fileutils"
require "json"
require "digest"
require "jekyll"
require "nokogiri"
require "open3"
require "rbconfig"
require_relative "publish_project"
require_relative "../_projects/systems/capstone/plugins/capstone"

class SystemProjectDistributionTest < Minitest::Test
  ROOT = File.expand_path("..", __dir__)
  TEMPLATE = File.join(ROOT, "_projects/_template/Makefile")
  LEGACY = {
    "topics" => [
      ["pages/search.md", "navigation/search.md"],
      ["pages/topics.md", "navigation/topics.md"],
      ["_includes", "_includes"],
      ["plugins", "_plugins"],
      ["data", "_data"],
      ["js", "assets/js/topics"],
      ["sass/main.scss", "_sass/projects/topics/main.scss"]
    ],
    "capstone" => [
      ["pages/capstone.md", "navigation/capstone.md"],
      ["_includes/capstone-browser.html", "_includes/projects/capstone/capstone-browser.html"],
      ["plugins/capstone.rb", "_plugins/capstone.rb"],
      ["js", "assets/js/capstone-directory"],
      ["sass/main.scss", "_sass/projects/capstone/main.scss"]
    ]
  }.freeze

  def in_workspace
    Dir.mktmpdir("system-project-distribution-") do |workspace|
      FileUtils.cp(File.join(ROOT, ".gitignore"), workspace)
      FileUtils.mkdir_p(File.join(workspace, "scripts"))
      FileUtils.cp(File.join(ROOT, "scripts/publish_project.rb"), File.join(workspace, "scripts"))
      command("git", "-C", workspace, "init", "-q")
      yield workspace
    end
  end

  def command(*arguments)
    stdout, stderr, status = Open3.capture3(*arguments)
    assert status.success?, "#{arguments.join(' ')}\n#{stdout}\n#{stderr}"
    stdout
  end

  def project_copy(workspace, name)
    source = File.join(ROOT, "_projects/systems", name)
    project = File.join(workspace, "_projects/systems", name)
    FileUtils.mkdir_p(project)
    unless File.file?(File.join(source, "distribution.json"))
      %w[navigation pages js sass].each do |directory|
        FileUtils.cp_r(File.join(source, directory), project) if File.directory?(File.join(source, directory))
      end

      return project
    end
    manifest = File.read(File.join(source, "distribution.json"))
    if JSON.parse(manifest)["standard"]
      ProjectPublisher::STANDARD_DIRECTORIES.each_key do |directory|
        FileUtils.cp_r(File.join(source, directory), project) if File.directory?(File.join(source, directory))
      end
    end
    JSON.parse(manifest).fetch("files").map { |entry| entry.fetch("source") }.uniq.each do |relative|
      next if File.exist?(File.join(project, relative))

      FileUtils.mkdir_p(File.dirname(File.join(project, relative)))
      FileUtils.cp_r(File.join(source, relative), File.join(project, relative))
    end
    File.write(File.join(project, "distribution.json"), manifest)
    project
  end

  def test_gamebuilder_publishes_winter_sprite_sheets
    in_workspace do |workspace|
      project = project_copy(workspace, "gamebuilder")
      FileUtils.cp_r(File.join(ROOT, "_projects/systems/gamebuilder/images"), project)
      command("make", "-f", TEMPLATE, "-C", project, "assets", "WORKSPACE_ROOT=#{workspace}")
      %w[deerMaleCalciumtrice.png tux.png narwhal_boss.png santa.png].each do |name|
        source = File.join(project, "images/templates/platform/sprites", name)
        published = File.join(workspace, "images/projects/gamebuilder/templates/platform/sprites", name)
        assert_equal File.binread(source), File.binread(published), name
      end
    end
  end

  def test_ocs_kit_guides_and_roadmaps_publish_with_stable_routes
    registry = File.readlines(File.join(ROOT, "_projects/.makeprojects"), chomp: true)
    kit = registry.find { |line| line.split(":", 2).first == "systems/ocs-in-a-kit" }
    refute_nil kit
    refute_includes kit.split(":", 2).fetch(1, "").split(","), "dev"
    %w[2026-12-04-derivative-construction.md 2026-12-05-business-consulting.md].each do |name|
      refute File.exist?(File.join(ROOT, "_posts/capstone/OCS-in-a-Kit", name))
    end

    assert File.file?(File.join(ROOT, "_projects/systems/capstone/posts/OCS-in-a-Kit/2026-10-27-ocs-in-a-kit-capstone.md"))

    in_workspace do |workspace|
      project = project_copy(workspace, "ocs-in-a-kit")
      old_path = "_plugins/projects/ocs-in-a-kit/website_preview.rb"
      old_file = File.join(workspace, old_path)
      FileUtils.mkdir_p(File.dirname(old_file))
      File.write(old_file, "old preview plugin")
      cache = File.join(workspace, ".project-distribution-cache/ocs-in-a-kit.json")
      FileUtils.mkdir_p(File.dirname(cache))
      File.write(cache, JSON.generate(old_path => Digest::SHA256.file(old_file).hexdigest))
      command("make", "-f", TEMPLATE, "-C", project, "assets", "WORKSPACE_ROOT=#{workspace}")
      refute File.exist?(old_file)
      assert File.file?(File.join(workspace, "_plugins/projects/ocs-in-a-kit/derivative_preview.rb"))
      %w[technical-roadmap cost-roadmap handoff-roadmap research-scrum-roadmap].each do |name|
        assert_equal File.binread(File.join(project, "_includes/#{name}.svg")),
          File.binread(File.join(workspace, "_includes/projects/ocs-in-a-kit/#{name}.svg"))
      end
      %w[business-consulting derivative-construction].each do |name|
        assert_equal File.binread(File.join(project, "pages/#{name}.md")),
          File.binread(File.join(workspace, "navigation/projects/ocs-in-a-kit/#{name}.md"))
      end

      FileUtils.mkdir_p(File.join(workspace, "_layouts"))
      File.write(File.join(workspace, "_layouts/post.html"), "---\n---\n{{ content }}")
      ["", "/preview"].each do |baseurl|
        site = Jekyll::Site.new(Jekyll.configuration(
          "source" => workspace, "destination" => File.join(workspace, "_site"),
          "layouts_dir" => File.join(workspace, "_layouts"),
          "includes_dir" => File.join(workspace, "_includes"),
          "config" => [], "plugins_dir" => [], "quiet" => true, "baseurl" => baseurl,
          "liquid" => { "error_mode" => "strict" }
        ))
        site.process
        pages = ["/capstone/ocs-in-a-kit/business-path/", "/capstone/ocs-in-a-kit/construction/"].map do |url|
          matching = site.pages.select { |page| page.url == url }
          assert_equal 1, matching.size, url
          assert matching.first.data["hide"]
          matching.first
        end
        guide = Nokogiri::HTML.fragment(File.read(File.join(site.dest, "capstone/ocs-in-a-kit/business-path/index.html")))
        assert guide.at_css(%(a[href="#{baseurl}/capstone/ocs-in-a-kit/#business-comparison"]))
        assert guide.at_css(%(a[href="#{baseurl}/systems/ocs-in-a-kit/architecture/"]))
        assert guide.at_css(%(a[href="#{baseurl}/capstone/ocs-in-a-kit/construction/"]))
        assert_equal 4, guide.css("svg.ocs-kit-roadmap").size
        sections = {
          "the-16-week-project" => ["appendix-project", "technical-roadmap-title"],
          "design-by-research-and-agile-scrum" => ["appendix-research", "title"],
          "what-does-independence-mean" => ["appendix-independence", "handoff-roadmap-title"],
          "what-does-the-technology-cost" => ["appendix-costs", "cost-roadmap-title"]
        }
        assert_equal sections.keys, guide.css("h2").map { |heading| heading["id"] }.select { |id| sections.key?(id) }
        appendix_headings = guide.css("h3").select { |heading| heading.text.match?(/\A[A-D]\. /) }
        assert_equal ["A. The 16-week project", "B. Research, Scrum, and mentorship",
          "C. Independence, ownership, and technology options", "D. Technology costs and services"],
          appendix_headings.map(&:text)
        sections.each_with_index do |(overview_id, (appendix_id, svg_title)), index|
          overview = guide.at_css("h2##{overview_id}")
          refute_nil overview
          assert_match(/\A#{index + 1}\. /, overview.text)
          overview_content = overview.xpath("following-sibling::*").take_while { |node| node.name != "h2" }
          assert overview_content.any? { |node| node.at_css("title##{svg_title}") }
          assert overview_content.any? { |node| node.at_css(%(a[href="##{appendix_id}"])) }
          refute overview_content.any? { |node| node.name == "table" }
          appendix_content = appendix_headings[index].xpath("following-sibling::*").take_while { |node| node.name != "h3" }
          assert appendix_content.any? { |node| node["id"] == appendix_id || node.at_css("##{appendix_id}") }
          assert appendix_content.any? { |node| node.at_css(%(a[href="##{overview_id}"])) }
        end
        guide.css('a[href^="#"]').each { |link| assert guide.at_css(link["href"]), "missing #{link['href']}" }
        assert_operator guide.css("table").size, :>=, 4
        assert_includes guide.text, "Three ways to operate"
        assert_includes guide.text, "Mentorship and biweekly checkpoints"
        construction = Nokogiri::HTML.fragment(File.read(File.join(site.dest, "capstone/ocs-in-a-kit/construction/index.html")))
        assert_includes construction.text, "Construction strategy"
        assert construction.at_css(%(a[href="#{baseurl}/systems/ocs-in-a-kit/architecture/"]))
        assert construction.at_css(%(a[href="#{baseurl}/capstone/ocs-in-a-kit/business-path/"]))
      end
    end
  end

  def test_capstone_posts_and_legacy_images_publish_from_the_system
    registry = File.readlines(File.join(ROOT, "_projects/.makeprojects"), chomp: true)
    assert_includes registry, "systems/capstone"
    refute_includes registry, "systems/capstone:dev"

    in_workspace do |workspace|
      project = project_copy(workspace, "capstone")
      ProjectPublisher.run("publish", project, workspace)
      {
        "capstone/nested/example.png" => "image bytes",
        "jarvis/example.png" => "jarvis image",
        "presence-system/example.svg" => "presence image",
        "capstone/capstoneguide.mp4" => "video bytes"
      }.each do |path, contents|
        file = File.join(workspace, "images/projects/capstone", path)
        FileUtils.mkdir_p(File.dirname(file))
        File.binwrite(file, contents)
      end
      site = Jekyll::Site.new(Jekyll.configuration(
        "source" => workspace, "destination" => File.join(workspace, "_site"),
        "config" => [], "plugins_dir" => [], "quiet" => true, "future" => true
      ))
      site.read
      Capstone::LegacyImagesGenerator.new.generate(site)

      %w[/capstone/toolchain-trail/ /capstone/jarvis/ /capstone/presence-system/ /capstone/ocs-in-a-kit/ /capstone/micropure-genomics/ /capstone/vr-team-1/].each do |url|
        assert_equal 1, site.posts.docs.count { |post| post.url == url }, url
      end
      catalog = Capstone.catalog(site)
      %w[/capstone/micropure-genomics/ /capstone/vr-team-1/].each do |url|
        assert catalog.any? { |project| project["url"] == url }, url
      end
      assert File.file?(File.join(workspace, "assets/js/projects/capstone/team-calendar.js"))
      assert site.data.dig("projects", "capstone", "jarvis_infograph")
      {
        "/images/capstone/nested/example.png" => "image bytes",
        "/images/jarvis/example.png" => "jarvis image",
        "/images/presence-system/example.svg" => "presence image",
        "/assets/capstoneguide.mp4" => "video bytes"
      }.each do |url, contents|
        legacy = site.static_files.find { |file| file.is_a?(Capstone::LegacyImage) && file.url == url }
        refute_nil legacy, url
        legacy.write(site.dest)
        assert_equal contents, File.binread(File.join(site.dest, url.delete_prefix("/")))
      end
      conflicting = File.join(workspace, "images/capstone/nested/example.png")
      FileUtils.mkdir_p(File.dirname(conflicting))
      File.write(conflicting, "different asset")
      site.reset
      site.read
      error = assert_raises(Jekyll::Errors::FatalException) { Capstone::LegacyImagesGenerator.new.generate(site) }
      assert_includes error.message, "/images/capstone/nested/example.png"
    end
  end

  def test_renamed_qikr_post_replaces_its_old_published_copy
    in_workspace do |workspace|
      project = project_copy(workspace, "capstone")
      source_dir = File.join(project, "posts/2026-2027")
      old_name = "2026-12-12-vr-team-1.md"
      new_name = "2026-12-12-qikr-capstone.md"
      FileUtils.mv(File.join(source_dir, new_name), File.join(source_dir, old_name))
      ProjectPublisher.run("publish", project, workspace)
      output_dir = File.join(workspace, "_posts/projects/capstone/2026-2027")
      assert File.file?(File.join(output_dir, old_name))

      FileUtils.mv(File.join(source_dir, old_name), File.join(source_dir, new_name))
      ProjectPublisher.run("publish", project, workspace)
      refute File.exist?(File.join(output_dir, old_name))
      assert File.file?(File.join(output_dir, new_name))
      assert_includes File.read(File.join(output_dir, new_name)), "permalink: /capstone/vr-team-1/"
    end
  end

  def test_onboarding_index_replaces_old_page_without_duplicate_permalink
    in_workspace do |workspace|
      project = project_copy(workspace, "onboarding")
      manifest = File.join(project, "distribution.json")
      current = File.read(manifest)
      index = File.join(project, "index.md")
      previous_source = File.join(project, "pages/onboarding.md")
      FileUtils.mv(index, previous_source)
      File.write(manifest, JSON.generate("standard" => true, "files" => []))
      ProjectPublisher.run("publish", project, workspace)
      previous_page = File.join(workspace, "navigation/projects/onboarding/onboarding.md")
      assert File.file?(previous_page)

      FileUtils.mv(previous_source, index)
      File.write(manifest, current)
      command("make", "-f", TEMPLATE, "-C", project, "index", "WORKSPACE_ROOT=#{workspace}")
      page = File.join(workspace, "navigation/projects/onboarding/index.md")
      refute File.exist?(previous_page)
      assert_equal File.binread(index), File.binread(page)
      assert File.file?(File.join(workspace, "navigation/projects/onboarding/onboarding-view.md"))
      refute File.exist?(File.join(workspace, "_posts/projects/2026-04-15-onboarding.md"))
      assert_match(/^permalink: \/onboarding\/$/, File.read(page))
    end
  end

  def test_onboarding_removes_retired_game_outputs_from_existing_checkouts
    in_workspace do |workspace|
      project = project_copy(workspace, "onboarding")
      old_files = {
        "js/identity-forge-driver.js" => "assets/js/projects/onboarding/identity-forge-driver.js",
        "js/identity-cookie-gate-runner.js" => "assets/js/projects/onboarding/identity-cookie-gate-runner.js",
        "js/toolchain-cookie-gate-runner.js" => "assets/js/projects/onboarding/toolchain-cookie-gate-runner.js",
        "js/identity-cookie-gate-level.js" => "assets/js/projects/onboarding/identity-cookie-gate-level.js",
        "js/toolchain-cookie-gate-level.js" => "assets/js/projects/onboarding/toolchain-cookie-gate-level.js",
        "js/game-bridge.js" => "assets/js/projects/onboarding/game-bridge.js",
        "pages/onboarding-identity-game.md" => "navigation/projects/onboarding/onboarding-identity-game.md",
        "pages/toolchain-cookie-gate.md" => "navigation/projects/onboarding/toolchain-cookie-gate.md"
      }
      old_files.each_key { |source| File.write(File.join(project, source), "retired") }
      ProjectPublisher.run("publish", project, workspace)
      old_files.each_value { |destination| assert File.file?(File.join(workspace, destination)) }

      old_files.each_key { |source| FileUtils.rm(File.join(project, source)) }
      ProjectPublisher.run("publish", project, workspace)
      old_files.each_value { |destination| refute File.exist?(File.join(workspace, destination)) }
      assert File.file?(File.join(workspace, "assets/js/projects/onboarding/identity-forge-game.js"))
      assert File.file?(File.join(workspace, "assets/js/projects/onboarding/identity-forge-gate.js"))
      assert File.file?(File.join(workspace, "assets/js/projects/onboarding/toolchain-trail-gate.js"))
      assert File.file?(File.join(workspace, "navigation/projects/onboarding/onboarding-view.md"))
    end
  end

  def test_grades_index_migrates_from_old_page_and_remains_in_top_navigation
    in_workspace do |workspace|
      project = project_copy(workspace, "grades")
      manifest = File.join(project, "distribution.json")
      current = File.read(manifest)
      legacy = JSON.parse(current)
      legacy.fetch("files").find { |entry| entry["source"] == "index.md" }["destination"] = "navigation/grades.html"
      File.write(manifest, JSON.generate(legacy))
      ProjectPublisher.run("publish", project, workspace)
      old_page = File.join(workspace, "navigation/grades.html")
      assert File.file?(old_page)

      File.write(manifest, current)
      command("make", "-f", TEMPLATE, "-C", project, "index", "WORKSPACE_ROOT=#{workspace}")
      page = File.join(workspace, "navigation/projects/grades/index.md")
      refute File.exist?(old_page)
      assert_equal File.binread(File.join(project, "index.md")), File.binread(page)
      refute File.exist?(File.join(workspace, "_posts/projects/2026-04-15-grades.md"))

      Dir.mktmpdir("grades-nav-") do |source|
        FileUtils.mkdir_p(File.join(source, "navigation/projects/grades"))
        FileUtils.cp(page, File.join(source, "navigation/projects/grades/index.md"))
        FileUtils.mkdir_p(File.join(source, "_data/projects/grades"))
        FileUtils.cp(File.join(project, "data/grades_hub.yml"), File.join(source, "_data/projects/grades"))
        FileUtils.mkdir_p(File.join(source, "_layouts"))
        FileUtils.mkdir_p(File.join(source, "_includes/themes/minima"))
        FileUtils.cp(File.join(ROOT, "_includes/themes/minima/header.html"), File.join(source, "_includes/themes/minima"))
        File.write(File.join(source, "_layouts/opencsplus.html"), "{% include themes/minima/header.html %}{{ content }}")
        site = Jekyll::Site.new(Jekyll.configuration(
          "source" => source, "destination" => File.join(source, "_site"), "config" => [],
          "layouts_dir" => File.join(source, "_layouts"), "includes_dir" => File.join(source, "_includes"),
          "plugins_dir" => [], "quiet" => true,
          "minima" => { "nav_pages" => ["navigation/projects/grades/index.md"] }
        ))
        site.process
        matching = site.pages.select { |item| item.url == "/grades/" }
        assert_equal 1, matching.size
        assert_empty site.posts.docs.select { |item| item.url == "/grades/" }
        document = Nokogiri::HTML(matching.first.output)
        assert_equal ["Grades"], document.css("a.page-link[href='/grades/']").map(&:text)
        assert document.at_css("a[href='/submissions#my-submissions']")
      end
    end
  end

  def test_profile_migrates_to_project_paths_and_keeps_shared_sidebars
    in_workspace do |workspace|
      project = project_copy(workspace, "profile")
      manifest = File.join(project, "distribution.json")
      current = File.read(manifest)
      legacy = [
        ["index.md", "navigation/authentication/profile.md"],
        ["_includes", "_includes"],
        ["js", "assets/js/profile"],
        ["sass/profile-gist-connection.scss", "_sass/open-coding/profile-gist-connection.scss"]
      ]
      FileUtils.mkdir_p(File.join(project, "old"))
      File.write(File.join(project, "old/profile.html"), "old layout")
      File.write(File.join(project, "old/profile-v2.md"), "old redirect")
      legacy += [["old/profile.html", "_layouts/profile.html"], ["old/profile-v2.md", "navigation/authentication/profile-v2.md"]]
      File.write(manifest, JSON.generate("files" => legacy.map { |source, destination| { "source" => source, "destination" => destination } }))
      ProjectPublisher.run("publish", project, workspace)
      old_paths = ProjectPublisher.files(project, workspace).map(&:last)
      File.write(manifest, current)
      command("make", "-f", TEMPLATE, "-C", project, "index", "WORKSPACE_ROOT=#{workspace}")
      new_paths = ProjectPublisher.files(project, workspace).map(&:last)
      (old_paths - new_paths).each { |path| refute File.exist?(path), path }
      assert_equal File.read(File.join(project, "js/profile-page.js")),
                   File.read(File.join(workspace, "assets/js/profile/profile-page.js"))
      ProjectPublisher.files(project, workspace).each do |source, destination|
        assert_equal File.binread(source), File.binread(destination)
        command("git", "-C", workspace, "check-ignore", "-q", "--", destination)
      end

      FileUtils.mkdir_p(File.join(workspace, "_layouts"))
      FileUtils.mkdir_p(File.join(workspace, "_includes/aesthetihawk"))
      %w[sidebar.html sidebar-list.html].each do |name|
        FileUtils.cp(File.join(ROOT, "_includes/aesthetihawk", name), File.join(workspace, "_includes/aesthetihawk"))
      end
      File.write(File.join(workspace, "_layouts/opencsplus.html"),
                 "---\n---\n{% include aesthetihawk/sidebar.html %}{% include aesthetihawk/sidebar.html id_prefix='phone-' %}{{ content }}")
      File.write(File.join(workspace, "toolkit.md"), "---\nlayout: opencsplus\npermalink: /toolkit/\n---\nToolkit\n")
      [true, false].each do |spring|
        site = Jekyll::Site.new(Jekyll.configuration(
          "source" => workspace, "destination" => File.join(workspace, "_site"), "config" => [],
          "plugins_dir" => [], "quiet" => true, "baseurl" => "/preview", "spring" => spring,
          "incremental" => false, "layouts_dir" => File.join(workspace, "_layouts"),
          "includes_dir" => File.join(workspace, "_includes")
        ))
        site.process
        matches = site.pages.select { |page| page.url == "/profile" }
        assert_equal 1, matches.size
        assert_empty site.posts.docs.select { |post| post.url == "/profile" }
        profile = Nokogiri::HTML(matches.first.output)
        assert_equal 1, profile.css("#profileSettingsForm").size
        assert_empty profile.css("#pathwayEvidence")
        assert_equal spring ? 1 : 0, profile.css("#ai-connections").size
        assert_equal spring ? 1 : 0, profile.css(".gist-connection").size
        [profile, Nokogiri::HTML(site.pages.find { |page| page.url == "/toolkit/" }.output)].each do |document|
          assert_equal 2, document.css('[data-sidebar-role="default"] a[href="/preview/profile"]').size
          assert_equal 2, document.css('[data-sidebar-role="mentor"] a[href="/preview/capstone/"]').size
          assert_empty document.css('[data-sidebar-role="mentor"] a[href="/preview/student/bathroom_pass"]')
        end
      end
      onboarding = project_copy(workspace, "onboarding")
      ProjectPublisher.run("publish", onboarding, workspace)
      FileUtils.mkdir_p(File.join(workspace, "_includes/runners"))
      FileUtils.cp(File.join(ROOT, "_includes/runners/game.html"), File.join(workspace, "_includes/runners"))
      site = Jekyll::Site.new(Jekyll.configuration(
        "source" => workspace, "destination" => File.join(workspace, "_site"), "config" => [],
        "plugins_dir" => [], "quiet" => true, "baseurl" => "/preview", "spring" => false,
        "incremental" => false, "layouts_dir" => File.join(workspace, "_layouts"),
        "includes_dir" => File.join(workspace, "_includes")
      ))
      site.process
      profile = Nokogiri::HTML(site.pages.find { |page| page.url == "/profile" }.output)
      assert_equal 1, profile.css("#pathwayEvidence").size
      assert_includes profile.to_html, "/preview/assets/js/projects/onboarding/profile-evidence.js"
      assert_equal 1, site.pages.count { |page| page.url == "/onboarding/" }
      command("make", "-f", TEMPLATE, "-C", project, "clean", "WORKSPACE_ROOT=#{workspace}")
      refute File.exist?(File.join(workspace, "navigation/projects/profile/index.md"))
      refute File.exist?(File.join(workspace, "_data/projects/profile/profile_sidebar.yml"))
      command("make", "-f", TEMPLATE, "-C", project, "index", "WORKSPACE_ROOT=#{workspace}")
      assert File.file?(File.join(workspace, "_data/projects/profile/profile_sidebar.yml"))
    end
  end

  def test_index_publication_preserves_unmanaged_projects_and_modified_old_posts
    in_workspace do |workspace|
      project = File.join(workspace, "_projects/systems/example")
      FileUtils.mkdir_p(project)
      File.write(File.join(project, "index.md"), "---\npermalink: /example/\n---\nExample\n")
      command("make", "-f", TEMPLATE, "-C", project, "index", "WORKSPACE_ROOT=#{workspace}")
      post = File.join(workspace, "_posts/projects/2026-04-15-example.md")
      assert_equal File.binread(File.join(project, "index.md")), File.binread(post)

      File.write(File.join(project, "distribution.json"), JSON.generate("files" => [
        { "source" => "index.md", "destination" => "navigation/projects/example/index.md" }
      ]))
      File.write(post, "edited output")
      stdout, stderr, status = Open3.capture3("make", "-f", TEMPLATE, "-C", project, "index", "WORKSPACE_ROOT=#{workspace}")
      refute status.success?, "#{stdout}\n#{stderr}"
      assert_includes stderr, "Refusing to remove tracked or modified old index"
      assert_equal "edited output", File.read(post)

      FileUtils.cp(File.join(project, "index.md"), post)
      command("make", "-f", TEMPLATE, "-C", project, "index", "WORKSPACE_ROOT=#{workspace}")
      refute File.exist?(post)
      assert File.file?(File.join(workspace, "navigation/projects/example/index.md"))
    end
  end

  def test_card_pages_publish_before_jekyll_without_legacy_posts
    in_workspace do |workspace|
      {
        "calendar" => ["index.md", "_posts/projects/2026-04-15-calendar.md", "navigation/projects/calendar/index.md", "/calendar"],
        "gamebuilder" => ["index.md", "_posts/projects/2026-04-15-gamebuilder.md", "navigation/projects/gamebuilder/index.md", "/gamebuilder/v2/"],
        "messages" => ["pages/dm.md", "_posts/projects/messages/2026-09-12-dm.md", "navigation/projects/messages/dm.md", "/dm"]
      }.each do |name, (source, old_path, page_path, url)|
        project = project_copy(workspace, name)
        old = File.join(workspace, old_path)
        FileUtils.mkdir_p(File.dirname(old))
        FileUtils.cp(File.join(project, source), old)
        command("make", "-f", TEMPLATE, "-C", project, "index", "WORKSPACE_ROOT=#{workspace}")
        refute File.exist?(old), old_path
        assert_equal File.binread(File.join(project, source)), File.binread(File.join(workspace, page_path))

        site = Jekyll::Site.new(Jekyll.configuration(
          "source" => workspace, "destination" => File.join(workspace, "_site"),
          "config" => [], "plugins_dir" => [], "quiet" => true
        ))
        site.read
        assert_equal 1, (site.pages + site.posts.docs).count { |page| page.url == url }, url
      end
    end
  end

  def test_legacy_post_migration_rejects_modified_and_tracked_files
    %w[modified tracked].each do |state|
      in_workspace do |workspace|
        project = project_copy(workspace, "messages")
        old = File.join(workspace, "_posts/projects/messages/2026-09-12-dm.md")
        FileUtils.mkdir_p(File.dirname(old))
        FileUtils.cp(File.join(project, "pages/dm.md"), old)
        if state == "modified"
          File.write(old, "edited output")
        else
          command("git", "-C", workspace, "add", "-f", old)
        end
        error = assert_raises(RuntimeError) { ProjectPublisher.run("publish", project, workspace) }
        assert_includes error.message, "Refusing to remove tracked or modified legacy output"
        assert File.file?(old)
        refute File.exist?(File.join(workspace, "navigation/projects/messages/dm.md"))
      end
    end
  end

  def test_cached_card_pages_move_without_leaving_duplicate_routes
    in_workspace do |workspace|
      {
        "courses" => ["pages/course.md", "navigation/course.md", "navigation/projects/courses/course.md", "/navigation/courses/"],
        "ui-builder" => ["pages/editor.md", "navigation/ui-builder/editor.md", "navigation/projects/ui-builder/editor.md", "/ui-builder/"]
      }.each do |name, (source, old_path, page_path, url)|
        project = project_copy(workspace, name)
        manifest_path = File.join(project, "distribution.json")
        manifest = JSON.parse(File.read(manifest_path))
        old_manifest = Marshal.load(Marshal.dump(manifest))
        entry = old_manifest.fetch("files").find { |item| item["source"] == (name == "courses" ? source : "pages") }
        entry["destination"] = name == "courses" ? old_path : "navigation/ui-builder"
        File.write(manifest_path, JSON.generate(old_manifest))
        ProjectPublisher.run("publish", project, workspace)
        assert File.file?(File.join(workspace, old_path))
        File.write(manifest_path, JSON.generate(manifest))
        ProjectPublisher.run("publish", project, workspace)
        refute File.exist?(File.join(workspace, old_path))
        assert_equal File.binread(File.join(project, source)), File.binread(File.join(workspace, page_path))

        site = Jekyll::Site.new(Jekyll.configuration(
          "source" => workspace, "destination" => File.join(workspace, "_site"),
          "config" => [], "plugins_dir" => [], "quiet" => true
        ))
        site.read
        assert_equal 1, (site.pages + site.posts.docs).count { |page| page.url == url }, url
      end
    end
  end

  def test_class_management_publishes_moved_posts_with_original_routes
    expected = {
      "class_manage" => {
        "2025-08-01-ClassroomManagement.md" => "/student/classrooms",
        "2025-04-04-TeamTeachToolkit_Signup.md" => "/student/TeamTeachToolkit/signup"
      }
    }
    registry = File.readlines(File.join(ROOT, "_projects/.makeprojects"), chomp: true)
    assert_includes registry, "systems/class_manage:dev"

    in_workspace do |workspace|
      expected.each do |name, pages|
        project = project_copy(workspace, name)
        ProjectPublisher.run("publish", project, workspace)
        pages.each do |filename, permalink|
          source = File.join(project, "pages", filename)
          published = File.join(workspace, "_posts/projects", name, filename)
          assert_equal File.binread(source), File.binread(published)
          frontmatter = File.read(published)[/\A---\s*\n(.*?)\n---/m, 1]
          assert_equal permalink, YAML.safe_load(frontmatter).fetch("permalink")
          command("git", "-C", workspace, "check-ignore", "-q", "--", published)
        end
      end
    end
  end

  def test_legacy_grades_pages_migrate_from_posts_without_changing_routes_or_content
    in_workspace do |workspace|
      project = project_copy(workspace, "grades")
      manifest = File.join(project, "distribution.json")
      current = File.read(manifest)
      legacy = { "files" => [] }
      pages = {
        "stu-submissions.md" => ["2024-10-29-submissions.md", "/student/submissions"],
        "assign-grades.md" => ["2025-01-21-grader_view.md", "/student/assign-grades"]
      }
      pages.each do |name, (old_name, _)|
        legacy.fetch("files") << { "source" => "pages/#{name}", "destination" => "_posts/projects/grades/#{old_name}" }
      end
      File.write(manifest, JSON.generate(legacy))
      ProjectPublisher.run("publish", project, workspace)

      FileUtils.mkdir_p(File.join(workspace, "_layouts"))
      File.write(File.join(workspace, "_layouts/opencsplus.html"), "<main>{{ content }}</main>")
      config = {
        "source" => workspace, "destination" => File.join(workspace, "_site"), "config" => [],
        "plugins_dir" => [], "quiet" => true, "future" => true
      }
      old_site = Jekyll::Site.new(Jekyll.configuration(config))
      old_site.process
      old_outputs = pages.transform_values do |(_, url)|
        matches = old_site.posts.docs.select { |post| post.url == url }
        assert_equal 1, matches.size, "old post for #{url}"
        matches.first.output
      end

      File.write(manifest, current)
      ProjectPublisher.run("publish", project, workspace)
      pages.each do |name, (old_name, _)|
        refute File.exist?(File.join(workspace, "_posts/projects/grades", old_name))
        published = File.join(workspace, "navigation/projects/grades", name)
        assert_equal File.binread(File.join(project, "pages", name)), File.binread(published)
        command("git", "-C", workspace, "check-ignore", "-q", "--", published)
      end

      site = Jekyll::Site.new(Jekyll.configuration(config))
      site.process
      pages.each do |name, (_, url)|
        matches = site.pages.select { |page| page.url == url }
        assert_equal 1, matches.size, "page for #{url}"
        assert_empty site.posts.docs.select { |post| post.url == url }
        assert_equal old_outputs.fetch(name), matches.first.output, "#{url} content"
      end
    end
  end

  def test_class_management_notebooks_keep_their_routes
    expected = {
      "2024-10-31-bathroom" => "/hallpass_queue",
      "2024-10-31-reporting_issues" => "/bathroom/issues",
      "2024-12-17-statistics" => "/bathroom/statistics",
      "2024-12-18-hallpass" => "/hallpass_queue/hallpass",
      "2025-01-25-request_pass" => "/hallpass/requestpass"
    }
    expected.each do |name, permalink|
      source = File.join(ROOT, "_projects/systems/class_manage/notebooks", "#{name}.ipynb")
      first_cell = JSON.parse(File.read(source)).fetch("cells").first.fetch("source").join
      frontmatter = first_cell[/\A---\s*\n(.*?)\n---/m, 1]
      assert_equal permalink, YAML.safe_load(frontmatter).fetch("permalink")
      refute File.exist?(File.join(ROOT, "_notebooks/student_toolkit/BathroomPass", "#{name}.ipynb"))
    end
  end

  def test_grades_publication_removes_old_cached_v2_redirects
    in_workspace do |workspace|
      project = project_copy(workspace, "grades")
      manifest = File.join(project, "distribution.json")
      current = File.read(manifest)
      legacy = JSON.parse(current)
      old_outputs = {
        "view-grades-v2.md" => "_posts/student_toolkit/assignments/2025-01-21-gradeviewer-v2.md",
        "analytics-dashboard-v2.md" => "navigation/authentication/analytics-dashboard-v2.md",
        "submissions-v2.md" => "navigation/authentication/submissions-v2.md"
      }
      old_outputs.each do |name, destination|
        File.write(File.join(project, "pages", name), "old redirect")
        legacy.fetch("files") << { "source" => "pages/#{name}", "destination" => destination }
      end
      File.write(manifest, JSON.generate(legacy))
      ProjectPublisher.run("publish", project, workspace)
      old_outputs.each_value { |path| assert File.file?(File.join(workspace, path)) }

      File.write(manifest, current)
      old_outputs.each_key { |name| FileUtils.rm(File.join(project, "pages", name)) }
      ProjectPublisher.run("publish", project, workspace)
      old_outputs.each_value { |path| refute File.exist?(File.join(workspace, path)) }
      assert File.file?(File.join(workspace, "navigation/projects/grades/submissions.md"))
    end
  end

  def test_grades_publication_replaces_cached_v2_stylesheets
    in_workspace do |workspace|
      project = project_copy(workspace, "grades")
      manifest = File.join(project, "distribution.json")
      current = File.read(manifest)
      legacy = JSON.parse(current)
      old_names = %w[analytics-dashboard-v2.scss submissions-v2.scss view-grades-v2.scss]
      old_names.each do |name|
        File.write(File.join(project, "sass", name), "old stylesheet")
        legacy.fetch("files") << { "source" => "sass/#{name}", "destination" => "_sass/open-coding/#{name}" }
      end
      File.write(manifest, JSON.generate(legacy))
      ProjectPublisher.run("publish", project, workspace)
      old_names.each { |name| assert File.file?(File.join(workspace, "_sass/open-coding", name)) }

      File.write(manifest, current)
      old_names.each { |name| FileUtils.rm(File.join(project, "sass", name)) }
      ProjectPublisher.run("publish", project, workspace)
      old_names.each { |name| refute File.exist?(File.join(workspace, "_sass/open-coding", name)) }
      %w[analytics-dashboard.scss submissions.scss view-grades.scss].each do |name|
        published = File.join(workspace, "_sass/projects/grades", name)
        assert_equal File.binread(File.join(project, "sass", name)), File.binread(published)
        command("git", "-C", workspace, "check-ignore", "-q", "--", published)
      end
    end
  end

  def test_help_desk_publishes_its_data_and_keeps_its_script_and_button_paths
    in_workspace do |workspace|
      project = project_copy(workspace, "help-desk")
      # The lesson button include is a navigation/*.html file, which the template copies to _includes.
      FileUtils.cp_r(File.join(ROOT, "_projects/systems/help-desk/navigation"), project)
      command("make", "-f", TEMPLATE, "-C", project, "assets", "WORKSPACE_ROOT=#{workspace}")
      %w[
        assets/js/projects/help-desk/help-desk-start.js
        assets/js/projects/help-desk/help-line-wall.js
        _includes/projects/help-desk/help-desk-button.html
        _data/projects/help-desk/lounge.yml
        _data/projects/help-desk/display_modules/help-line.yml
        _data/projects/help-desk/calls_home/lounge.yml
        navigation/projects/help-desk/help-desk.md
        navigation/projects/help-desk/mentor-lounge.md
      ].each { |path| assert File.file?(File.join(workspace, path)), path }
      ProjectPublisher.files(project, workspace).each do |source, destination|
        assert_equal File.binread(source), File.binread(destination)
        command("git", "-C", workspace, "check-ignore", "-q", "--", destination)
      end
    end
  end

  def test_grades_standard_directories_migrate_and_track_additions_and_deletions
    in_workspace do |workspace|
      project = project_copy(workspace, "grades")
      manifest = File.join(project, "distribution.json")
      current = File.read(manifest)
      old = [
        ["pages/view-grades.md", "_posts/student_toolkit/assignments/2025-01-21-gradeviewer.md"],
        ["pages/retrospective.md", "navigation/authentication/retrospective.md"],
        ["pages/analytics-dashboard.md", "navigation/authentication/analytics-dashboard.md"],
        ["pages/submissions.md", "navigation/authentication/submissions.md"],
        ["data/grades_sidebar.yml", "_data/grades_sidebar.yml"],
        ["data/grades_hub.yml", "_data/grades_hub.yml"],
        ["_includes/submissions/creator-dashboard.html", "_includes/submissions/creator-dashboard.html"],
        ["sass/submissions.scss", "_sass/open-coding/submissions.scss"],
        ["js/analytics/grade-calculator.js", "assets/js/analytics/grade-calculator.js"]
      ]
      File.write(manifest, JSON.generate("files" => old.map { |source, destination| { "source" => source, "destination" => destination } }))
      ProjectPublisher.run("publish", project, workspace)
      File.write(manifest, current)
      extras = {
        "pages/new-page.md" => "navigation/projects/grades/new-page.md",
        "js/new.js" => "assets/js/projects/grades/new.js",
        "sass/new.scss" => "_sass/projects/grades/new.scss",
        "_includes/new.html" => "_includes/projects/grades/new.html",
        "data/new.yml" => "_data/projects/grades/new.yml"
      }
      before = command("ruby", File.join(workspace, "scripts/publish_project.rb"), "fingerprint", project, workspace)
      extras.each_key { |source| File.write(File.join(project, source), "new file") }
      after = command("ruby", File.join(workspace, "scripts/publish_project.rb"), "fingerprint", project, workspace)
      refute_equal before, after
      command("make", "-f", TEMPLATE, "-C", project, "assets", "WORKSPACE_ROOT=#{workspace}")
      old.each do |_, destination|
        next if destination == "assets/js/analytics/grade-calculator.js"
        refute File.exist?(File.join(workspace, destination)), destination
      end
      ProjectPublisher.files(project, workspace).each do |source, destination|
        assert_equal File.binread(source), File.binread(destination)
        command("git", "-C", workspace, "check-ignore", "-q", "--", destination)
      end
      extras.each do |source, destination|
        assert_equal "new file", File.read(File.join(workspace, destination))
        FileUtils.rm(File.join(project, source))
      end
      assert_equal before, command("ruby", File.join(workspace, "scripts/publish_project.rb"), "fingerprint", project, workspace)
      command("make", "-f", TEMPLATE, "-C", project, "assets", "WORKSPACE_ROOT=#{workspace}")
      extras.each_value { |destination| refute File.exist?(File.join(workspace, destination)) }
      command("make", "-f", TEMPLATE, "-C", project, "clean", "WORKSPACE_ROOT=#{workspace}")
      refute File.exist?(File.join(workspace, "_data/projects/grades/grades_hub.yml"))
      command("make", "-f", TEMPLATE, "-C", project, "assets", "WORKSPACE_ROOT=#{workspace}")
      assert File.file?(File.join(workspace, "_data/projects/grades/grades_hub.yml"))
    end
  end

  def test_topics_and_capstone_migrate_clean_and_republish_only_ignored_outputs
    LEGACY.each do |name, entries|
      in_workspace do |workspace|
        project = project_copy(workspace, name)
        manifest_path = File.join(project, "distribution.json")
        current = File.read(manifest_path)
        legacy = entries.map { |source, destination| { "source" => source, "destination" => destination } }
        File.write(manifest_path, JSON.generate("files" => legacy))
        ProjectPublisher.run("publish", project, workspace)
        old_paths = ProjectPublisher.files(project, workspace).map(&:last)

        File.write(manifest_path, current)
        command("make", "-f", TEMPLATE, "-C", project, "assets", "WORKSPACE_ROOT=#{workspace}")
        mappings = ProjectPublisher.files(project, workspace)
        new_paths = mappings.map(&:last)
        (old_paths - new_paths).each { |path| refute File.exist?(path), path }
        mappings.each { |source, destination| assert_equal File.binread(source), File.binread(destination) }

        relative = new_paths.map { |path| path.delete_prefix("#{workspace}/") }
        ignored = command("git", "-C", workspace, "check-ignore", "--", *relative).lines.map(&:strip)
        assert_equal relative.sort, ignored.sort, "Every #{name} output uses a generic ignored project root"
        assert relative.all? { |path| path.match?(%r{\A(?:navigation|_includes|_plugins|_data|_posts|_sass|assets/js|assets/css)/projects/#{name}/}) }

        command("make", "-f", TEMPLATE, "-C", project, "clean", "WORKSPACE_ROOT=#{workspace}")
        new_paths.each { |path| refute File.exist?(path), path }
        assert File.file?(File.join(project, "distribution.json"))
        command("make", "-f", TEMPLATE, "-C", project, "assets", "WORKSPACE_ROOT=#{workspace}")
        new_paths.each { |path| assert File.file?(path), path }
      end
    end
  end

  def test_new_roots_are_cleaned_even_without_a_distribution_cache
    in_workspace do |workspace|
      project = project_copy(workspace, "topics")
      paths = %w[navigation _data _plugins _layouts].map do |root|
        path = File.join(workspace, root, "projects/topics/orphan")
        FileUtils.mkdir_p(File.dirname(path))
        File.write(path, "old output")
        path
      end
      command("make", "-f", TEMPLATE, "-C", project, "clean", "WORKSPACE_ROOT=#{workspace}")
      paths.each { |path| refute File.exist?(path), path }
    end
  end

  def test_microblog_migrates_to_project_paths_and_republishes_after_clean
    in_workspace do |workspace|
      project = project_copy(workspace, "microblog")
      manifest = File.join(project, "distribution.json")
      legacy = [
        { "source" => "js/microblog.js", "destination" => "assets/js/api/microblog.js" },
        { "source" => "pages/review.md", "destination" => "navigation/review.md" }
      ]
      File.write(manifest, JSON.generate("files" => legacy))
      ProjectPublisher.run("publish", project, workspace)
      FileUtils.rm(manifest)
      command("make", "-f", TEMPLATE, "-C", project, "assets", "WORKSPACE_ROOT=#{workspace}")
      legacy.each { |entry| refute File.exist?(File.join(workspace, entry.fetch("destination"))) }
      mappings = {
        "navigation/microblog_foundation.html" => "_includes/projects/microblog/microblog_foundation.html",
        "pages/review.md" => "navigation/projects/microblog/review.md"
      }
      %w[microblog.scss microblog-review.scss].each do |name|
        mappings["sass/#{name}"] = "_sass/projects/microblog/#{name}"
      end
      %w[microblog.js microblog-rate-limit.js microblog-notifications.js microblog-review.js
         quick-access.js capstone-microblog-badges.js microblog-authors.json].each do |name|
        mappings["js/#{name}"] = "assets/js/projects/microblog/#{name}"
      end
      paths = mappings.values
      mappings.each { |source, destination| assert_equal File.binread(File.join(project, source)), File.binread(File.join(workspace, destination)) }
      ignored = command("git", "-C", workspace, "check-ignore", "--", *paths).lines.map(&:strip)
      assert_equal paths.sort, ignored.sort
      command("make", "-f", TEMPLATE, "-C", project, "clean", "WORKSPACE_ROOT=#{workspace}")
      paths.each { |path| refute File.exist?(File.join(workspace, path)), path }
      command("make", "-f", TEMPLATE, "-C", project, "assets", "WORKSPACE_ROOT=#{workspace}")
      mappings.each { |source, destination| assert_equal File.binread(File.join(project, source)), File.binread(File.join(workspace, destination)) }
    end
  end

  def test_microblog_published_files_render_in_jekyll
    in_workspace do |workspace|
      project = project_copy(workspace, "microblog")
      command("make", "-f", TEMPLATE, "-C", project, "assets", "WORKSPACE_ROOT=#{workspace}")
      reader = File.join(workspace, "_includes/projects/courses/reader/start.html")
      FileUtils.mkdir_p(File.dirname(reader))
      FileUtils.cp(File.join(ROOT, "_projects/systems/courses/reader/start.html"), reader)
      ratings = File.join(workspace, "_includes/projects/lesson-feedback/lesson-feedback-ratings.html")
      FileUtils.mkdir_p(File.dirname(ratings))
      File.write(ratings, "Ratings form")
      FileUtils.mkdir_p(File.join(workspace, "_layouts"))
      File.write(File.join(workspace, "_layouts/page.html"), <<~LIQUID)
        {% if page.microblog or page.team_teach and page.assignment %}{% include projects/microblog/microblog_foundation.html %}{% endif %}
        {% if page.document_reader %}{% include projects/courses/reader/start.html %}</div></div></div>{% endif %}
        {{ content }}
      LIQUID
      {
        "ordinary" => "microblog: true\nauthors: [author1]",
        "reader" => "microblog: true\ndocument_reader: {courses: {}, default_course: csp}",
        "team" => "team_teach: true\nassignment: true\ndocument_reader: {courses: {}, default_course: csp}",
        "disabled" => "microblog: false\ndocument_reader: {courses: {}, default_course: csp}"
      }.each do |name, frontmatter|
        File.write(File.join(workspace, "#{name}.md"), "---\nlayout: page\n#{frontmatter}\n---\n#{name}\n")
      end
      FileUtils.mkdir_p(File.join(workspace, "assets/css"))
      %w[mixins/_variables.scss mixins/_panel.scss mixins/_forms.scss elements/tables/_main.scss dm-bell.scss].each do |path|
        destination = File.join(workspace, "_sass/open-coding", path)
        FileUtils.mkdir_p(File.dirname(destination))
        FileUtils.cp(File.join(ROOT, "_sass/open-coding", path), destination)
      end
      File.write(File.join(workspace, "assets/css/microblog.scss"), "---\n---\n$red: #e53e3e;\n@import 'open-coding/mixins/variables';\n@import 'open-coding/mixins/panel';\n@import 'open-coding/mixins/forms';\n@import 'projects/microblog/microblog';\n@import 'projects/microblog/microblog-review';\n@import 'open-coding/elements/tables/main';\n@import 'open-coding/dm-bell';\n")
      site = Jekyll::Site.new(Jekyll.configuration(
        "source" => workspace, "destination" => File.join(workspace, "_site"),
        "layouts_dir" => File.join(workspace, "_layouts"), "includes_dir" => File.join(workspace, "_includes"),
        "config" => [], "plugins_dir" => [], "quiet" => true, "baseurl" => "/preview"
      ))
      site.process
      %w[ordinary reader team disabled].each do |name|
        document = Nokogiri::HTML(File.read(File.join(site.dest, "#{name}.html")))
        enabled = name != "disabled"
        assert_equal enabled ? 1 : 0, document.css("#microblog-toggle-btn").size, name
        assert_equal enabled ? 1 : 0, document.css("#microblog-panel").size
        assert_equal %w[reader team].include?(name) ? 1 : 0, document.css(".document-reader__toolbar #microblog-toggle-btn").size
        assert_equal name == "team" ? 1 : 0, document.css("#microblog-ratings-panel").size
      end
      assert File.file?(File.join(site.dest, "review.html"))
      ordinary = File.read(File.join(site.dest, "ordinary.html"))
      assert_includes ordinary, "/preview/assets/js/projects/microblog/microblog.js"
      assert_includes ordinary, "/preview/assets/js/projects/microblog/quick-access.js"
      assert_includes ordinary, 'class="ocs__table ocs__table--list microblog-table"'
      assert_includes File.read(File.join(site.dest, "review.html")), "/preview/assets/js/projects/microblog/microblog-review.js"
      document = Nokogiri::HTML(ordinary)
      assert_equal 1, document.css("#microblog-panel .ocs__card-header.microblog-panel-header .ocs__truncate.microblog-panel-title").size
      %w[microblog-modal microblog-qr-modal reply-modal].each do |id|
        assert_equal 1, document.css("##{id}.ocs__modal.hidden .ocs__modal-card").size
      end
      authors = JSON.parse(File.read(File.join(site.dest, "assets/js/projects/microblog/microblog-authors.json")))
      assert authors.any? { |entry| entry["authors"] == ["author1"] && entry["path"].end_with?("ordinary.html") }
      css = File.read(File.join(site.dest, "assets/css/microblog.css"))
      assert_includes css, ".microblog-panel"
      assert_includes css, ".review-page"
      assert_match(/^\s*\.ocs__table\.ocs__table--list\s*\{[^}]*background:\s*transparent/m, css)
      assert_match(/^\s*\.ocs__table\.ocs__table--list tbody tr:nth-child\(even\):hover\s*\{\s*background:\s*transparent/m, css)
      assert_match(/\.microblog-modal\.ocs__modal\.hidden\s*\{\s*display:\s*none/, css)
      assert_match(/\.microblog-panel\s*\{[^}]*border:\s*1px solid var\(--field-border, var\(--ui-border\)\);[^}]*box-shadow:/m, css)
      assert_match(/box-shadow:\s*0 0 20px 4px color-mix\(in srgb, var\(--pref-text-color\) 25%, transparent\)/, css)
      assert_match(/\.user-theme-active \.microblog-panel\s*\{\s*border-color:\s*var\(--field-border, var\(--ui-border\)\) !important/, css)
      assert_match(/\.microblog-panel:not\(\.open\)\s*\{\s*box-shadow:\s*none/, css)
      %w[microblog-filter-page microblog-filter-many microblog-icon-btn].each do |name|
        assert_match(/\.#{name}\.ocs__btn\.small[^{]*\{[^}]*padding:\s*0;/, css)
      end
    end
  end

  def test_jekyll_loads_nested_plugins_data_and_pages_without_adding_posts
    in_workspace do |workspace|
      %w[topics capstone].each do |name|
        project = project_copy(workspace, name)
        if name == "capstone"
          manifest_path = File.join(project, "distribution.json")
          manifest = JSON.parse(File.read(manifest_path))
          manifest["files"].reject! { |entry| entry["source"] == "posts" }
          File.write(manifest_path, JSON.generate(manifest))
        end
        ProjectPublisher.run("publish", project, workspace)
      end
      FileUtils.mkdir_p(File.join(workspace, "_layouts"))
      File.write(File.join(workspace, "_layouts/opencs.html"), "<main>{{ content }}</main>")
      FileUtils.mkdir_p(File.join(workspace, "_posts"))
      File.write(File.join(workspace, "_posts/2026-01-01-example.md"), <<~POST)
        ---
        title: Example
        categories: [Java]
        permalink: /example/
        capstone_project: {course: CSA, school_year: "2026-2027"}
        ---
        Example lesson.
      POST
      code = <<~RUBY
        require "jekyll"
        site = Jekyll::Site.new(Jekyll.configuration(
          "source" => ARGV.fetch(0), "destination" => File.join(ARGV.fetch(0), "_site"),
          "layouts_dir" => File.join(ARGV.fetch(0), "_layouts"),
          "config" => [], "quiet" => true,
          "baseurl" => "/preview", "future" => true
        ))
        site.process
        abort "Landing pages became posts" unless site.posts.docs.size == 1
      RUBY
      command(RbConfig.ruby, "-e", code, workspace)
      site = File.join(workspace, "_site")
      %w[topics/index.html search/index.html capstone/index.html topics/view/example/index.html].each do |path|
        assert File.file?(File.join(site, path)), path
      end
      index = JSON.parse(File.read(File.join(site, "assets/js/projects/topics/data.json")))
      assert_equal ["/example/"], index.map { |entry| entry.fetch("url") }
      browser = File.read(File.join(site, "topics/index.html"))
      assert_includes browser, "/preview/assets/js/projects/topics/browser.js"
      assert_includes browser, "&quot;python&quot;", "Unit names are read from namespaced YAML"
      capstone = File.read(File.join(site, "capstone/index.html"))
      assert_includes capstone, "/preview/assets/js/projects/capstone/browser.js"
      assert_includes capstone, 'data-year="2026-2027"'
    end
  end
end
