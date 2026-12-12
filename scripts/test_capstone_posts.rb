require "minitest/autorun"
require "jekyll"
require "nokogiri"
require "tmpdir"
require "fileutils"

class CapstonePostsTest < Minitest::Test
  ROOT = File.expand_path("..", __dir__)
  POSTS = Dir[File.join(ROOT, "_projects/systems/capstone/posts/**/*.md")].to_h do |path|
    [path, File.read(path)]
  end.freeze
  INCLUDE = /\{%\s*include\s+([^\s%]+)(.*?)%\}/m

  def setup
    @includes = Dir.mktmpdir("capstone-includes-")
    destination = File.join(@includes, "projects/capstone")
    FileUtils.mkdir_p(destination)
    FileUtils.cp_r(Dir[File.join(ROOT, "_projects/systems/capstone/_includes/*")], destination)
  end

  def teardown
    FileUtils.remove_entry(@includes)
  end

  def test_year_grouped_posts_match_their_declared_school_year_and_keep_explicit_urls
    root = File.join(ROOT, "_projects/systems/capstone/posts")
    assert_empty Dir[File.join(root, "????-??-??-*.md")]
    refute Dir.exist?(File.join(root, "websites"))
    grouped = Dir[File.join(root, "????-????/*.md")]
    refute_empty grouped

    grouped.each do |path|
      data = SafeYAML.load(File.read(path).split("---", 3)[1])
      year = data.dig("capstone_project", "school_year") || data["school_year"]
      assert_equal File.basename(File.dirname(path)), year, path
      assert_match %r{\A/}, data.fetch("permalink"), path
    end
  end

  def test_capstone_includes_are_shared_or_parameterized_components
    sources = %w[_projects/systems/capstone/posts/**/*.md _posts/**/*.md _includes/**/*.html _layouts/**/*.html navigation/**/*.md]
      .flat_map { |pattern| Dir[File.join(ROOT, pattern)] }
    uses = sources.flat_map { |path| File.read(path).scan(INCLUDE).map(&:first) }.tally

    POSTS.each do |path, text|
      text.scan(INCLUDE).each do |name, parameters|
        assert [File.join(@includes, name), File.join(ROOT, "_includes", name)].any? { |file| File.file?(file) },
          "#{path}: missing #{name}"
        assert uses.fetch(name) > 1 || !parameters.strip.empty? || name == "projects/capstone/capstone-team-chat.html",
          "#{path}: put single-page markup in the post, not #{name}"
      end
    end
  end

  def test_embedded_html_lint_suppression_restores_the_surrounding_rules
    embedded = POSTS.select { |_, text| text.match?(/^\s*<!-- markdownlint-capture -->\s*$/) }
    refute_empty embedded

    embedded.each do |path, text|
      assert_equal text.scan("<!-- markdownlint-capture -->").size,
        text.scan("<!-- markdownlint-restore -->").size, path
      assert_match(
        /<!-- markdownlint-capture -->\s*<!-- markdownlint-disable(?:\s+MD\d+)* -->.*?<!-- markdownlint-restore -->/m,
        text, path
      )
    end
  end

  def test_educators_post_renders_html_and_yaml_backed_liquid_at_both_baseurls
    ["", "/preview"].each do |baseurl|
      site = build_site(baseurl)
      html = render(site, "_projects/systems/capstone/posts/2025-2026/2026-02-06-educators-capstone.md")
      data = site.data.fetch("projects").fetch("capstone").fetch("educators_infograph")

      assert_equal data.fetch("Title"), html.at_css(".ed-title").text
      assert_equal data.fetch("Topics").size, html.css(".ed-card").size
      assert_equal "#{baseurl}/images/#{data.fetch("Topics").first.fetch("image")}",
        html.at_css(".ed-image")["src"]
      assert_equal "#{baseurl}#{data.fetch("Topics").first.fetch("link")}",
        html.at_css(".ed-image-link")["href"]
      assert_empty html.css("pre code")
      refute_includes html.to_html, "{%"
      refute_includes html.to_html, "{{"
    end
  end

  def test_jarvis_inline_board_preserves_shared_navigation_footer_and_card_rendering
    site = build_site("")
    html = render(site, "_projects/systems/capstone/posts/Jarvis3000/2026-09-01-jarvis-capstone.md")
    board = html.at_css("[data-jarvis-kanban]")
    refute_nil board
    assert_equal site.data.fetch("projects").fetch("capstone").fetch("jarvis_board").fetch("board").fetch("cards").size,
      board.css(".ocs__kanban-item").size
    assert_equal "/capstone/jarvis/", html.at_css("nav [aria-current=page]")["href"]
    assert_includes html.at_css(".ocs__capstone-footer").text,
      site.data.fetch("projects").fetch("capstone").fetch("jarvis_infograph").fetch("Team").join(", ")
    assert_empty html.css("pre code")
  end

  def test_ocs_kit_uses_the_site_theme_without_overriding_preferences
    html = render(build_site(""), "_projects/systems/capstone/posts/OCS-in-a-Kit/2026-10-27-ocs-in-a-kit-capstone.md")
    styles = File.read(File.join(ROOT, "_sass/open-coding/elements/capstone/ocs-kit.scss"))

    refute_match(/--(?:pref-(?:bg|text|accent)-color|panel(?:-mid)?|ui-border|text-muted)\s*:/, styles)
    refute_match(/#[0-9a-f]{3,8}\b|rgba?\(/i, styles)
    assert_empty html.css('.ocskit-capstone [style*="--c:"]')
    links = html.css(".ocskit-jump a.ocs__btn")
    assert_equal 16, links.size
    links.each { |link| assert html.at_css(link["href"]), "missing #{link['href']}" }
    assert_equal 3, html.css(".ocskit-diagram svg[role=img]").size
    assert_includes styles, "fill: var(--pref-text-color)"
    assert_includes styles, "stroke: var(--pref-accent-color)"
  end

  def test_ocs_kit_shows_business_comparison_and_customer_journey
    html = render(build_site(""), "_projects/systems/capstone/posts/OCS-in-a-Kit/2026-10-27-ocs-in-a-kit-capstone.md")
    comparison = html.at_css("#business-comparison")
    journey = html.at_css("#customer-journey")

    refute_nil comparison
    refute_nil journey
    assert_equal 4, comparison.css("tbody tr").size
    assert_equal 4, comparison.css(".ocskit-grid .ocskit-card").size
    assert_includes comparison.text, "Weeks 1–4"
    assert_includes comparison.text, "Stop or continue"
    assert_includes comparison.text, "Weeks 5–16"
    assert_includes comparison.text, "enterprise application assets"
    assert_includes comparison.text, "Operate independently"
    assert_includes comparison.text, "16 weeks/year"
    assert_includes comparison.text, "$25/hour"
    assert comparison.at_css('a[href="/capstone/ocs-in-a-kit/business-path/"]')
    assert comparison.at_css('a[href="https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits"]')
    assert_equal 4, journey.css(".ocskit-card").size
    assert_includes journey.text, "free incubation"
    assert_includes journey.text, "hosting"
    assert html.at_css('nav a[href="#business-comparison"]')
    assert html.at_css('nav a[href="#customer-journey"]')
  end

  def test_ocs_kit_guide_links_work_under_a_baseurl
    site = build_site("/preview")
    page = render(site, "_projects/systems/capstone/posts/OCS-in-a-Kit/2026-10-27-ocs-in-a-kit-capstone.md")

    assert page.at_css('#business-comparison a[href="/preview/capstone/ocs-in-a-kit/business-path/"]')
    assert page.at_css('a[href="/preview/capstone/ocs-in-a-kit/construction/"]')
  end

  def test_project_collaboration_renders_chat_calendar_and_public_roles
    path = "_projects/systems/capstone/posts/2026-2027/2026-11-12-xrcare.md"
    site = build_site("/preview")
    html = render(site, path)
    assert_equal "XRCare", html.at_css("[data-team-chat]")["data-team-group"]
    assert html.at_css("[data-team-calendar]")
    assert html.at_css('a[href="/preview/calendar"]')
    assert_includes html.at_css("#team-roles-title").parent.text, "Product Owner: Adya"
    assert_includes html.text, "team-calendar.js"

    site.config["spring"] = false
    without_spring = render(site, path)
    assert without_spring.at_css("#team-roles-title")
    assert_nil without_spring.at_css("[data-team-chat]")
    assert_nil without_spring.at_css("[data-team-calendar]")
  end

  def test_ocs_vr_api_routes_do_not_capture_the_collaboration_sections
    site = build_site("")
    html = render(site, "_projects/systems/capstone/posts/2026-2027/2026-11-17-ocsvr-capstone.md")
    heading = html.css("h2").find { |node| node.text == "How scores are saved" }
    card = heading.parent
    routes = site.data.fetch("projects").fetch("capstone").fetch("ocsvr_infograph").fetch("Api")

    assert_equal routes.map { |endpoint| endpoint.fetch("route") }, card.css(".ocs__grid-cell code").map(&:text)
    assert_nil card.at_css("[data-team-chat]")
    assert_nil card.at_css("[data-team-calendar]")
    assert html.at_css("[data-team-chat]")
    assert html.at_css("[data-team-calendar]")
  end

  def test_project_group_pages_each_mount_collaboration_once
    with_groups = POSTS.select { |_, text| text.match?(/^\s+team_group:/) }
    refute_empty with_groups
    site = build_site("")
    with_groups.each do |path, text|
      assert_equal 1, text.scan("{% include projects/capstone/capstone-team-chat.html %}").size, path
      html = render(site, path.delete_prefix("#{ROOT}/"))
      assert_equal 1, html.css("[data-team-chat]").size, path
      assert_equal 1, html.css("[data-team-calendar]").size, path
      refute html.at_css("[data-team-chat]").ancestors.any? { |node|
        node["class"].to_s.split.any? { |name| name.end_with?("-infograph") }
      }, "#{path}: chat is inside an infograph"
    end
  end

  private

  def build_site(baseurl)
    site = Jekyll::Site.new(Jekyll.configuration(
      "source" => ROOT, "config" => [], "plugins_dir" => [],
      "quiet" => true, "baseurl" => baseurl,
      "liquid" => { "error_mode" => "strict" }
    ))
    site.data = Jekyll::DataReader.new(site).read("_data")
    site.data["projects"] ||= {}
    site.data["projects"]["capstone"] = Jekyll::DataReader.new(site).read("_projects/systems/capstone/data")
    site.includes_load_paths.unshift(@includes)
    site
  end

  def render(site, relative_path)
    document = Jekyll::Document.new(
      File.join(ROOT, relative_path), site: site, collection: site.collections["posts"]
    )
    document.read
    page = document.to_liquid
    payload = site.site_payload
    payload["page"] = page
    liquid = site.liquid_renderer.file(relative_path).parse(document.content).render!(
      payload, registers: { site: site, page: page }
    )
    Nokogiri::HTML.fragment(
      site.find_converter_instance(Jekyll::Converters::Markdown).convert(liquid)
    )
  end
end
