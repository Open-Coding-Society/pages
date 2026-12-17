require "minitest/autorun"
require "jekyll"
require "json"
require "nokogiri"
require "tmpdir"
require "fileutils"

# The calls system's shared pieces: the registry include (published to
# _includes/projects/calls/registry.html), the screen layout (_layouts/projects/calls/screen.html) and
# the staff sidebar plugin (_plugins/projects/calls/calls_sidebar.rb), each rendered or run the way
# Jekyll will.
class CallsDistributionTest < Minitest::Test
  PROJECT = File.expand_path("..", __dir__)
  DATA = File.join(PROJECT, "data")

  def distribution
    JSON.parse(File.read(File.join(PROJECT, "distribution.json")))["files"]
  end

  def test_the_include_layout_and_plugin_publish_to_the_generic_project_roots
    assert_includes distribution, { "source" => "_includes", "destination" => "_includes/projects/calls" }
    assert_includes distribution, { "source" => "layouts", "destination" => "_layouts/projects/calls" }
    assert_includes distribution, { "source" => "plugins", "destination" => "_plugins/projects/calls" }
    distribution.each { |entry| assert File.directory?(File.join(PROJECT, entry["source"])), entry["source"] }
  end

  def site_with(data)
    Dir.mktmpdir("calls-registry-") do |source|
      FileUtils.mkdir_p(File.join(source, "_includes/projects/calls"))
      FileUtils.cp(File.join(PROJECT, "_includes/registry.html"), File.join(source, "_includes/projects/calls/registry.html"))
      site = Jekyll::Site.new(Jekyll.configuration({
        "source" => source, "destination" => File.join(source, "_site"), "config" => [], "plugins_dir" => [],
        "quiet" => true, "liquid" => { "error_mode" => "strict" }
      }))
      site.data = { "projects" => data }
      yield site
    end
  end

  def render(site, text)
    Liquid::Template.parse(text, error_mode: :strict).render!(site.site_payload, registers: { site: site, page: {} })
  end

  def registry(data, kind)
    site_with(data) { |site| JSON.parse(render(site, %({% include projects/calls/registry.html kind="#{kind}" %}))) }
  end

  def reasons
    Dir[File.join(DATA, "reasons/*.yml")].to_h { |file| [File.basename(file, ".yml"), SafeYAML.load_file(file)] }
  end

  def test_the_registry_include_lists_every_systems_entries_of_one_kind
    panel = { "id" => "notes", "slot" => "aside", "module" => "assets/js/projects/notes/panel.js", "class" => "NotesPanel" }
    data = {
      "calls" => { "reasons" => reasons, "calls" => {} },
      "notes" => { "call_panels" => { "notes" => panel } },
      "grades" => { "grades_sidebar" => [{ "id" => "x" }] },
    }
    assert_equal [{ "system" => "notes", "id" => "notes", "entry" => panel }], registry(data, "call_panels")
    listed = registry(data, "reasons")
    assert_equal reasons.keys.sort, listed.map { |item| item["id"] }.sort
    assert(listed.all? { |item| item["system"] == "calls" })
    assert_equal [], registry(data, "display_modules")
    assert_equal [], registry({}, "call_panels")
  end

  def test_the_registry_include_cannot_close_the_script_it_sits_in
    sneaky = { "id" => "x", "text" => { "title" => "</script><script>alert(1)</script>" } }
    html = site_with("calls" => { "calls_home" => { "x" => sneaky } }) do |site|
      render(site, %({% include projects/calls/registry.html kind="calls_home" %}))
    end
    refute_includes html, "</script>"
    assert_equal sneaky, JSON.parse(html).first["entry"]
  end

  def test_the_sounds_card_include_mounts_the_card_with_its_four_words
    words = SafeYAML.load_file(File.join(DATA, "calls.yml"))["text"]
    html = site_with("calls" => { "calls" => { "text" => words } }) do |site|
      FileUtils.cp(File.join(PROJECT, "_includes/sound-and-vibration.html"), File.join(site.source, "_includes/projects/calls/"))
      site.config["baseurl"] = "/preview"
      render(site, %({% include projects/calls/sound-and-vibration.html %}))
    end
    fragment = Nokogiri::HTML.fragment(html)
    holder = fragment.at_css("#callsSoundsCard")
    assert_equal "sounds", holder["data-call"]
    script = fragment.at_css("script[type=module]").text
    assert_includes script, "import * as motion from '/preview/assets/js/motion/index.js';"
    assert_includes script, "import { SoundAndVibration } from '/preview/assets/js/projects/calls/sound-and-vibration.js';"
    handed = JSON.parse(script[/text: (\{.*\}) \}/, 1])
    assert_equal words.slice("sounds_title", "sound_cues", "haptics", "test_sound"), handed
    assert_empty html.scan(/\{\{|\{%/), "no Liquid left"
  end

  def test_every_reason_file_has_its_code_a_tone_and_at_most_one_action
    assert_operator reasons.size, :>=, 18
    reasons.each do |code, reason|
      assert_equal code, reason["code"], code
      assert_includes %w[warn bad], reason["tone"], code
      assert(reason["text"].nil? || (reason["text"].is_a?(String) && !reason["text"].include?("\n")), code)
      next unless reason["action"]

      assert_equal %w[id label], reason["action"].keys.sort, code
    end
    %w[ROOM_FULL PASS_REJECTED MEDIA_UNAVAILABLE NETWORK].each { |code| assert_equal true, reasons[code]["retry_in_lobby"], code }
    assert_equal "This call is full. Try again when someone leaves.", reasons["ROOM_FULL"]["text"]
    assert_equal "Back to the chat", reasons["REMOVED"]["action"]["label"]
    assert_equal "Join without camera", reasons["MEDIA_BLOCKED"]["action"]["label"]
  end

  def test_the_screen_layout_carries_no_site_chrome
    layout = File.read(File.join(PROJECT, "layouts/screen.html"))
    html = Nokogiri::HTML(layout)
    assert html.at_css("html[data-screen]"), "data-screen on <html>"
    assert_match(/lang="/, layout)
    assert_equal "noindex", html.at_css('meta[name="robots"]')["content"]
    assert_includes layout, "{{ content }}"
    includes = layout.scan(/\{%-?\s*include\s+(\S+)/).flatten
    assert_equal [], includes, "the layout includes nothing of the site's"
    assert_equal 1, html.css('link[rel="stylesheet"]').size
  end

  def test_the_staff_sidebar_lists_tool_cards_in_order
    load File.join(PROJECT, "plugins/calls_sidebar.rb")
    projects = {
      "calls" => { "calls_home" => { "live-calls" => SafeYAML.load_file(File.join(DATA, "calls_home/live-calls.yml")) } },
      "room-tv" => { "calls_home" => {
        "screens" => { "id" => "screens", "order" => 20, "url" => "/calls/screens/", "tool" => true, "text" => { "title" => "Room TVs" } },
        "hidden" => { "id" => "hidden", "order" => 5, "url" => "/calls/x/", "text" => { "title" => "Not a tool" } },
        "outside" => { "id" => "outside", "order" => 1, "url" => "https://evil.example/", "tool" => true, "text" => { "title" => "Outside" } },
      } },
    }
    items = CallsSidebar.sidebar(projects).first["items"]
    assert_equal ["Calls home", "Room TVs"], items.map { |item| item["title"] }
    assert_equal ["/calls/", "/calls/screens/"], items.map { |item| item["url"] }
    assert(items.all? { |item| item["icon"].start_with?("<path") })

    site = Struct.new(:data).new({ "projects" => projects })
    CallsSidebar::Generator.new.generate(site)
    assert_equal items, site.data["projects"]["calls"]["calls_sidebar"].first["items"]
  end
end
