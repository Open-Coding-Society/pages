require "minitest/autorun"
require "jekyll"
require "json"
require "nokogiri"
require "tmpdir"
require "fileutils"

# The room TV's four pages from their sources (/calls/display/, /calls/display/claim/, /calls/screens/,
# /calls/lap/), rendered by Jekyll's Liquid in strict mode for each way _config.yml can set them. Each
# keeps its address, has an h2 title and no h1 (a site-wide Calendar rule hides h1s), and loads its
# script only when the site runs Spring and calls.enabled is true; otherwise it says calls are off and
# loads nothing, so a Flask-only site makes no Spring request.
class DisplayPagesTest < Minitest::Test
  PROJECT = File.expand_path("..", __dir__)
  WORDS = SafeYAML.load_file(File.join(PROJECT, "data/display.yml"))
  REGISTRY_KINDS = %w[display_modules].freeze
  PAGES = {
    "display" => { permalink: "/calls/display/", layout: "projects/calls/screen", start: "DisplayPage.start(", module: "display-page.js", title: "display-title" },
    "claim" => { permalink: "/calls/display/claim/", layout: "projects/calls/screen", start: "CallClaim.start(", module: "call-claim.js", title: "claim-title" },
    "screens" => { permalink: "/calls/screens/", layout: "opencs", start: "CallScreens.start(", module: "call-screens.js", title: "screens-title" },
    "lap" => { permalink: "/calls/lap/", layout: "projects/calls/screen", start: "LapScreen.start(", module: "lap-screen.js", title: "lap-title" },
  }.freeze
  ON = [{ "calls" => { "enabled" => true } }, { "calls" => { "enabled" => true }, "spring" => true }].freeze
  OFF = [{}, { "calls" => { "enabled" => false } }, { "calls" => { "enabled" => "true" } }, { "calls" => { "enabled" => true }, "spring" => false }, { "spring" => false }].freeze

  def source(name)
    File.read(File.join(PROJECT, "pages/#{name}.md"))
  end

  def front_matter(text)
    SafeYAML.load(text.split(/^---\s*$/, 3)[1])
  end

  def render(name, config)
    text = source(name)
    Dir.mktmpdir("display-pages-") do |dir|
      site = Jekyll::Site.new(Jekyll.configuration({
        "source" => dir, "destination" => File.join(dir, "_site"), "config" => [], "plugins_dir" => [],
        "quiet" => true, "baseurl" => "/preview", "title" => "Open Coding Society", "liquid" => { "error_mode" => "strict" }
      }.merge(config)))
      FileUtils.mkdir_p(File.join(dir, "_includes/projects/calls"))
      FileUtils.cp(File.join(PROJECT, "_includes/registry.html"), File.join(dir, "_includes/projects/calls/registry.html"))
      # The Calls menu include, which this test doesn't render.
      FileUtils.mkdir_p(File.join(dir, "_includes/projects/calls"))
      File.write(File.join(dir, "_includes/projects/calls/calls-menu.html"), '<nav class="ocs__card" data-sidebar-stub></nav>')
      FileUtils.cp(File.join(PROJECT, "_includes/tv-help.html"), File.join(dir, "_includes/projects/calls/tv-help.html"))
      modules = Dir[File.join(PROJECT, "data/display_modules/*.yml")].to_h { |file| [File.basename(file, ".yml"), SafeYAML.load_file(file)] }
      site.data = { "projects" => { "calls" => { "display" => WORDS, "display_modules" => modules } } }
      payload = site.site_payload
      payload["page"] = front_matter(text)
      Liquid::Template.parse(text.split(/^---\s*$/, 3).last, error_mode: :strict).render!(payload, registers: { site: site, page: front_matter(text) })
    end
  end

  def test_each_page_keeps_its_address_and_layout_and_stays_out_of_search
    PAGES.each do |name, page|
      matter = front_matter(source(name))
      assert_equal page[:permalink], matter["permalink"], name
      assert_equal page[:layout], matter["layout"], name
      assert_equal true, matter["search_exclude"], name
    end
    assert_equal "calls", front_matter(source("screens"))["sidebar_project"]
    assert_equal "calls_sidebar", front_matter(source("screens"))["sidebar"]
  end

  # opencsplus asks Spring who is signed in on every page; a Flask-only site must send nothing, so the
  # Screens page puts the Calls sidebar beside its card itself.
  def test_screens_never_uses_the_layout_that_asks_spring_and_shows_the_calls_sidebar
    matter = front_matter(source("screens"))
    refute_equal "opencsplus", matter["layout"]
    assert_nil matter["opencsplus"]
    (ON + OFF).each do |config|
      fragment = Nokogiri::HTML.fragment(render("screens", config))
      assert fragment.at_css(".ocs__split.ocs__split--aside > nav.ocs__card[data-sidebar-stub]"), "#{config.inspect}: the sidebar sits beside the card"
      assert fragment.at_css(".ocs__split.ocs__split--aside > section.ocs__card h2#screens-title"), config.inspect
    end
  end

  def test_calls_on_with_spring_loads_one_module_script_with_its_words
    PAGES.each do |name, page|
      ON.each do |config|
        scripts = Nokogiri::HTML.fragment(render(name, config)).css("script")
        assert_equal 1, scripts.size, "#{name} #{config.inspect}"
        assert_equal "module", scripts.first["type"]
        assert_includes scripts.first.text, "'/preview/assets/js/projects/calls/#{page[:module]}'", name
        assert_includes scripts.first.text, "'/preview/assets/js/api/config.js'", name
        assert_includes scripts.first.text, page[:start], name
        json = scripts.first.text[/(?:strings|words): (\{.*\}),\n/, 1]
        assert_equal WORDS, JSON.parse(json), "#{name}: the words reach the page unchanged"
      end
    end
  end

  def test_calls_off_or_flask_only_says_so_and_loads_nothing
    PAGES.each_key do |name|
      OFF.each do |config|
        html = render(name, config)
        assert_empty Nokogiri::HTML.fragment(html).css("script"), "#{name} #{config.inspect}"
        assert_includes html, WORDS["tv"]["calls_off"], "#{name} #{config.inspect}"
        refute_includes html, "/api/calls", name
      end
    end
  end

  def test_every_state_has_an_h2_title_and_no_h1
    PAGES.each do |name, page|
      (ON + OFF).each do |config|
        fragment = Nokogiri::HTML.fragment(render(name, config))
        assert_nil fragment.at_css("h1"), "#{name} #{config.inspect}: a site-wide Calendar rule hides h1s"
        refute_nil fragment.at_css("h2##{page[:title]}"), "#{name} #{config.inspect}"
      end
    end
  end

  def test_the_tv_lists_its_layers_and_reads_upcoming_events_only_when_events_is_built
    script = Nokogiri::HTML.fragment(render("display", ON.first)).at_css("script").text
    layers = JSON.parse(script[/display_modules: (\[.*\]),\n/, 1])
    registered = Dir[File.join(PROJECT, "data/display_modules/*.yml")].map { |file| File.basename(file, ".yml") }.sort
    assert_equal registered, layers.map { |entry| entry["id"] }.sort, "every registered TV module"
    assert_empty %w[pairing shown signage] - registered, "the room TV's own layers"
    assert_includes script, "upcomingUrl: null"
  end

  def test_the_tv_page_is_a_cover_screen_titled_with_the_site_name
    main = Nokogiri::HTML.fragment(render("display", ON.first)).at_css("main")
    assert_equal "ocs__screen ocs__screen--cover", main["class"]
    assert_equal "Open Coding Society", main.at_css("h2").text
  end

  def test_claim_and_screens_end_with_need_help_steps_only_when_calls_are_on
    %w[claim screens].each do |name|
      help = Nokogiri::HTML.fragment(render(name, ON.first)).at_css("details[data-tv-help]")
      refute_nil help, name
      assert_equal WORDS["help"]["title"], help.at_css("summary").text
      assert_equal WORDS["help"]["steps"].size, help.css("ol > li").size
      assert_equal "/preview/calls/display/", help.at_css("li code").text, "the TV's address, in place of {tv_page}"
      refute_includes help.text, "{tv_page}"
      OFF.each { |config| assert_nil Nokogiri::HTML.fragment(render(name, config)).at_css("details[data-tv-help]"), "#{name} #{config.inspect}" }
    end
  end
end
