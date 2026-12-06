require "minitest/autorun"
require "jekyll"
require "nokogiri"

class CapstonePostsTest < Minitest::Test
  ROOT = File.expand_path("..", __dir__)
  POSTS = Dir[File.join(ROOT, "_posts/capstone/**/*.md")].to_h do |path|
    [path, File.read(path)]
  end.freeze
  INCLUDE = /\{%\s*include\s+([^\s%]+)(.*?)%\}/m

  def test_year_grouped_posts_match_their_declared_school_year_and_keep_explicit_urls
    root = File.join(ROOT, "_posts/capstone")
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
    sources = %w[_posts/**/*.md _includes/**/*.html _layouts/**/*.html navigation/**/*.md]
      .flat_map { |pattern| Dir[File.join(ROOT, pattern)] }
    uses = sources.flat_map { |path| File.read(path).scan(INCLUDE).map(&:first) }.tally

    POSTS.each do |path, text|
      text.scan(INCLUDE).each do |name, parameters|
        assert File.file?(File.join(ROOT, "_includes", name)), "#{path}: missing #{name}"
        assert uses.fetch(name) > 1 || !parameters.strip.empty?,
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
      html = render(site, "_posts/capstone/2025-2026/2026-02-06-educators-capstone.md")
      data = site.data.fetch("educators_infograph")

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
    html = render(site, "_posts/capstone/Jarvis3000/2026-09-01-jarvis-capstone.md")
    board = html.at_css("[data-jarvis-kanban]")
    refute_nil board
    assert_equal site.data.fetch("jarvis_board").fetch("board").fetch("cards").size,
      board.css(".ocs__kanban-item").size
    assert_equal "/capstone/jarvis/", html.at_css("nav [aria-current=page]")["href"]
    assert_includes html.at_css(".ocs__capstone-footer").text,
      site.data.fetch("jarvis_infograph").fetch("Team").join(", ")
    assert_empty html.css("pre code")
  end

  def test_ocs_kit_uses_the_site_theme_without_overriding_preferences
    html = render(build_site(""), "_posts/capstone/OCS-in-a-Kit/2026-10-27-ocs-in-a-kit-capstone.md")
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
    html = render(build_site(""), "_posts/capstone/OCS-in-a-Kit/2026-10-27-ocs-in-a-kit-capstone.md")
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

  def test_business_guide_groups_details_behind_the_four_roadmaps
    guide = render(build_site(""), "_posts/capstone/OCS-in-a-Kit/2026-12-05-business-consulting.md")
    sections = {
      "the-16-week-project" => ["appendix-project", "technical-roadmap-title"],
      "design-by-research-and-agile-scrum" => ["appendix-research", "title"],
      "what-does-independence-mean" => ["appendix-independence", "handoff-roadmap-title"],
      "what-does-the-technology-cost" => ["appendix-costs", "cost-roadmap-title"]
    }

    assert_equal sections.keys, guide.css("h2").map { |heading| heading["id"] }.select { |id| sections.key?(id) }
    appendix_headings = guide.css("h3").select { |heading| heading.text.match?(/\A[A-D]\. /) }
    assert_equal ["A. The 16-week project", "B. Research, Scrum, and mentorship",
      "C. Independence, ownership, and technology options", "D. Technology costs and services"],
      appendix_headings.map(&:text)

    sections.each_with_index do |(overview_id, (appendix_id, svg_title)), index|
      overview = guide.at_css("h2##{overview_id}")
      refute_nil overview
      assert_match(/\A#{index + 1}\. /, overview.text)
      overview_content = overview.xpath("following-sibling::*[preceding-sibling::h2[1][@id='#{overview_id}']]")
      assert overview_content.any? { |node| node.at_css("title##{svg_title}") }
      assert overview_content.any? { |node| node.at_css(%(a[href="##{appendix_id}"])) }
      refute overview_content.any? { |node| node.name == "table" }

      appendix = appendix_headings[index]
      appendix_content = appendix.xpath("following-sibling::*").take_while { |node| node.name != "h3" }
      assert appendix_content.any? { |node| node["id"] == appendix_id || node.at_css("##{appendix_id}") }
      assert appendix_content.any? { |node| node.at_css(%(a[href="##{overview_id}"])) }
    end
    guide.css('a[href^="#"]').each do |link|
      assert guide.at_css(link["href"]), "missing #{link['href']}"
    end
    assert_includes guide.text, "Three ways to operate"
    assert_includes guide.text, "Mentorship and biweekly checkpoints"
    assert_operator guide.css("table").size, :>=, 4
  end

  def test_ocs_kit_business_guide_links_work_under_a_baseurl
    site = build_site("/preview")
    page = render(site, "_posts/capstone/OCS-in-a-Kit/2026-10-27-ocs-in-a-kit-capstone.md")
    guide = render(site, "_posts/capstone/OCS-in-a-Kit/2026-12-05-business-consulting.md")

    assert page.at_css('#business-comparison a[href="/preview/capstone/ocs-in-a-kit/business-path/"]')
    %w[the-16-week-path what-does-the-complete-service-cost what-does-it-mean-to-be-independent].each do |section|
      assert page.at_css(%(a[href="/preview/capstone/ocs-in-a-kit/business-path/##{section}"]))
      assert guide.at_css("h2##{section}")
    end
    assert guide.at_css('a[href="/preview/capstone/ocs-in-a-kit/#business-comparison"]')
    assert guide.at_css('a[href="/preview/capstone/ocs-in-a-kit/construction/"]')
    %w[technical-roadmap cost-roadmap handoff-roadmap].each do |image|
      assert guide.at_css("svg[role='img'][aria-labelledby='#{image}-title #{image}-description']")
      assert guide.at_css("svg title##{image}-title")
      assert guide.at_css("svg desc##{image}-description")
    end
    assert_includes guide.text, "$25/hour"
    assert_includes guide.text, "do not add the scenario totals together"
    assert_includes guide.text, "$200–$300"
    assert_includes guide.text, "$255–$355"
    assert_includes guide.text, "one-time engagement"
    assert_includes guide.text, "self-hosted WordPress.org"
    assert_includes guide.text, "Free — Prototype"
    assert_includes guide.text, "Self — Customer-operated"
    assert_includes guide.text, "Plus — OCS-supported"
    assert_operator guide.css("table").size, :>=, 4
  end

  private

  def build_site(baseurl)
    site = Jekyll::Site.new(Jekyll.configuration(
      "source" => ROOT, "config" => [], "plugins_dir" => [],
      "quiet" => true, "baseurl" => baseurl,
      "liquid" => { "error_mode" => "strict" }
    ))
    site.data = Jekyll::DataReader.new(site).read("_data")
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
