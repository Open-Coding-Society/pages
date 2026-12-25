# frozen_string_literal: true

require "fileutils"
require "jekyll"
require "minitest/autorun"
require "nokogiri"
require "open3"
require "tmpdir"
require "yaml"
require_relative "../plugins/derivative_preview"
require_relative "../../../../scripts/publish_project"

class DerivativePreviewTest < Minitest::Test
  ROOT = File.expand_path("../../../..", __dir__)

  def with_site
    Dir.mktmpdir("website-preview-") do |directory|
      source = File.realpath(directory)
      %w[
        index.md
        _projects/systems/ocs-in-a-kit/website/index.md
        _projects/systems/ocs-in-a-kit/business/index.md
        _projects/systems/ocs-in-a-kit/education/index.md
        _projects/systems/ocs-in-a-kit/vr/index.md
        _projects/lessons/newbies/examples/about.md
        _projects/lessons/newbies/_includes/about-example.html
      ].each do |path|
        target = File.join(source, path)
        FileUtils.mkdir_p(File.dirname(target))
        FileUtils.cp(File.join(ROOT, path), target)
      end
      FileUtils.mkdir_p(File.join(source, "_layouts"))
      File.write(File.join(source, "_layouts/opencs.html"), '{% include themes/minima/header.html %}<main>{{ content }}</main>')
      File.write(File.join(source, "_layouts/post.html"), '{% include themes/minima/header.html %}<main><h1>{{ page.title }}</h1><p class="reading-time">Reading time</p>{{ content }}</main>')
      FileUtils.mkdir_p(File.join(source, "_includes/themes/minima"))
      FileUtils.cp(File.join(ROOT, "_includes/themes/minima/header.html"),
                   File.join(source, "_includes/themes/minima/header.html"))
      {
        "navigation/projects/onboarding/index.md" => ["Onboard", "/onboarding/"],
        "navigation/projects/courses/course.md" => ["Courses", "/courses/"],
        "navigation/projects/topics/topics.md" => ["Topics", "/topics/"],
        "navigation/projects/grades/index.md" => ["Grades", "/grades/"],
        "navigation/projects/events/index.md" => ["Events", "/events/"],
        "navigation/projects/calendar/index.md" => ["Calendar", "/calendar"],
        "navigation/projects/messages/dm.md" => ["Messages", "/dm"],
        "navigation/projects/capstone/capstone.md" => ["Capstone", "/capstone/"]
      }.each do |path, (title, url)|
        target = File.join(source, path)
        FileUtils.mkdir_p(File.dirname(target))
        File.write(target, "---\ntitle: #{title}\npermalink: #{url}\n---\n")
      end
      FileUtils.mkdir_p(File.join(source, "_includes/projects/cs-pathway"))
      FileUtils.mkdir_p(File.join(source, "_includes/projects/about"))
      FileUtils.cp(File.join(ROOT, "_projects/lessons/newbies/_includes/about-example.html"),
                   File.join(source, "_includes/projects/about/about-example.html"))
      File.write(File.join(source, "_includes/projects/cs-pathway/ocs-home.html"), "Pages home")
      yield source
    end
  end

  def build(source, preview, business: false, education: false, vr: false)
    minima = YAML.safe_load_file(File.join(ROOT, "_config.yml")).fetch("minima")
    settings = {}
    if preview || business || education || vr
      kit = if business then "business" elsif education then "education" elsif vr then "vr" else "website" end
      settings = YAML.safe_load_file(File.join(ROOT, "_projects/systems/ocs-in-a-kit/#{kit}/_config.preview.yml"))
      minima = minima.merge(settings.fetch("minima"))
    end
    config = Jekyll.configuration(
      "config" => [], "source" => source, "destination" => File.join(source, "_site"),
      "plugins" => [], "incremental" => true, "quiet" => true, "website_preview" => preview, "business_preview" => business,
      "education_preview" => education, "vr_preview" => vr,
      "minima" => minima, "baseurl" => "/preview", "spring" => settings["spring"],
      "courses_enabled" => settings["courses_enabled"], "messages_enabled" => settings["messages_enabled"],
      "profile_enabled" => settings["profile_enabled"]
    )
    Dir.chdir(source) { Jekyll::Site.new(config).process }
  end

  def test_business_preview_has_its_own_hub_and_spring_enabled
    with_site do |source|
      build(source, false, business: true)
      home = File.read(File.join(source, "_site/index.html"))
      page = Nokogiri::HTML(home)
      assert_empty page.css("main h1, main .reading-time")
      assert_equal ["Index", "Topics", "Events", "Calendar", "Messages", "Login"],
                   page.css(".trigger > a").map { |link| link.text.strip }
      assert_equal %w[Events Calendar Messages Topics GameBuilder], page.css(".ocs__nav-card-title").map { |card| card.text.strip }.first(5)
      assert_includes home, "/assets/js/api/dm-notifications.js"
      assert_includes home, "profileEnabled: true"
      refute_includes home, "/assets/js/course-entry.js"
      config = YAML.safe_load_file(File.join(ROOT, "_projects/systems/ocs-in-a-kit/business/_config.preview.yml"))
      assert_equal true, config.fetch("spring")
    end
  end

  def test_education_preview_has_its_own_hub_with_courses_and_spring
    with_site do |source|
      build(source, false, education: true)
      home = File.read(File.join(source, "_site/index.html"))
      page = Nokogiri::HTML(home)
      assert_empty page.css("main h1, main .reading-time")
      assert_equal ["Index", "CSSE", "Topics", "Grades", "Calendar", "Login"],
                   page.css(".trigger > a").map { |link| link.text.strip }
      assert_equal ["Courses", "Grades", "Calendar", "Messages", "Help Desk", "Topics", "GameBuilder", "UI Builder"],
                   page.css(".ocs__nav-card-title").map { |card| card.text.strip }
      assert_equal "/preview/navigation/courses/", page.css("main .ocs__nav-card").first["href"]
      assert_includes home, "/assets/js/course-entry.js"
      assert_includes home, "/assets/js/api/dm-notifications.js"
      assert_includes home, "profileEnabled: true"
      config = YAML.safe_load_file(File.join(ROOT, "_projects/systems/ocs-in-a-kit/education/_config.preview.yml"))
      assert_equal true, config.fetch("spring")
      assert_equal true, config.fetch("courses_enabled")
    end
  end

  def test_vr_preview_links_only_to_published_projects
    with_site do |source|
      build(source, false, vr: true)
      home = File.read(File.join(source, "_site/index.html"))
      page = Nokogiri::HTML(home)
      assert_empty page.css("main h1, main .reading-time")
      assert_equal %w[Index Topics Login], page.css(".trigger > a").map { |link| link.text.strip }
      assert_equal ["/preview/topics/"], page.css("main .ocs__nav-card").map { |card| card["href"] }
      assert_includes home, "The VR hub is not part of this build yet."
      assert_includes home, "profileEnabled: false"
      refute_includes home, "/assets/js/course-entry.js"
      refute_includes home, "/assets/js/api/dm-notifications.js"

      hub = File.join(source, "navigation/projects/vrexperience/hub.md")
      FileUtils.mkdir_p(File.dirname(hub))
      File.write(hub, "---\ntitle: VR Experience\npermalink: /vrexperience/\n---\n")
      FileUtils.mkdir_p(File.join(source, "_posts"))
      File.write(File.join(source, "_posts/2026-12-25-godot-start.md"), "---\ntitle: Godot\npermalink: /godot/\n---\n")
      build(source, false, vr: true)
      home = File.read(File.join(source, "_site/index.html"))
      page = Nokogiri::HTML(home)
      assert_equal ["Index", "VR Experience", "Topics", "Login"], page.css(".trigger > a").map { |link| link.text.strip }
      assert_equal %w[/preview/vrexperience/ /preview/godot/ /preview/topics/],
                   page.css("main .ocs__nav-card").map { |card| card["href"] }
      refute_includes home, "The VR hub is not part of this build yet."
    end
  end

  def test_rejects_two_enabled_previews
    with_site do |source|
      error = assert_raises(RuntimeError) { build(source, false, business: true, education: true) }
      assert_includes error.message, "Only one derivative preview"
    end
  end

  def test_education_command_selects_education_tags
    output, status = Open3.capture2e("make", "-s", "education", "MAKE=echo", chdir: ROOT)
    assert status.success?, output
    %w[systems/courses systems/blogs systems/grades systems/class_manage systems/help-desk systems/lesson-feedback
       systems/calendar systems/messages lessons/java lessons/python lessons/flask lessons/lesson-builder systems/ocs-in-a-kit].each do |project|
      assert_includes output, project
    end
    %w[games/cs-pathway systems/onboarding systems/calls systems/scraper lessons/spring].each { |project| refute_includes output, project }
    assert_includes output, "_config.yml,_projects/systems/ocs-in-a-kit/education/_config.preview.yml"
  end

  def test_vr_command_selects_vr_tags
    output, status = Open3.capture2e("make", "-s", "vr", "MAKE=echo", chdir: ROOT)
    assert status.success?, output
    %w[systems/login systems/microblog systems/topics systems/ocs-in-a-kit].each { |project| assert_includes output, project }
    %w[systems/courses systems/messages systems/calls games/gamify lessons/flask].each { |project| refute_includes output, project }
    assert_includes output, "_config.yml,_projects/systems/ocs-in-a-kit/vr/_config.preview.yml"
  end

  def test_vr_command_picks_up_the_hub_when_it_is_registered
    Dir.mktmpdir("vr-tags-") do |directory|
      registry = File.join(directory, "projects")
      File.write(registry, "systems/vrexperience:vr\nlessons/godot:education\nsystems/ocs-in-a-kit\n")
      output, status = Open3.capture2e("make", "-s", "vr", "MAKE=echo", "PROJECT_FILE=#{registry}", chdir: ROOT)
      assert status.success?, output
      assert_includes output, "systems/vrexperience"
      refute_includes output, "lessons/godot"
    end
  end

  def test_business_command_selects_business_tags
    output, status = Open3.capture2e("make", "-s", "business", "MAKE=echo", chdir: ROOT)
    assert status.success?, output
    %w[systems/calendar systems/events systems/messages systems/calls systems/scraper systems/microblog systems/profile systems/ocs-in-a-kit].each do |project|
      assert_includes output, project
    end
    refute_includes output, "lessons/flask"
    assert_includes output, "_projects/systems/ocs-in-a-kit/business/_config.preview.yml"
  end

  def test_switches_home_and_about_without_leaving_preview_pages_in_normal_mode
    with_site do |source|
      build(source, false)
      assert_includes File.read(File.join(source, "_site/index.html")), "Pages home"

      build(source, true)
      home = File.read(File.join(source, "_site/index.html"))
      assert_includes home, "This is a starting point for your website."
      page = Nokogiri::HTML(home)
      assert_empty page.css("main h1, main .reading-time")
      assert_equal ["Index", "Topics", "About", "Login"], page.css(".trigger > a").map { |link| link.text.strip }
      assert_equal ["/preview/", "/preview/topics/", "/preview/about/", "/preview/login"],
                   page.css(".trigger > a").map { |link| link["href"] }
      assert_equal ["GameBuilder", "UI Builder"], page.css("main .ocs__nav-card strong").map { |card| card.text.strip }
      refute_includes home, "/assets/js/course-entry.js"
      refute_includes home, "/assets/js/api/dm-notifications.js"
      assert_includes home, "profileEnabled: false"
      assert_equal ["/preview/gamebuilder/v2/", "/preview/ui-builder/"],
                   page.css("main .ocs__nav-card").map { |card| card["href"] }
      assert_includes File.read(File.join(source, "_site/about/index.html")), "As a conversation Starter"

      build(source, false)
      normal = File.read(File.join(source, "_site/index.html"))
      assert_includes normal, "Pages home"
      assert_equal ["Onboard", "CSSE", "Topics", "Grades", "Capstone", "Login"],
                   Nokogiri::HTML(normal).css(".trigger > a").map { |link| link.text.strip }
      refute File.exist?(File.join(source, "_site/about/index.html"))
    end
  end

  def test_preview_omits_topics_when_its_page_is_not_published
    with_site do |source|
      FileUtils.rm(File.join(source, "navigation/projects/topics/topics.md"))
      build(source, true)
      page = Nokogiri::HTML(File.read(File.join(source, "_site/index.html")))
      assert_equal ["Index", "About", "Login"], page.css(".trigger > a").map { |link| link.text.strip }
    end
  end

  def test_flask_only_lessons_do_not_load_course_or_spring_features
    with_site do |source|
      FileUtils.cp(File.join(ROOT, "_projects/systems/blogs/layouts/post.html"),
                   File.join(source, "_layouts/post.html"))
      %w[reading_time.html submission_school_calendar.html].each do |name|
        FileUtils.cp(File.join(ROOT, "_includes", name), File.join(source, "_includes"))
      end
      File.write(File.join(source, "lesson.md"), <<~PAGE)
        ---
        layout: post
        title: Lesson
        permalink: /lesson/
        courses: { csse: { week: 1 } }
        assignment: true
        chat: true
        show_reading_time: false
        ---
        Lesson content
      PAGE

      build(source, true)
      lesson = File.read(File.join(source, "_site/lesson/index.html"))
      assert_includes lesson, "Lesson content"
      refute_includes lesson, "Submit Assignment"
      refute_includes lesson, "data-add-doc-to-calendar"

      File.write(File.join(source, "lesson.md"), "---\nlayout: post\ntitle: Lesson\npermalink: /lesson/\n---\nLesson content\n")
      build(source, false)
      assert_includes File.read(File.join(source, "_site/lesson/index.html")), "data-add-doc-to-calendar"
    end
  end

  def test_reports_a_conflicting_about_page
    with_site do |source|
      File.write(File.join(source, "other.md"), "---\npermalink: /about/\n---\nAnother page\n")
      error = assert_raises(RuntimeError) { build(source, true) }
      assert_includes error.message, "another page already uses /about/"
    end
  end

  def test_website_command_uses_dev_with_the_preview_configuration
    output, status = Open3.capture2e("make", "-s", "website", "MAKE=echo", chdir: ROOT)
    assert status.success?, output
    %w[dev games/gamify lessons/newbies systems/gamebuilder systems/ocs-in-a-kit systems/ui-builder].each do |project|
      assert_includes output, project
    end
    refute_includes output, "lessons/flask"
    assert_includes output, "_config.yml,_projects/systems/ocs-in-a-kit/website/_config.preview.yml"
  end

  def test_dev_selection_includes_the_website_projects
    goals = "dev games/gamify lessons/newbies systems/gamebuilder systems/ocs-in-a-kit systems/ui-builder"
    makefile = "website-selection:\n\t@echo $(ACTIVE_DEV_PROJECTS)\n"
    output, status = Open3.capture2e("make", "-s", "-f", "Makefile", "-f", "-", "website-selection",
                                     "ORIGINAL_GOALS=#{goals}", chdir: ROOT, stdin_data: makefile)
    assert status.success?, output
    goals.split.drop(1).each { |project| assert_includes output.split, project }
  end

  def test_registry_tags_select_exact_matches_in_any_order
    Dir.mktmpdir("project-tags-") do |directory|
      registry = File.join(directory, "projects")
      File.write(registry, <<~PROJECTS)
        # ignored:dev,website
          # also ignored:business
        games/first:website,dev
        games/second:dev,website
        games/third:business,dev,education
        games/fourth:vr
        games/fifth:vrexperience
        games/prefix:development,websites
        games/untagged
      PROJECTS
      makefile = "selection:\n\t@echo all=$(ALL_PROJECTS)\n\t@echo dev=$(DEV_PROJECTS)\n\t@echo website=$(WEBSITE_PROJECTS)\n\t@echo business=$(BUSINESS_PROJECTS)\n\t@echo education=$(EDUCATION_PROJECTS)\n\t@echo vr=$(VR_PROJECTS)\n"
      output, error, status = Open3.capture3("make", "-s", "-f", "Makefile", "-f", "-", "selection",
                                             "PROJECT_FILE=#{registry}", "ORIGINAL_GOALS=", chdir: ROOT, stdin_data: makefile)
      assert status.success?, error
      assert_empty error
      lines = output.lines.map(&:strip)
      assert_equal "all=games/first games/second games/third games/fourth games/fifth games/prefix games/untagged", lines[0]
      assert_equal "dev=games/first games/second games/third", lines[1]
      assert_equal "website=games/first games/second", lines[2]
      assert_equal "business=games/third", lines[3]
      assert_equal "education=games/third", lines[4]
      assert_equal "vr=games/fourth", lines[5]
    end
  end

  def test_transfer_installs_website_bundle_after_sync_and_before_build
    workflow = YAML.safe_load_file(File.join(ROOT, ".github/workflows/website-transfer.yml"))
    steps = workflow.fetch("jobs").fetch("prepare").fetch("steps")
    sync = steps.index { |step| step["name"] == "Stage and transfer sources" }
    bundle = steps.index do |step|
      step["uses"] == "ruby/setup-ruby@v1" &&
        step.dig("with", "working-directory") == "website-checkout" &&
        step.dig("with", "bundler-cache") == true
    end
    build = steps.index { |step| step["name"] == "Build and verify Website" }

    refute_nil sync
    refute_nil bundle
    refute_nil build
    assert_operator sync, :<, bundle
    assert_operator bundle, :<, build
  end

  def test_website_command_uses_the_registry_selection
    Dir.mktmpdir("website-tags-") do |directory|
      registry = File.join(directory, "projects")
      File.write(registry, "games/selected:dev,website\ngames/not-selected:dev\nsystems/ocs-in-a-kit\n")
      output, status = Open3.capture2e("make", "-s", "website", "MAKE=echo", "PROJECT_FILE=#{registry}", chdir: ROOT)
      assert status.success?, output
      assert_includes output, "games/selected"
      refute_includes output, "games/not-selected"
      assert_includes output, "systems/ocs-in-a-kit"
    end

  end

  def test_website_command_uses_site_configuration_without_the_preview_helper
    Dir.mktmpdir("website-tags-") do |directory|
      registry = File.join(directory, "projects")
      File.write(registry, "games/selected:website\n")
      output, status = Open3.capture2e("make", "-s", "website", "MAKE=echo", "PROJECT_FILE=#{registry}", chdir: ROOT)
      assert status.success?, output
      assert_includes output, "games/selected"
      refute_includes output, "systems/ocs-in-a-kit"
      assert_includes output, 'JEKYLL_CONFIG=_config.yml'
      refute_includes output, "_config.preview.yml"
    end
  end

  def test_server_and_rebuild_use_the_same_preview_configuration
    config = "_config.yml,_projects/systems/ocs-in-a-kit/website/_config.preview.yml"
    %w[jekyll-serve watch-rebuild].each do |target|
      output, status = Open3.capture2e("make", "-n", target, "JEKYLL_CONFIG=#{config}", chdir: ROOT)
      assert status.success?, output
      assert_includes output, %(--config "#{config}")
    end
  end

  def test_published_plugin_is_loaded_by_jekyll
    with_site do |source|
      ProjectPublisher.run("publish", File.join(ROOT, "_projects/systems/ocs-in-a-kit"), source)
      minima = YAML.safe_load_file(File.join(ROOT, "_config.yml")).fetch("minima")
      File.write(File.join(source, "_config.yml"), YAML.dump("plugins" => [], "minima" => minima))
      config = "_projects/systems/ocs-in-a-kit/website/_config.preview.yml"
      FileUtils.cp(File.join(ROOT, config), File.join(source, config))
      output, status = Open3.capture2e({ "BUNDLE_GEMFILE" => File.join(ROOT, "Gemfile") },
                                      "bundle", "exec", "jekyll", "build", "--config", "_config.yml,#{config}",
                                      chdir: source)
      assert status.success?, output
      home = File.read(File.join(source, "_site/index.html"))
      assert_includes home, "This is a starting point for your website."
      assert_equal ["Index", "Topics", "About", "Login"],
                   Nokogiri::HTML(home).css(".trigger > a").map { |link| link.text.strip }
      assert File.file?(File.join(source, "_site/about/index.html"))
    end
  end
end
