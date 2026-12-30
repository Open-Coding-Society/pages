require "minitest/autorun"
require "jekyll"
require "json"
require "nokogiri"
require "open3"
require "pathname"
require_relative "../../../../scripts/publish_project"
require_relative "../plugins/tour_route"

# The tour's route from the real tour.yml: what each kind of site gets, that every stop is a page some
# project publishes, and the map page and starter as Jekyll writes them.
class TourTest < Minitest::Test
  ROOT = File.expand_path("../../../..", __dir__)
  PROJECT = File.expand_path("..", __dir__)
  DATA = SafeYAML.load_file(File.join(PROJECT, "data/tour.yml"))
  CONFIG = SafeYAML.load_file(File.join(ROOT, "_config.yml"))
  STOPS = DATA["parts"].flat_map { |part| part["stops"] }
  COURSE = "navigation/projects/courses/course.md".freeze

  def pages(items = STOPS + DATA["first_steps"] + DATA["tips"])
    items.flat_map { |item| [item, *item["extras"]] }.filter_map { |item| item["page"] }.to_h { |page| [page, "/#{File.basename(page, ".md")}/"] }
  end

  def route(urls: pages, config: CONFIG, data: DATA)
    OcsTour::Route.new(data, urls: urls, config: config).to_h
  end

  def stop_ids(route)
    route["parts"].flat_map { |part| part["stops"].map { |stop| stop["id"] } }
  end

  def test_the_full_site_gets_every_stop_in_order
    assert_equal STOPS.map { |stop| stop["id"] }, stop_ids(route)
    assert_equal %w[Learn Build Belong], route["parts"].map { |part| part["title"] }
    assert_equal STOPS.length, STOPS.map { |stop| stop["id"] }.uniq.length
  end

  def test_every_page_the_tour_names_is_published_by_a_project
    published = Dir[File.join(ROOT, "_projects/*/*/distribution.json")].flat_map do |manifest|
      ProjectPublisher.files(File.dirname(manifest), ROOT).map { |_, to| Pathname.new(to).relative_path_from(Pathname.new(ROOT)).to_s }
    end
    # A project without a manifest publishes its pages/ folder as it is (scripts/publish_project.rb).
    published += Dir[File.join(ROOT, "_projects/*/*/pages/*")].map { |page| page.sub(%r{.*/_projects/[^/]+/([^/]+)/pages/}, 'navigation/projects/\1/') }
    # Lessons are converted from notebooks, and a few pages belong to no project.
    notebooks = pages.keys.grep(/_IPYNB_2_\.md\z/).select { |page| Dir[File.join(ROOT, "_projects/*/*/notebooks/#{File.basename(page).sub("_IPYNB_2_.md", ".ipynb")}")].any? }
    tracked, = Open3.capture2("git", "-C", ROOT, "ls-files", "--", *pages.keys)
    assert_empty pages.keys - published - notebooks - tracked.split("\n")
  end

  def test_a_smaller_site_gets_a_shorter_tour_and_drops_empty_parts
    urls = pages.slice("navigation/projects/messages/dm.md", "navigation/projects/events/index.md", "navigation/projects/profile/index.md")
    small = route(urls: urls, config: CONFIG.merge("courses_enabled" => false))
    assert_equal %w[profile messages events], stop_ids(small)
    assert_equal %w[Learn Belong], small["parts"].map { |part| part["title"] }
    assert_equal ["Set up your profile"], small["first_steps"].map { |step| step["title"] }
    refute_includes small["tips"].map { |tip| tip["title"] }, "Bathroom pass"
    assert_nil route(urls: {}), "no stops, no tour"
  end

  def test_a_flask_only_site_skips_the_pages_that_need_spring
    needs_spring = STOPS.select { |stop| stop["spring"] }.map { |stop| stop["id"] }
    refute_empty needs_spring
    assert_equal STOPS.map { |stop| stop["id"] } - needs_spring, stop_ids(route(config: CONFIG.merge("spring" => false)))
  end

  def test_the_course_stop_opens_the_default_course
    first = route(config: CONFIG.merge("default_course" => "csa"))["parts"][0]["stops"].find { |stop| stop["id"] == "course" }
    assert_equal "/navigation/courses/csa/", first["url"]
    assert first["url"].start_with?(first["path"])
  end

  def test_calls_are_mentioned_only_where_they_are_on
    text = ->(calls) { route(config: CONFIG.merge("calls" => calls))["parts"].flat_map { |part| part["stops"] }.find { |stop| stop["id"] == "messages" }["text"] }
    assert_includes text.call("enabled" => true), "video call"
    refute_includes text.call("enabled" => false), "video call"
    refute_includes text.call(nil), "video call"
  end

  def test_the_profile_stop_mentions_only_what_the_site_has
    text = ->(config) { route(config: CONFIG.merge(config))["parts"][0]["stops"][0]["text"] }
    assert_match(/classes.*OCS AI/, text.call({}))
    refute_match(/classes|OCS AI/, text.call("courses_enabled" => false, "ocs_ai_url" => false))
  end

  def test_where_to_find_a_page_follows_the_menu_and_the_home_page
    find = ->(config) { route(config: config)["parts"].flat_map { |part| part["stops"] }.find { |stop| stop["id"] == "topics" }["find"] }
    topics = "navigation/projects/topics/topics.md"
    assert_equal DATA["texts"]["find_menu"], find.call("minima" => { "nav_pages" => [topics] })
    assert_equal DATA["texts"]["find_home"], find.call("landing" => { "cards" => [{ "page" => topics }] })
    assert_nil find.call({})
  end

  def test_the_tour_says_the_sites_own_name
    titles = ->(title) { route(config: CONFIG.merge("title" => title))["texts"].values_at("title", "welcome_title_plain") }
    assert_equal ["How OCS fits together", "Welcome to OCS"], titles.call(CONFIG["title"])
    assert_equal ["How Poway Robotics fits together", "Welcome to Poway Robotics"], titles.call("Poway Robotics")
  end

  def test_a_stop_missing_its_words_stops_the_build_with_its_name
    broken = Marshal.load(Marshal.dump(DATA))
    broken["parts"][0]["stops"][1].delete("why")
    error = assert_raises(Jekyll::Errors::FatalException) { route(data: broken) }
    assert_match(/"course" needs why/, error.message)
  end

  def render(path, tour)
    site = Jekyll::Site.new(Jekyll.configuration("source" => PROJECT, "config" => [], "plugins_dir" => [], "quiet" => true,
                                                 "baseurl" => "/preview", "liquid" => { "error_mode" => "strict" }))
    site.data = { "tour_route" => tour }
    text = File.read(File.join(PROJECT, path)).sub(/\A---\n.*?\n---\n/m, "")
    Liquid::Template.parse(text, error_mode: :strict).render!(site.site_payload, registers: { site: site })
  end

  def test_the_map_page_reads_as_links_without_any_script
    page = Nokogiri::HTML.fragment(render("index.md", route))
    assert_equal STOPS.map { |stop| stop["title"] }, page.css(".ocs__route-stop > .ocs__route-link").map(&:text)
    assert page.css("a").all? { |link| link["href"].start_with?("/preview/") }
    assert_empty page.css("button"), "buttons come with the script that makes them work"
    assert_equal ["1"], page.css("[aria-level]").map { |heading| heading["aria-level"] }
    assert page.at_css("[data-tour-steps]").key?("hidden")
    assert_empty Nokogiri::HTML.fragment(render("index.md", nil)).css("*"), "a site without stops has no map"
  end

  def test_the_route_file_is_the_route
    assert_equal JSON.parse(JSON.generate(route)), JSON.parse(render("pages/tour-route.json", route))
  end

  def test_the_starter_uses_the_sites_own_addresses
    starter = render("_includes/tour-start.html", route)
    refute_includes starter, "{{"
    %w[/preview/assets/js/projects/tour/tour-start.js /preview/assets/data/tour-route.json /preview/tour/].each { |address| assert_includes starter, %("#{address}") }
  end

  def test_every_page_with_the_header_starts_the_tour_only_on_a_site_that_has_one
    header = File.read(File.join(ROOT, "_includes/themes/minima/header.html"))
    assert_includes header, "{% if site.data.tour_route %}{% include projects/tour/tour-start.html %}{% endif %}"
  end

  def test_the_scripts_hold_no_words_of_their_own
    Dir[File.join(PROJECT, "js/*.js")].each do |script|
      words = File.read(script).scan(/\btext: (['"`])(.*?)\1/).map(&:last).reject { |text| text.strip.empty? || text.include?("${") }
      assert_empty words, File.basename(script)
    end
  end

  def test_the_tour_is_in_every_kit_and_its_published_copies_are_ignored
    assert_includes File.readlines(File.join(ROOT, "_projects/.makeprojects"), chomp: true), "systems/tour:dev,website,business,education"
    published = ProjectPublisher.files(PROJECT, ROOT).map { |_, to| Pathname.new(to).relative_path_from(Pathname.new(ROOT)).to_s }
    assert_includes published, "navigation/projects/tour/index.md"
    assert_includes published, "_plugins/projects/tour/tour_route.rb"
    assert published.none? { |path| path.include?("/tests/") || path.end_with?("README.md") }
    ignored, = Open3.capture2("git", "-C", ROOT, "check-ignore", "--", *published)
    assert_equal published.sort, ignored.lines.map(&:strip).sort
  end
end
