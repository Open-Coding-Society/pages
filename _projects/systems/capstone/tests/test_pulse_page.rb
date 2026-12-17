# The teachers' team pulse wall (pages/pulse.md, /capstone/pulse/) rendered by Jekyll's Liquid in strict
# mode for each way _config.yml can set it, with the Calls home card that lists it and the light words
# the Team Room, the wall and the room TV share.
#
#   LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 bundle exec ruby _projects/systems/capstone/tests/test_pulse_page.rb
require "minitest/autorun"
require "jekyll"
require "json"
require "nokogiri"
require "tmpdir"
require "fileutils"

class PulsePageTest < Minitest::Test
  SYSTEM = File.expand_path("..", __dir__)
  WORDS = SafeYAML.load_file(File.join(SYSTEM, "data/capstone_extras.yml"))
  PULSE = SafeYAML.load_file(File.join(SYSTEM, "data/team_room_sections/pulse.yml"))
  TV = SafeYAML.load_file(File.join(SYSTEM, "data/display_modules/pulse.yml"))
  CARD = SafeYAML.load_file(File.join(SYSTEM, "data/calls_home/pulse.yml"))
  ON = [{ "calls" => { "enabled" => true } }, { "calls" => { "enabled" => true }, "spring" => true }].freeze
  OFF = [{}, { "calls" => { "enabled" => false } }, { "calls" => { "enabled" => "true" } },
         { "calls" => { "enabled" => true }, "spring" => false }, { "spring" => false }].freeze
  POSTS = {
    "2026-08-27-comm.md" => ["/capstone/communication-system/", "OCS Comm and Cap"],
    "2026-09-01-jarvis.md" => ["/capstone/jarvis/", "Jarvis3000"],
    "2026-09-02-closer.md" => ["/capstone/closer/", "</script><b>Team</b>"],
    "2026-09-03-plain.md" => ["/capstone/plain/", nil],
  }.freeze

  def source
    File.read(File.join(SYSTEM, "pages/pulse.md"))
  end

  def front_matter
    SafeYAML.load(source.split(/^---\s*$/, 3)[1])
  end

  # calls_system: false is a site without the Calls system, like the capstone-only site
  # scripts/test_system_project_distribution.rb builds: no sidebar include and no Calls menu data.
  def render(config, calls_system: true)
    Dir.mktmpdir("pulse-page-") do |dir|
      FileUtils.mkdir_p(File.join(dir, "_posts"))
      POSTS.each do |file, (permalink, group)|
        matter = { "title" => file, "permalink" => permalink }
        matter["capstone_project"] = { "team_group" => group } if group
        File.write(File.join(dir, "_posts", file), "#{matter.to_yaml}---\nbody\n")
      end
      if calls_system
        FileUtils.mkdir_p(File.join(dir, "_includes/aesthetihawk"))
        File.write(File.join(dir, "_includes/aesthetihawk/sidebar.html"), "<ul data-sidebar-stub></ul>")
      end
      site = Jekyll::Site.new(Jekyll.configuration({
        "source" => dir, "destination" => File.join(dir, "_site"), "config" => [], "plugins_dir" => [],
        "quiet" => true, "baseurl" => "/preview", "title" => "Open Coding Society", "liquid" => { "error_mode" => "strict" }
      }.merge(config)))
      site.read
      projects = { "capstone" => { "capstone_extras" => WORDS, "team_room_sections" => { "pulse" => PULSE } } }
      # What the Calls system's plugins/calls_sidebar.rb makes when Calls is installed.
      projects["calls"] = { "calls_sidebar" => [{ "id" => "calls", "section" => "Calls", "items" => [] }] } if calls_system
      site.data = { "projects" => projects }
      payload = site.site_payload
      payload["page"] = front_matter
      body = source.split(/^---\s*$/, 3).last
      Liquid::Template.parse(body, error_mode: :strict).render!(payload, registers: { site: site, page: front_matter })
    end
  end

  def test_the_page_keeps_its_address_and_the_calls_sidebar_and_never_asks_spring_who_is_signed_in
    matter = front_matter
    assert_equal "/capstone/pulse/", matter["permalink"]
    assert_equal "opencs", matter["layout"], "opencsplus asks Spring on every page; a Flask-only site must send nothing"
    assert_equal true, matter["search_exclude"]
    assert_equal "calls", matter["sidebar_project"]
    assert_equal "calls_sidebar", matter["sidebar"]
    assert_equal WORDS["wall"]["title"], matter["title"]
  end

  def test_the_title_is_an_h2_beside_the_calls_sidebar_on_every_site
    (ON + OFF).each do |config|
      fragment = Nokogiri::HTML.fragment(render(config))
      assert_nil fragment.at_css("h1"), config.inspect
      title = fragment.at_css(".ocs__split.ocs__split--aside > section.ocs__card h2#pulse-title")
      assert_equal "Team pulse", title&.text, config.inspect
      # The page's own title, like Calls home's and Broadcasts': sentence case, not a card's kicker.
      assert_equal "ocs__section-title ocs__section-title--page", title["class"], config.inspect
      assert fragment.at_css(".ocs__split.ocs__split--aside > nav.ocs__card [data-sidebar-stub]"), config.inspect
    end
  end

  # The capstone system also builds on a site without the Calls system: with no Calls menu to show,
  # the wall stands alone at full width instead of in the menu's narrow column.
  def test_on_a_site_without_the_calls_system_the_wall_stands_alone_without_the_calls_menu
    (ON + OFF).each do |config|
      fragment = Nokogiri::HTML.fragment(render(config, calls_system: false))
      assert_nil fragment.at_css("nav"), config.inspect
      assert_nil fragment.at_css(".ocs__split"), config.inspect
      assert_equal "Team pulse", fragment.at_css("section.ocs__card h2#pulse-title")&.text, config.inspect
    end
  end

  def test_with_spring_and_calls_on_the_wall_loads_with_its_words_the_light_words_and_each_teams_page
    ON.each do |config|
      fragment = Nokogiri::HTML.fragment(render(config))
      assert fragment.at_css("[data-pulse-wall]"), config.inspect
      scripts = fragment.css("script")
      assert_equal 1, scripts.size, config.inspect
      script = scripts.first.text
      assert_equal "module", scripts.first["type"]
      assert_includes script, "'/preview/assets/js/api/config.js'"
      assert_includes script, "'/preview/assets/js/projects/capstone/pulse-wall.js'"
      assert_includes script, "'/preview/assets/js/motion/index.js'"
      assert_includes script, "PulseWall.start("
      assert_equal WORDS["wall"], JSON.parse(script[/words: (\{.*\}),\n/, 1])
      assert_equal PULSE["text"], JSON.parse(script[/lights: (\{.*\}),\n/, 1])
      pages = JSON.parse(script[/teamPages: (\[.*\]),\n/, 1])
      assert_equal [["</script><b>Team</b>", "/capstone/closer/"], ["Jarvis3000", "/capstone/jarvis/"],
                    ["OCS Comm and Cap", "/capstone/communication-system/"]], pages, "newest first, only posts with a team"
      refute_includes script, "</script", "a team's name can't close the script"
    end
  end

  # A Flask-only site (spring: false), or calls off, gets the words and no script: no Spring request.
  def test_without_spring_or_with_calls_off_the_page_says_so_and_loads_nothing
    OFF.each do |config|
      fragment = Nokogiri::HTML.fragment(render(config))
      assert_empty fragment.css("script"), config.inspect
      assert_nil fragment.at_css("[data-pulse-wall]"), config.inspect
      assert_includes fragment.text, WORDS["wall"]["calls_off"], config.inspect
    end
  end

  def test_the_calls_home_card_lists_the_wall_for_staff_in_the_calls_sidebar_on_any_media
    assert_equal "pulse", CARD["id"]
    assert_equal "/capstone/pulse/", CARD["url"]
    assert_equal true, CARD["tool"]
    assert_equal "any", CARD["media"]
    assert_equal "moderators", CARD["audience"]
    assert_equal WORDS["wall"]["title"], CARD.dig("text", "title")
    refute_empty CARD.dig("text", "body").to_s.strip
  end

  # One set of words for a light wherever it shows: the Team Room's Pulse, the wall (which reads them
  # from the Pulse section's file) and the room TV.
  def test_the_room_and_the_tv_say_the_same_words_for_each_light
    %w[go soon stop unset].each do |light|
      assert_equal PULSE["text"][light], TV["text"][light], light
      refute_empty PULSE["text"][light].to_s.strip, light
    end
    # YAML reads a key named off, on, yes or no as true or false: every key must stay a word.
    [PULSE["text"], TV["text"], WORDS["wall"]].each { |words| assert words.keys.all? { |key| key.is_a?(String) }, words.keys.inspect }
    assert_equal "pulse", PULSE["id"]
    assert_equal "tab", PULSE["placement"]
  end
end
