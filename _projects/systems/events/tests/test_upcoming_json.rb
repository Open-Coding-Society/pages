# /events/upcoming.json (pages/upcoming.json), the listed events Calls home shows as Upcoming
# rooms, built in a temporary Jekyll site with the Events generator (loaded once, here), its
# registry and fixture events dated around the day the test runs.
#
#   LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 bundle exec ruby _projects/systems/events/tests/test_upcoming_json.rb
require "minitest/autorun"
require "jekyll"
require "json"
require "tmpdir"
require "fileutils"
require "yaml"
require "date"
require_relative "../plugins/events"

class UpcomingJsonTest < Minitest::Test
  SYSTEM = File.expand_path("..", __dir__)
  SETTINGS = { "timezone" => "America/Los_Angeles", "page_size" => 6, "features" => { "microblog" => false } }.freeze

  def day(offset)
    (Date.today + offset).strftime("%Y-%m-%d")
  end

  def event(slug, offset, extra = {})
    {
      "layout" => "event", "title" => "#{slug.tr('-', ' ').capitalize}", "date" => day(offset), "status" => "published",
      "permalink" => "/events/#{slug}/", "start_time" => "09:30", "end_time" => "10:30",
      "organizer" => { "name" => "Ada Student" }, "presenters" => [{ "name" => "Grace Student", "role" => "Speaker" }]
    }.merge(extra)
  end

  # Builds the site from the given events (slug => front matter) and reads the page's JSON.
  def upcoming(events)
    Dir.mktmpdir("events-upcoming-") { |source| build(source, events) }
  end

  # Adds the events to a site source in source (the page and the registry the first time), builds it and reads the
  # page's JSON. A second build of the same source is incremental when the first was.
  def build(source, events, incremental: false)
    unless File.exist?(File.join(source, "upcoming.json"))
      FileUtils.mkdir_p(File.join(source, "_data/projects/events"))
      FileUtils.cp(File.join(SYSTEM, "data/event_registry.yml"), File.join(source, "_data/projects/events/event_registry.yml"))
      FileUtils.cp(File.join(SYSTEM, "pages/upcoming.json"), File.join(source, "upcoming.json"))
      FileUtils.mkdir_p(File.join(source, "_posts/events"))
    end
    events.each do |slug, data|
      File.write(File.join(source, "_posts/events/#{data['date']}-#{slug}.md"), "#{YAML.dump(data)}---\n")
    end
    site = Jekyll::Site.new(Jekyll.configuration({
      "source" => source, "destination" => File.join(source, "_site"), "config" => [], "quiet" => true,
      "future" => true, "events" => SETTINGS, "plugins_dir" => [], "incremental" => incremental
    }))
    site.process
    JSON.parse(File.read(File.join(source, "_site/events/upcoming.json")))
  end

  def test_each_upcoming_event_has_the_fields_calls_home_reads
    rows = upcoming("demo-day" => event("demo-day", 2, "room" => { "group_id" => 12 }, "teams" => ["Team Turing"]))
    assert_equal [{
      "slug" => "demo-day", "title" => "Demo day", "url" => "/events/demo-day/", "date" => day(2),
      "start_time" => "09:30", "end_time" => "10:30", "timezone" => "America/Los_Angeles",
      "room" => { "group_id" => 12 }, "teams" => ["Team Turing"], "schedule" => [], "categories" => []
    }], rows
  end

  # A room TV shows the run of show on the event's day and a course's Coming up bar matches categories:
  # each row's time and title only (no detail, which can name a person), in the author's order.
  def test_the_run_of_show_and_categories_come_with_each_event
    rows = upcoming("demo-day" => event("demo-day", 2, "categories" => ["Capstone", "CSA"], "schedule" => [
      { "time" => "09:30", "title" => "Team Turing", "detail" => "Grace Student demos" },
      { "time" => "10:00", "title" => %(Team "Lovelace" <b>) }
    ]))
    assert_equal [{ "time" => "09:30", "title" => "Team Turing" }, { "time" => "10:00", "title" => %(Team "Lovelace" <b>) }], rows.first["schedule"]
    assert_equal %w[Capstone CSA], rows.first["categories"]
    refute_includes JSON.generate(rows), "Grace Student"
  end

  def test_past_drafts_and_archived_events_are_left_out_and_the_rest_come_by_day
    rows = upcoming(
      "later" => event("later", 5), "past" => event("past", -3), "soon" => event("soon", 1),
      "kept" => event("kept", 3, "status" => "archived")
    )
    assert_equal %w[soon later], rows.map { |row| row["slug"] }
  end

  def test_no_student_presenter_or_organizer_is_ever_named
    text = JSON.generate(upcoming("demo-day" => event("demo-day", 2, "teams" => ["Team Turing"])))
    refute_includes text, "Ada Student"
    refute_includes text, "Grace Student"
  end

  def test_a_room_is_kept_only_when_it_is_valid
    rows = upcoming(
      "a" => event("a", 1, "room" => { "group_id" => 12 }),
      "b" => event("b", 1, "room" => { "course" => "csa" }),
      "c" => event("c", 1, "room" => { "group_id" => "12" }),
      "d" => event("d", 1, "room" => { "group_id" => -4 }),
      "e" => event("e", 1, "room" => { "group_id" => 2.5 }),
      "f" => event("f", 1, "room" => { "course" => "Team Turing" }),
      "g" => event("g", 1, "room" => "CSA"),
      "h" => event("h", 1)
    )
    rooms = rows.to_h { |row| [row["slug"], row["room"]] }
    assert_equal({ "a" => { "group_id" => 12 }, "b" => { "course" => "CSA" }, "c" => nil, "d" => nil, "e" => nil,
                   "f" => nil, "g" => nil, "h" => nil }, rooms)
  end

  def test_teams_are_names_only
    rows = upcoming("demo-day" => event("demo-day", 1, "teams" => ["Team Turing", { "name" => "Grace Student" }, "  ", 7]))
    assert_equal ["Team Turing"], rows.first["teams"]
  end

  def test_no_events_is_an_empty_list
    assert_equal [], upcoming({})
  end

  # The site builds incrementally (_config.yml), and Jekyll's regenerator doesn't know this page reads the Events
  # generator's site.data, so the page has to ask for a fresh render or it keeps its first build's list.
  def test_an_incremental_build_lists_an_event_added_since_the_last_build
    Dir.mktmpdir("events-upcoming-") do |source|
      assert_equal %w[demo-day], build(source, { "demo-day" => event("demo-day", 2) }, incremental: true).map { |row| row["slug"] }
      rows = build(source, { "booth-night" => event("booth-night", 1) }, incremental: true)
      assert_equal %w[booth-night demo-day], rows.map { |row| row["slug"] }
    end
  end
end
