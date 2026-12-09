require "minitest/autorun"
require "fileutils"
require "jekyll"
require "json"
require "nokogiri"
require "tmpdir"

# The /calls/ page and the room display (/calls/display/) from their sources, rendered by
# Jekyll's Liquid in strict mode for each way _config.yml can set it. The scripts load only when
# the site runs Spring and calls.enabled is true; otherwise each page says calls are off and loads
# nothing. The strings handed to CallPage and CallDisplay are data/calls.yml unchanged.
class CallsPageTest < Minitest::Test
  ROOT = File.expand_path("../../../..", __dir__)
  PROJECT = File.expand_path("..", __dir__)
  PAGE = File.join(PROJECT, "pages/calls.md")
  DISPLAY = File.join(PROJECT, "pages/display.md")
  DM = "_projects/systems/messages/navigation/dm.md".freeze
  STRINGS = SafeYAML.load_file(File.join(PROJECT, "data/calls.yml"))
  # The room display includes the Courses system's Coming up bar.
  COURSES_INCLUDES = File.join(ROOT, "_projects/systems/courses/_includes")
  TICKER_INCLUDES = %w[ocs_calendar_ticker.html ocs_calendar_card_data.html].freeze
  SCHOOL_CALENDAR = SafeYAML.load_file(File.join(ROOT, "_data/school_calendar.yml"))
  SCRIPTS = %w[
    /preview/assets/js/api/config.js
    /preview/assets/js/chat/rich-text.js
    /preview/assets/js/projects/messages/conversation-embed.js
    /preview/assets/js/projects/calls/call-page.js
  ].freeze

  def body(text = File.read(PAGE))
    text.split(/^---\s*$/, 3).last
  end

  def front_matter(text = File.read(PAGE))
    SafeYAML.load(text.split(/^---\s*$/, 3)[1])
  end

  def render(config, text = File.read(PAGE))
    Dir.mktmpdir("calls-page-") do |source|
      FileUtils.mkdir_p(File.join(source, "_includes"))
      TICKER_INCLUDES.each { |name| FileUtils.cp(File.join(COURSES_INCLUDES, name), File.join(source, "_includes", name)) }
      site = Jekyll::Site.new(Jekyll.configuration({
        "source" => source, "destination" => File.join(source, "_site"), "config" => [], "plugins_dir" => [],
        "quiet" => true, "baseurl" => "/preview", "liquid" => { "error_mode" => "strict" }
      }.merge(config)))
      site.data = { "projects" => { "calls" => { "calls" => STRINGS } }, "school_calendar" => SCHOOL_CALENDAR }
      payload = site.site_payload
      payload["page"] = front_matter(text)
      Liquid::Template.parse(body(text), error_mode: :strict).render!(payload, registers: { site: site, page: front_matter(text) })
    end
  end

  def scripts(html)
    Nokogiri::HTML.fragment(html).css("script")
  end

  def test_the_page_keeps_its_address_and_stays_out_of_search
    assert_equal "/calls/", front_matter["permalink"]
    assert_equal true, front_matter["search_exclude"]
    assert_equal true, front_matter["full_width"]
  end

  def test_calls_on_with_spring_loads_the_page_scripts_once
    [{ "calls" => { "enabled" => true } }, { "calls" => { "enabled" => true }, "spring" => true }].each do |config|
      html = render(config)
      script = scripts(html)
      assert_equal 1, script.size, config.inspect
      assert_equal "module", script.first["type"]
      SCRIPTS.each { |path| assert_includes script.first.text, "'#{path}'", "#{config.inspect}: #{path}" }
      assert_includes script.first.text, "CallPage.start("
      fragment = Nokogiri::HTML.fragment(html)
      assert_equal STRINGS["text"]["loading"], fragment.at_css("#callPage .ocs__callout").text
    end
  end

  def test_the_strings_reach_the_page_unchanged
    script = scripts(render("calls" => { "enabled" => true })).first.text
    json = script[/strings: (\{.*\}),\n/, 1]
    refute_nil json, "the strings line is in the script"
    assert_equal STRINGS, JSON.parse(json)
  end

  def test_calls_off_or_flask_only_says_so_and_loads_nothing
    [
      {},
      { "calls" => { "enabled" => false } },
      { "calls" => {} },
      { "calls" => { "enabled" => "true" } },
      { "calls" => { "enabled" => true }, "spring" => false },
      { "spring" => false },
    ].each do |config|
      html = render(config)
      assert_empty scripts(html), config.inspect
      callouts = Nokogiri::HTML.fragment(html).css("#callPage .ocs__callout").map(&:text)
      assert_equal [STRINGS["text"]["turned_off"]], callouts, config.inspect
    end
  end

  # With calls off (or on a Flask-only site) /dm carries nothing of the calls hook: no Call
  # link, no call notice, no CallEntry import and no `calls:` handed to startMessagesPage.
  # (This compared /dm byte for byte with the commit before the hook, which broke on every
  # later change to the Messages page; what it guarded is this.)
  def test_dm_with_calls_off_has_no_trace_of_calls
    dm = File.read(File.join(ROOT, DM))
    [{}, { "calls" => { "enabled" => false } }, { "calls" => { "enabled" => true }, "spring" => false }].each do |config|
      html = render(config, dm)
      fragment = Nokogiri::HTML.fragment(html)
      assert_nil fragment.at_css("#messagesCall"), config.inspect
      assert_nil fragment.at_css("#messagesCallNotice"), config.inspect
      script = fragment.css("script[type=module]").last.text
      refute_includes script, "CallEntry", config.inspect
      assert_includes script, "startMessagesPage({ config: { javaURI, javaWebSocketURI, pythonURI, fetchOptions }, richText, push });", config.inspect
      refute_includes html, "/calls/", config.inspect
    end
  end

  def test_dm_with_calls_on_hands_call_entry_the_calls_strings
    html = render({ "calls" => { "enabled" => true } }, File.read(File.join(ROOT, DM)))
    fragment = Nokogiri::HTML.fragment(html)
    assert fragment.at_css("a#messagesCall.dm__action.hidden")
    assert fragment.at_css("p#messagesCallNotice.dm__notice")
    script = fragment.css("script[type=module]").last.text
    assert_includes script, "import { CallEntry } from '/preview/assets/js/projects/calls/call-entry.js';"
    call = script.match(/calls: new CallEntry\(\{ javaURI, fetchOptions, baseurl: "\/preview", text: (\{.*\}), roles: (\{.*\}) \}\) \}\);/)
    refute_nil call, "startMessagesPage gets a CallEntry"
    assert_equal STRINGS["text"], JSON.parse(call[1])
    # The role labels go with it, for the names on a call's end in the chat (CallNotes).
    assert_equal STRINGS["roles"], JSON.parse(call[2])
  end

  def test_the_room_display_keeps_its_address_and_stays_out_of_search
    page = front_matter(File.read(DISPLAY))
    assert_equal "/calls/display/", page["permalink"]
    assert_equal true, page["search_exclude"]
    assert_equal true, page["full_width"]
  end

  def test_the_room_display_with_calls_on_starts_call_display_beside_the_coming_up_bar
    html = render({ "calls" => { "enabled" => true } }, File.read(DISPLAY))
    fragment = Nokogiri::HTML.fragment(html)
    screen = fragment.at_css("section#callDisplay.ocs__screen")
    assert screen, "the display is the ocs__screen grammar"
    assert_equal STRINGS["text"]["loading"], screen.at_css(".ocs__callout").text
    holder = fragment.at_css("#callDisplayTicker")
    assert holder.key?("hidden"), "hidden until CallDisplay puts it on the display"
    bar = holder.at_css("[data-ocs-calendar-ticker]")
    assert_equal "course", bar["data-course-param"], "the bar shows the course in ?course="
    script = fragment.css("script[type=module]").map(&:text).find { |text| text.include?("CallDisplay.start(") }
    refute_nil script, "the page starts CallDisplay"
    assert_includes script, "import { baseurl, javaURI, fetchOptions, springEnabled } from '/preview/assets/js/api/config.js';"
    assert_includes script, "import { CallDisplay } from '/preview/assets/js/projects/calls/call-display.js';"
    json = script[/strings: (\{.*\}),\n/, 1]
    refute_nil json, "the strings line is in the script"
    assert_equal STRINGS, JSON.parse(json)
  end

  def test_the_room_display_with_calls_off_or_flask_only_says_so_and_loads_nothing
    [{}, { "calls" => { "enabled" => false } }, { "calls" => { "enabled" => true }, "spring" => false }].each do |config|
      html = render(config, File.read(DISPLAY))
      fragment = Nokogiri::HTML.fragment(html)
      assert_empty fragment.css("script"), config.inspect
      assert_nil fragment.at_css("[data-ocs-calendar-ticker]"), config.inspect
      assert_equal [STRINGS["text"]["turned_off"]], fragment.css("#callDisplay .ocs__callout").map(&:text), config.inspect
    end
  end
end
