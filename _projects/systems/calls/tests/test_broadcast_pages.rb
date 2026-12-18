require "minitest/autorun"
require "jekyll"
require "json"
require "nokogiri"
require "tmpdir"
require "fileutils"

# The broadcast console's page (/calls/broadcasts/) from its source, rendered by Jekyll's Liquid in
# strict mode for each way _config.yml can set it, and the Calls home card that leads to it. The
# console's script loads only when the site runs Spring and calls.enabled is true; otherwise the page
# says calls are off and loads nothing, so a Flask-only site sends no Spring request from it.
class BroadcastPagesTest < Minitest::Test
  PROJECT = File.expand_path("..", __dir__)
  PAGE = File.join(PROJECT, "pages/broadcasts.md")
  WORDS = SafeYAML.load_file(File.join(PROJECT, "data/broadcasts.yml"))
  REASONS = Dir[File.join(PROJECT, "data/reasons/*.yml")].to_h { |file| [File.basename(file, ".yml"), SafeYAML.load_file(file)] }
  CARD = SafeYAML.load_file(File.join(PROJECT, "data/calls_home/broadcasts.yml"))
  SCRIPTS = %w[
    /preview/assets/js/api/config.js
    /preview/assets/js/projects/calls/broadcast-console.js
    /preview/assets/js/motion/index.js
  ].freeze

  def body(text = File.read(PAGE))
    text.split(/^---\s*$/, 3).last
  end

  def front_matter(text = File.read(PAGE))
    SafeYAML.load(text.split(/^---\s*$/, 3)[1])
  end

  def render(config)
    Dir.mktmpdir("broadcast-page-") do |source|
      site = Jekyll::Site.new(Jekyll.configuration({
        "source" => source, "destination" => File.join(source, "_site"), "config" => [], "plugins_dir" => [],
        "quiet" => true, "baseurl" => "/preview", "liquid" => { "error_mode" => "strict" }
      }.merge(config)))
      FileUtils.mkdir_p(File.join(source, "_includes/projects/calls"))
      FileUtils.mkdir_p(File.join(source, "_includes/projects/calls"))
      FileUtils.cp(File.join(PROJECT, "_includes/registry.html"), File.join(source, "_includes/projects/calls/registry.html"))
      # The Calls menu include, which this test doesn't render.
      File.write(File.join(source, "_includes/projects/calls/calls-menu.html"), '<nav class="ocs__card" data-sidebar-stub></nav>')
      site.data = { "projects" => { "calls" => { "broadcasts" => WORDS, "reasons" => REASONS } } }
      payload = site.site_payload
      payload["page"] = front_matter
      Liquid::Template.parse(body, error_mode: :strict).render!(payload, registers: { site: site, page: front_matter })
    end
  end

  def scripts(html)
    Nokogiri::HTML.fragment(html).css("script")
  end

  def test_the_page_has_its_address_stays_out_of_search_and_shows_the_calls_sidebar
    assert_equal "/calls/broadcasts/", front_matter["permalink"]
    assert_equal true, front_matter["search_exclude"]
    assert_equal "calls_sidebar", front_matter["sidebar"]
    assert_equal "calls", front_matter["sidebar_project"]
    assert_equal "calls-broadcasts", front_matter["active_tab"], "the sidebar marks Broadcasts as this page"
    # opencsplus asks Spring who is signed in on every page; a Flask-only site must send nothing.
    assert_equal "opencs", front_matter["layout"]
    fragment = Nokogiri::HTML.fragment(render({}))
    assert fragment.at_css(".ocs__split.ocs__split--aside > nav.ocs__card[data-sidebar-stub]"), "the sidebar sits beside the console"
  end

  def test_calls_on_with_spring_loads_the_console_once_with_its_words_and_the_reasons
    [{ "calls" => { "enabled" => true } }, { "calls" => { "enabled" => true }, "spring" => true }].each do |config|
      html = render(config)
      script = scripts(html)
      assert_equal 1, script.size, config.inspect
      assert_equal "module", script.first["type"]
      SCRIPTS.each { |path| assert_includes script.first.text, "'#{path}'", "#{config.inspect}: #{path}" }
      assert_includes script.first.text, "BroadcastConsole.start("
      assert_equal WORDS["text"]["loading"], Nokogiri::HTML.fragment(html).at_css("#broadcastConsole .ocs__callout").text
    end
    script = scripts(render("calls" => { "enabled" => true })).first.text
    assert_equal WORDS, JSON.parse(script[/words: (\{.*\}),\n/, 1])
    reasons = JSON.parse(script[/reasons: (\[.*\]) \},\n/, 1]).map { |item| item["id"] }
    assert_equal REASONS.keys.sort, reasons.sort
    %w[INGEST_OFF TOO_MANY_BROADCASTS BROADCAST_NOT_FOUND NOT_YOURS BROADCASTS_OFF RELEASES_REQUIRED NO_SCREENS SCREEN_NOT_FOUND BAD_BROADCAST]
      .each { |code| assert_includes reasons, code }
  end

  def test_calls_off_or_flask_only_says_so_and_loads_nothing
    [{}, { "calls" => { "enabled" => false } }, { "calls" => { "enabled" => "true" } },
     { "calls" => { "enabled" => true }, "spring" => false }, { "spring" => false }].each do |config|
      html = render(config)
      assert_empty scripts(html), config.inspect
      refute_includes html, "javaURI", config.inspect
      callouts = Nokogiri::HTML.fragment(html).css("#broadcastConsole .ocs__callout").map(&:text)
      assert_equal [WORDS["text"]["turned_off"]], callouts, config.inspect
      assert_nil Nokogiri::HTML.fragment(html).at_css("section.ocs__toasts"), config.inspect
    end
  end

  def test_every_state_has_an_h2_title_and_no_h1
    [{ "calls" => { "enabled" => true } }, {}, { "spring" => false }].each do |config|
      fragment = Nokogiri::HTML.fragment(render(config))
      page = fragment.at_css("#broadcastConsole")
      assert_equal "page", page["data-broadcast"]
      assert_equal WORDS["text"]["page_title"], page.at_css("h2.ocs__section-title.ocs__section-title--page")&.text, config.inspect
      assert_nil fragment.at_css("h1"), "#{config.inspect}: a site-wide Calendar rule hides h1s"
    end
  end

  def test_calls_on_has_the_toasts_region_the_console_uses
    region = Nokogiri::HTML.fragment(render("calls" => { "enabled" => true })).at_css("section.ocs__toasts")
    refute_nil region
    assert_equal "manual", region["popover"]
    assert_equal WORDS["text"]["toasts"], region["aria-label"]
    assert_equal WORDS["text"]["dismiss"], region["data-dismiss-label"]
    assert_equal %w[status alert], region.css("ol").map { |list| list["role"] }
  end

  def test_calls_home_and_the_staff_sidebar_lead_to_the_console
    assert_equal "/calls/broadcasts/", CARD["url"]
    assert_equal "moderators", CARD["audience"]
    assert_equal "broadcasts.enabled", CARD["setting"]
    assert_equal "any", CARD["media"], "a card works under mesh, so the console is there too"
    assert_equal true, CARD["tool"]
    load File.join(PROJECT, "plugins/calls_sidebar.rb") unless defined?(CallsSidebar)
    items = CallsSidebar.items("calls" => { "calls_home" => { "broadcasts" => CARD } })
    assert_equal [{ "id" => "calls-broadcasts", "title" => "Broadcasts", "url" => "/calls/broadcasts/", "icon" => CallsSidebar::ICON }], items
  end
end
