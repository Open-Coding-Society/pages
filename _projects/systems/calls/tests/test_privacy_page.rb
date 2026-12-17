require "minitest/autorun"
require "jekyll"
require "json"
require "nokogiri"
require "tmpdir"
require "fileutils"

# The calls data sheet (/calls/privacy/) from its source, rendered by Jekyll's Liquid in strict mode for
# each way _config.yml can set it, and the Calls home card that leads to it. Its script loads only when
# the site runs Spring and calls.enabled is true; otherwise the page says the sheet comes from the calls
# server and loads nothing, so a Flask-only site sends no Spring request from it.
class PrivacyPageTest < Minitest::Test
  PROJECT = File.expand_path("..", __dir__)
  PAGE = File.join(PROJECT, "pages/privacy.md")
  WORDS = SafeYAML.load_file(File.join(PROJECT, "data/privacy.yml"))
  CARD = SafeYAML.load_file(File.join(PROJECT, "data/calls_home/privacy.yml"))
  ON = [{ "calls" => { "enabled" => true } }, { "calls" => { "enabled" => true }, "spring" => true }].freeze
  OFF = [{}, { "calls" => { "enabled" => false } }, { "calls" => { "enabled" => "true" } },
         { "calls" => { "enabled" => true }, "spring" => false }, { "spring" => false }].freeze

  def body(text = File.read(PAGE))
    text.split(/^---\s*$/, 3).last
  end

  def front_matter(text = File.read(PAGE))
    SafeYAML.load(text.split(/^---\s*$/, 3)[1])
  end

  def render(config)
    Dir.mktmpdir("privacy-page-") do |source|
      site = Jekyll::Site.new(Jekyll.configuration({
        "source" => source, "destination" => File.join(source, "_site"), "config" => [], "plugins_dir" => [],
        "quiet" => true, "baseurl" => "/preview", "liquid" => { "error_mode" => "strict" }
      }.merge(config)))
      FileUtils.mkdir_p(File.join(source, "_includes/aesthetihawk"))
      File.write(File.join(source, "_includes/aesthetihawk/sidebar.html"), "<ul data-sidebar-stub></ul>")
      site.data = { "projects" => { "calls" => { "privacy" => WORDS } } }
      payload = site.site_payload
      payload["page"] = front_matter
      Liquid::Template.parse(body, error_mode: :strict).render!(payload, registers: { site: site, page: front_matter })
    end
  end

  def scripts(html)
    Nokogiri::HTML.fragment(html).css("script")
  end

  def test_the_page_has_its_address_stays_out_of_search_and_shows_the_calls_sidebar
    assert_equal "/calls/privacy/", front_matter["permalink"]
    assert_equal true, front_matter["search_exclude"]
    assert_equal "calls_sidebar", front_matter["sidebar"]
    assert_equal "calls", front_matter["sidebar_project"]
    assert_equal "calls-privacy", front_matter["active_tab"]
    assert_equal "opencs", front_matter["layout"], "opencsplus asks Spring who is signed in on every page"
    assert Nokogiri::HTML.fragment(render(ON.first)).at_css(".ocs__split.ocs__split--aside > nav.ocs__card [data-sidebar-stub]")
  end

  def test_the_whole_page_prints_as_ink_on_paper_in_any_theme
    (ON + OFF).each do |config|
      fragment = Nokogiri::HTML.fragment(render(config))
      assert fragment.at_css(".ocs__print > section.ocs__card h2.ocs__section-title--page"), config.inspect
    end
  end

  def test_calls_on_with_spring_loads_the_sheet_once_with_its_words
    ON.each do |config|
      script = scripts(render(config))
      assert_equal 1, script.size, config.inspect
      assert_equal "module", script.first["type"]
      assert_includes script.first.text, "'/preview/assets/js/projects/calls/privacy-page.js'"
      assert_includes script.first.text, "'/preview/assets/js/api/config.js'"
      assert_includes script.first.text, "PrivacyPage.start("
      assert_equal WORDS, JSON.parse(script.first.text[/words: (\{.*\}),\n/, 1])
      root = Nokogiri::HTML.fragment(render(config)).at_css("[data-privacy-sheet]")
      assert_equal WORDS["loading"], root.text.strip, "it says it is loading until Spring answers"
    end
  end

  def test_calls_off_or_flask_only_says_where_the_sheet_comes_from_and_loads_nothing
    OFF.each do |config|
      html = render(config)
      assert_empty scripts(html), config.inspect
      refute_includes html, "javaURI", config.inspect
      assert_nil Nokogiri::HTML.fragment(html).at_css("[data-privacy-sheet]"), config.inspect
      assert_includes Nokogiri::HTML.fragment(html).text, WORDS["unavailable"], config.inspect
    end
  end

  def test_every_state_has_an_h2_title_no_h1_and_no_style_attribute
    (ON + OFF).each do |config|
      fragment = Nokogiri::HTML.fragment(render(config))
      assert_equal WORDS["title"], fragment.at_css("h2.ocs__section-title.ocs__section-title--page")&.text, config.inspect
      assert_nil fragment.at_css("h1"), "#{config.inspect}: a site-wide Calendar rule hides h1s"
      assert_empty fragment.css("[style]"), config.inspect
    end
  end

  # The claim page and the guest pages put this sheet's link in their footers with these words.
  def test_the_words_other_pages_link_here_with
    assert_kind_of String, WORDS["link"]
    refute_empty WORDS["link"].strip
  end

  def test_calls_home_and_the_staff_sidebar_lead_to_the_page
    assert_equal "privacy", CARD["id"]
    assert_equal "/calls/privacy/", CARD["url"]
    assert_equal "everyone", CARD["audience"]
    assert_equal "any", CARD["media"]
    assert_equal true, CARD["tool"]
    assert_nil CARD["setting"], "the sheet is there whenever calls are"
    load File.join(PROJECT, "plugins/calls_sidebar.rb") unless defined?(CallsSidebar)
    items = CallsSidebar.items("calls" => { "calls_home" => { "privacy" => CARD } })
    assert_equal [{ "id" => "calls-privacy", "title" => "Privacy", "url" => "/calls/privacy/", "icon" => CallsSidebar::ICON }], items
  end
end
