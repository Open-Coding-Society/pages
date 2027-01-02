require "minitest/autorun"
require "jekyll"
require "nokogiri"
require "tmpdir"
require "fileutils"
require "json"
require_relative "../../../../scripts/publish_project"

class OcsLandingTest < Minitest::Test
  ROOT = File.expand_path("../../../..", __dir__)
  PROJECT = File.expand_path("..", __dir__)
  COURSES = File.join(ROOT, "_projects/systems/courses/data")

  def setup
    @source = Dir.mktmpdir("ocs-landing-")
    ProjectPublisher.run("publish", File.join(ROOT, "_projects/systems/runners"), @source)
    files = {
      File.join(ROOT, "index.md") => "index.md",
      File.join(ROOT, "_projects/systems/onboarding/index.md") => "navigation/projects/onboarding/index.md",
      File.join(ROOT, "_includes/themes/minima/header.html") => "_includes/themes/minima/header.html",
      File.join(PROJECT, "navigation/ocs-home.html") => "_includes/projects/cs-pathway/ocs-home.html"
    }
    %w[csse csp csa csh].each do |code|
      files[File.join(COURSES, "#{code}.yml")] = "_data/#{code}.yml"
    end
    files.each do |source, target|
      destination = File.join(@source, target)
      FileUtils.mkdir_p(File.dirname(destination))
      FileUtils.cp(source, destination)
    end
    FileUtils.mkdir_p(File.join(@source, "_layouts"))
    File.write(File.join(@source, "_layouts/opencs.html"),
               '{% include themes/minima/header.html %}<main>{{ content }}</main>')
    {
      "navigation/projects/courses/course.md" => "courses/pages/course.md",
      "navigation/projects/topics/topics.md" => "topics/pages/topics.md",
      "navigation/projects/capstone/capstone.md" => "capstone/pages/capstone.md",
      "navigation/projects/grades/index.md" => "grades/index.md",
      "navigation/projects/events/index.md" => "events/index.md",
      "navigation/projects/calendar/index.md" => "calendar/index.md",
      "navigation/projects/messages/dm.md" => "messages/pages/dm.md",
      "navigation/projects/profile/index.md" => "profile/index.md",
      "navigation/projects/gamebuilder/index.md" => "gamebuilder/index.md",
      "navigation/projects/ui-builder/editor.md" => "ui-builder/pages/editor.md",
      "navigation/projects/help-desk/help-desk.md" => "help-desk/pages/help-desk.md"
    }.each do |destination, source|
      front_matter = File.read(File.join(ROOT, "_projects/systems", source)).split("---", 3)[1]
      metadata = YAML.safe_load(front_matter).slice("title", "permalink")
      target = File.join(@source, destination)
      FileUtils.mkdir_p(File.dirname(target))
      File.write(target, "#{YAML.dump(metadata)}---\n")
    end
    @config = YAML.load_file(File.join(ROOT, "_config.yml"))
    render_site
  end

  def render_site(landing: @config.fetch("landing"))
    site = Jekyll::Site.new(Jekyll.configuration(
      "source" => @source, "destination" => File.join(@source, "_site"),
      "layouts_dir" => File.join(@source, "_layouts"),
      "config" => [], "plugins" => [], "plugins_dir" => [], "quiet" => true, "baseurl" => "/preview",
      "minima" => @config.fetch("minima"), "landing" => landing
    ))
    site.process
    @html = File.read(File.join(@source, "_site/index.html"))
    @page = Nokogiri::HTML(@html)
  end

  def teardown
    FileUtils.remove_entry(@source)
  end

  def test_home_introduces_ocs_then_cards_then_the_optional_game
    @config.fetch("landing").fetch("cards").each do |card|
      assert_match %r{\Anavigation/projects/[^/]+/[^/]+\.md\z}, card.fetch("page")
    end
    assert_equal "Open Coding Society", @page.at_css("main header h2").text
    assert @html.index('id="explore-ocs"') < @html.index('id="course-explorer"')
    cards = @page.css("#explore-ocs .ocs__nav-card")
    assert_equal @config.fetch("landing").fetch("cards").map { |card| card.fetch("title") },
                 cards.map { |card| card.at_css("strong").text }
    %w[Onboarding Courses Topics Capstone Calendar].each do |title|
      assert cards.any? { |card| card.at_css("strong").text == title }, "Missing #{title} card"
    end
    assert cards.any? { |card| card.at_css("strong").text == "Calendar" && card["href"] == "/preview/calendar" }
    cards.each do |card|
      assert card["href"].start_with?("/preview/"), "Card must respect baseurl"
      refute_empty card.at_css("p").text.strip
    end
    refute_includes @html, "window.location.replace"
    assert @page.at_css("#game-runner-ocs-syllabus")
  end

  def test_kit_omits_cards_and_intro_link_for_undistributed_destinations
    %w[navigation/projects/onboarding/index.md navigation/projects/profile/index.md
       navigation/projects/gamebuilder/index.md navigation/projects/calendar/index.md].each do |path|
      FileUtils.rm(File.join(@source, path))
    end
    render_site
    links = @page.css("[data-ocs-home] a").map { |link| link["href"] }
    refute_includes links, "/preview/onboarding/"
    refute_includes links, "/preview/profile"
    refute_includes links, "/preview/gamebuilder/v2/"
    refute_includes links, "/preview/calendar"
    assert_includes links, "/preview/topics/"
    assert_includes links, "/preview/dm"
  end

  def test_kit_controls_card_order_and_selection_independently_of_menu
    cards = @config.fetch("landing").fetch("cards").select { |card| %w[Events Topics].include?(card["title"]) }.reverse
    render_site(landing: { "cards" => cards })
    links = @page.css("#explore-ocs .ocs__nav-card")
    assert_equal ["Events", "Topics"], links.map { |link| link.at_css("strong").text }
    assert_equal ["/preview/events/", "/preview/topics/"], links.map { |link| link["href"] }
    assert_equal "Onboard", @page.at_css(".trigger > a").text.strip
  end

  def test_navigation_keeps_onboarding_before_course_entry
    links = @page.css(".trigger > a")
    assert_equal "Onboard", links.first.text.strip
    assert_equal "/preview/onboarding/", links.first["href"]
    assert links[1].key?("data-course-entry")
  end

  def test_all_syllabuses_render_current_course_data_and_work_without_the_game
    %w[csse csp csa csh].each do |code|
      data = YAML.load_file(File.join(COURSES, "#{code}.yml"), aliases: true)
      syllabus = @page.at_css("template[data-syllabus='#{code}']")
      refute_nil syllabus
      assert_includes syllabus.text, data.fetch("course").fetch("mission")
      assert_equal data.fetch("course").fetch("learning_journey"),
                   syllabus.css("ul li").map(&:text)
      expected = data.select { |key, _| key.start_with?("Sprint") }.map do |key, sprint|
        sprint["title"] || sprint["shared"] || key
      end
      assert_equal expected, syllabus.css("ol li").map(&:text)
      assert syllabus.at_css("a[href='/preview/navigation/courses/#{code}/']")
      assert @page.at_css("button[type='button'][data-syllabus-open='#{code}']")
    end
    assert_empty @page.css("[data-ocs-home] details")
    close = @page.at_css("dialog[aria-labelledby='syllabus-dialog-title'] form[method='dialog'] button")
    assert_equal "Close", close.text.strip
  end

  def test_old_pathway_bookmark_goes_to_the_homepage_explorer
    notebook = JSON.parse(File.read(File.join(PROJECT, "index.ipynb")))
    content = notebook.fetch("cells").map { |cell| cell.fetch("source").join }.join
    assert_includes content, "permalink: /cs-pathway"
    assert_includes content, "window.location.replace({{ '/' | relative_url | jsonify }} + '#course-explorer')"
  end
end
