# The Team Room's Liquid (_includes/team-room.html, team-room-sections.html) and the one line that
# mounts it in capstone-team-chat.html, rendered with this system's includes and data, plus the
# section files every system can add (data/team_room_sections/).
#
#   LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 bundle exec ruby _projects/systems/capstone/tests/test_team_room.rb
require "minitest/autorun"
require "jekyll"
require "json"
require "nokogiri"
require "tmpdir"
require "fileutils"
require "yaml"

class TeamRoomTest < Minitest::Test
  SYSTEM = File.expand_path("..", __dir__)
  ROOT = File.expand_path("../../../..", __dir__)
  MOUNT = "{%- include projects/capstone/team-room.html group=team_group -%}"
  GROUP = "OCS Comm and Cap"

  def setup
    @includes = Dir.mktmpdir("team-room-includes-")
    FileUtils.mkdir_p(File.join(@includes, "projects/capstone"))
    FileUtils.cp_r(Dir[File.join(SYSTEM, "_includes/*")], File.join(@includes, "projects/capstone"))
  end

  def teardown
    FileUtils.remove_entry(@includes)
  end

  def test_the_team_chat_include_mounts_the_room_once_before_its_cards
    source = File.read(File.join(SYSTEM, "_includes/capstone-team-chat.html"))
    assert_equal 1, source.scan("projects/capstone/team-room.html").size
    lines = source.lines.map(&:strip)
    assert_equal lines.index("{%- if include.calendar_first -%}") - 1, lines.index(MOUNT), "the room comes right before the cards"
  end

  def test_the_mount_line_only_adds_the_room_in_front_of_the_unchanged_cards
    site = build_site
    [{}, { "calendar_first" => true }].each do |options|
      with_room = render(site, "{% include projects/capstone/capstone-team-chat.html#{options.empty? ? '' : ' calendar_first=true'} %}")
      File.write(File.join(@includes, "projects/capstone/capstone-team-chat.html"),
        File.read(File.join(SYSTEM, "_includes/capstone-team-chat.html")).sub("#{MOUNT}\n", ""))
      without = render(site, "{% include projects/capstone/capstone-team-chat.html#{options.empty? ? '' : ' calendar_first=true'} %}")
      FileUtils.cp(File.join(SYSTEM, "_includes/capstone-team-chat.html"), File.join(@includes, "projects/capstone/"))
      room = render(site, "{% include projects/capstone/team-room.html group=\"#{GROUP}\" %}")

      refute_empty room
      assert_equal room + without, with_room, "#{options}: the cards are byte for byte as they were"
    end
  end

  def test_the_room_names_the_group_and_starts_hidden_with_its_words_and_sections
    html = Nokogiri::HTML.fragment(render(build_site, room_tag))
    room = html.at_css("section[data-team-room]")
    refute_nil room
    assert_equal "team-room", room["id"], "the id links land on (TeamRoom.ID)"
    assert room.key?("hidden"), "hidden until the team chat shows"
    assert_equal "team-room-title", room["aria-labelledby"]
    assert_equal GROUP, room.at_css("h2#team-room-title").text
    heading = room.at_css("hgroup")
    assert_equal %w[h2 p], heading.element_children.map(&:name), "the name and its lead read as one heading, close together"
    assert_equal "ocs__lead", heading.at_css("p")["class"]
    body = room.at_css("[data-team-room-body]")
    assert body
    assert_equal heading.parent, body.parent
    assert_equal body, heading.next_element, "the sections come right after the heading"
    texts = JSON.parse(room.at_css("[data-team-room-texts]").text)
    assert_equal YAML.load_file(File.join(SYSTEM, "data/team_room.yml")), texts
    sections = JSON.parse(room.at_css("[data-team-room-sections]").text)
    ids = sections.select { |item| item["system"] == "capstone" }.map { |item| item["id"] }.sort
    assert_equal %w[advice capsule chat handoff last-call mentors now pulse ready repo stack timeline trimester up-next], ids
    script = room.at_css('script[type="module"]').text
    assert_includes script, "/assets/js/projects/capstone/team-room.js"
    assert_includes script, "/assets/js/motion/index.js"
    assert_includes script, "/assets/js/projects/messages/record-markers.js"
    assert_includes script, "chatRoot: document.querySelector('[data-team-chat]')"
  end

  def test_flask_only_sites_and_projects_without_a_team_group_get_nothing
    site = build_site
    site.config["spring"] = false
    assert_equal "", render(site, room_tag).strip
    assert_equal "", render(build_site, "{% include projects/capstone/team-room.html %}").strip
  end

  def test_calls_on_brings_call_link_and_calls_off_leaves_it_out
    off = render(build_site, room_tag)
    refute_includes off, "call-link.js"
    refute_includes off, "data-calls"
    assert_includes off, "callLink: null"

    site = build_site
    site.config["calls"] = { "enabled" => true }
    on = render(site, room_tag)
    assert_includes on, "import { CallLink } from '/preview/assets/js/projects/calls/call-link.js';"
    assert Nokogiri::HTML.fragment(on).at_css("section[data-team-room][data-calls]")
    assert_includes on, "callLink: CallLink,"
  end

  def test_upcoming_events_are_read_only_where_the_events_system_is
    assert_includes render(build_site, room_tag), "upcomingUrl: null"
    site = build_site
    site.data["projects"]["events"] = { "event_registry" => {} }
    assert_includes render(site, room_tag), 'upcomingUrl: "/preview/events/upcoming.json"'
    assert_includes render(site, room_tag), 'calendarUrl: "/preview/calendar"'
  end

  def test_a_section_from_another_system_joins_and_markup_in_it_cannot_close_the_script
    site = build_site
    site.data["projects"]["help-desk"] = {
      "team_room_sections" => {
        "light" => { "id" => "light", "placement" => "tab", "module" => "assets/js/projects/help-desk/light.js",
                     "class" => "TeamLight", "text" => { "tab" => "</script><b>Light</b>" } }
      }
    }
    html = render(site, room_tag)
    script = Nokogiri::HTML.fragment(html).at_css("[data-team-room-sections]")
    refute_includes script.text, "</"
    light = JSON.parse(script.text).find { |item| item["system"] == "help-desk" }
    assert_equal "</script><b>Light</b>", light.dig("entry", "text", "tab")
  end

  def test_every_capstone_section_names_a_class_its_module_exports_and_has_its_words
    Dir[File.join(SYSTEM, "data/team_room_sections/*.yml")].each do |path|
      entry = YAML.load_file(path)
      assert_equal File.basename(path, ".yml"), entry["id"], path
      module_file = File.join(SYSTEM, "js", File.basename(entry["module"]))
      assert entry["module"].start_with?("assets/js/projects/capstone/"), path
      assert File.file?(module_file), "#{path}: #{entry['module']}"
      assert_match(/^export class #{entry['class']}\b/, File.read(module_file), path)
      %w[band tab timeline-header].include?(entry["placement"]) || flunk("#{path}: placement #{entry['placement']}")
      assert entry["text"].is_a?(Hash) && entry["text"].values.all? { |value| value.to_s.strip != "" }, path
    end
    words = YAML.load_file(File.join(SYSTEM, "data/team_room.yml"))
    %w[lead tabs].each { |key| assert words[key].to_s.strip != "", "team_room.yml #{key}" }
  end

  # On a laptop the chat card is the room's last band: its own bottom margin is the gap between the
  # room and the card after it, the rhythm every capstone card keeps.
  def test_the_chat_closes_the_room_on_a_laptop
    entries = Dir[File.join(SYSTEM, "data/team_room_sections/*.yml")].map { |path| YAML.load_file(path) }
    chat = entries.find { |entry| entry["id"] == "chat" }
    others = entries.reject { |entry| entry["id"] == "chat" || entry["placement"] == "timeline-header" }
    others.each { |entry| assert_operator entry["order"], :<, chat["order"], "#{entry['id']} comes before the chat" }
    assert_equal 0, chat["tab_order"], "and on a phone the chat is the first tab"
  end

  private

  def room_tag
    "{% include projects/capstone/team-room.html group=\"#{GROUP}\" %}"
  end

  def build_site
    site = Jekyll::Site.new(Jekyll.configuration(
      "source" => ROOT, "config" => [], "plugins_dir" => [], "quiet" => true, "baseurl" => "/preview",
      "liquid" => { "error_mode" => "strict" }
    ))
    site.data = { "projects" => { "capstone" => Jekyll::DataReader.new(site).read(File.join(SYSTEM, "data")) } }
    site.includes_load_paths.unshift(@includes)
    site
  end

  def render(site, template)
    page = { "capstone_project" => { "team_group" => GROUP }, "url" => "/capstone/test/" }
    payload = site.site_payload
    payload["page"] = page
    site.liquid_renderer.file("team-room-test.html").parse(template).render!(payload, registers: { site: site, page: page })
  end
end
