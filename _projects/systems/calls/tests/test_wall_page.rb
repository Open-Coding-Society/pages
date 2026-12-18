require "minitest/autorun"
require "jekyll"
require "json"
require "nokogiri"
require "tmpdir"
require "fileutils"

# The supervision wall's page (/calls/wall/) from its source, rendered by Jekyll's Liquid in strict mode for
# each way _config.yml can set it, and the Calls home card that leads to it. Its script loads only
# when the site runs Spring and calls.enabled is true; otherwise the page says calls are off and loads
# nothing, so a Flask-only site sends no Spring request from it.
class WallPageTest < Minitest::Test
  PROJECT = File.expand_path("..", __dir__)
  PAGE = File.join(PROJECT, "pages/wall.md")
  WORDS = SafeYAML.load_file(File.join(PROJECT, "data/in_call.yml"))
  CARD = SafeYAML.load_file(File.join(PROJECT, "data/calls_home/wall.yml"))

  def body(text = File.read(PAGE))
    text.split(/^---\s*$/, 3).last
  end

  def front_matter(text = File.read(PAGE))
    SafeYAML.load(text.split(/^---\s*$/, 3)[1])
  end

  def render(config)
    Dir.mktmpdir("wall-page-") do |source|
      site = Jekyll::Site.new(Jekyll.configuration({
        "source" => source, "destination" => File.join(source, "_site"), "config" => [], "plugins_dir" => [],
        "quiet" => true, "baseurl" => "/preview", "liquid" => { "error_mode" => "strict" }
      }.merge(config)))
      FileUtils.mkdir_p(File.join(source, "_includes/projects/calls"))
      File.write(File.join(source, "_includes/projects/calls/calls-menu.html"), '<nav class="ocs__card" data-sidebar-stub></nav>')
      site.data = { "projects" => { "calls" => { "in_call" => WORDS } } }
      payload = site.site_payload
      payload["page"] = front_matter
      Liquid::Template.parse(body, error_mode: :strict).render!(payload, registers: { site: site, page: front_matter })
    end
  end

  def scripts(html)
    Nokogiri::HTML.fragment(html).css("script")
  end

  def test_the_page_has_its_address_stays_out_of_search_and_shows_the_calls_sidebar
    assert_equal "/calls/wall/", front_matter["permalink"]
    assert_equal true, front_matter["search_exclude"]
    assert_equal "calls_sidebar", front_matter["sidebar"]
    assert_equal "calls", front_matter["sidebar_project"]
    assert_equal "calls-wall", front_matter["active_tab"]
    assert_equal "opencs", front_matter["layout"], "opencsplus asks Spring who is signed in on every page"
    assert Nokogiri::HTML.fragment(render({})).at_css(".ocs__split.ocs__split--aside > nav.ocs__card[data-sidebar-stub]")
  end

  def test_calls_on_with_spring_loads_the_page_once_with_its_words
    [{ "calls" => { "enabled" => true } }, { "calls" => { "enabled" => true }, "spring" => true }].each do |config|
      script = scripts(render(config))
      assert_equal 1, script.size, config.inspect
      assert_equal "module", script.first["type"]
      assert_includes script.first.text, "'/preview/assets/js/projects/calls/wall-page.js'"
      assert_includes script.first.text, "WallPage.start("
      assert_equal WORDS["wall"], JSON.parse(script.first.text[/words: (\{.*\}),\n/, 1])
    end
  end

  def test_calls_off_or_flask_only_says_so_and_loads_nothing
    [{}, { "calls" => { "enabled" => false } }, { "calls" => { "enabled" => "true" } },
     { "calls" => { "enabled" => true }, "spring" => false }, { "spring" => false }].each do |config|
      html = render(config)
      assert_empty scripts(html), config.inspect
      refute_includes html, "javaURI", config.inspect
      assert_includes Nokogiri::HTML.fragment(html).text, WORDS["wall"]["calls_off"], config.inspect
    end
  end

  def test_every_state_has_an_h2_title_and_no_h1
    [{ "calls" => { "enabled" => true } }, {}, { "spring" => false }].each do |config|
      fragment = Nokogiri::HTML.fragment(render(config))
      assert_equal WORDS["wall"]["title"], fragment.at_css("h2.ocs__section-title")&.text, config.inspect
      assert_nil fragment.at_css("h1"), "#{config.inspect}: a site-wide Calendar rule hides h1s"
    end
  end

  def test_calls_home_and_the_staff_sidebar_lead_to_the_wall
    assert_equal "/calls/wall/", CARD["url"]
    assert_nil CARD["setting"], "the wall needs no setting of its own"
    assert_equal "moderators", CARD["audience"], "staff only"
    assert_equal "any", CARD["media"], "under mesh the wall lists the calls with Join"
    assert_equal true, CARD["tool"]
    load File.join(PROJECT, "plugins/calls_sidebar.rb") unless defined?(CallsSidebar)
    items = CallsSidebar.items("calls" => { "calls_home" => { "wall" => CARD } })
    assert_equal [{ "id" => "calls-wall", "title" => "Supervision wall", "url" => "/calls/wall/", "icon" => CallsSidebar::ICON }], items
  end
end
