# Checks that /student/calendar fits inside the screen at every width: the calendar has no side margin,
# FullCalendar's toolbar wraps, and its grid stays a table under the theme's narrow-screen table rule.
# Run: bundle exec ruby _projects/systems/calendar/tests/test_calendar_layout.rb
require "minitest/autorun"
require "sass"

class CalendarLayoutTest < Minitest::Test
  SASS = File.expand_path("../sass/main.scss", __dir__)
  SITE_SASS = File.expand_path("../../../../_sass", __dir__)

  def setup
    css = Sass::Engine.new(File.read(SASS, encoding: "UTF-8"), syntax: :scss, load_paths: [SITE_SASS]).render
    @rules = css.scan(/([^{}]+)\{([^{}]*)\}/).map { |list, body| [list.split(",").map(&:strip), body] }
  end

  def test_calendar_has_no_side_margin_so_it_ends_at_the_page_edge
    # It is already as wide as its panel, so a margin pushed it past the right edge at every width.
    refute_match(/margin/, declarations("#calendar"))
  end

  def test_toolbar_and_a_long_row_of_group_buttons_wrap
    assert_includes declarations(".calendar-stage .fc-header-toolbar"), "flex-wrap: wrap"
    assert_includes declarations(".calendar-stage .fc-button-group"), "flex-wrap: wrap"
  end

  def test_fullcalendar_tables_stay_tables_on_screens_up_to_800px
    # The minima theme makes every table a scrolling block there, which shrank the month grid to a strip.
    assert_includes declarations(".calendar-stage table"), "display: table"
  end

  private

  def declarations(selector)
    @rules.select { |selectors, _| selectors.include?(selector) }.map(&:last).join
  end
end
