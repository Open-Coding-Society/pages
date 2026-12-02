# Checks the onboarding_menus in every course data file: each menu has a title
# and site links, and its challenge has a gate, so a student can open it.
# Run: bundle exec ruby _projects/systems/onboarding/tests/test_course_menus.rb
require "minitest/autorun"
require "yaml"

class CourseMenusTest < Minitest::Test
  SYSTEMS = File.expand_path("../..", __dir__)
  GATED = File.read(File.join(SYSTEMS, "onboarding/js/onboarding-data.js"))
              .scan(/\{ id: '([^']+)'[^}]*\bgate: '/).flatten
  COURSES = Dir[File.join(SYSTEMS, "courses/data/*.yml")].sort.filter_map do |path|
    course = YAML.load_file(path, aliases: true)["course"]
    course if course && course["onboarding_menus"]
  end

  def test_csse_has_menus
    assert_includes COURSES.map { |course| course["code"] }, "CSSE"
  end

  def test_every_menu_can_be_opened_and_has_site_links
    refute_empty GATED
    COURSES.each do |course|
      course["onboarding_menus"].each do |menu|
        label = "#{course['code']} > #{menu['title']}"
        refute_empty menu["title"].to_s.strip, "#{label}: needs a title"
        assert_includes GATED, menu["challenge"], "#{label}: challenge has no gate"
        refute_empty menu["links"].to_a, "#{label}: needs links"
        menu["links"].each do |link|
          refute_empty link["title"].to_s.strip, "#{label}: every link needs a title"
          assert_match %r{\A/[^/]}, link["url"].to_s, "#{label}: #{link['title']} must be a path on this site"
        end
      end
    end
  end
end
