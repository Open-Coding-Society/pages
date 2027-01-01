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

  def test_jarvis_shows_collaboration_before_its_existing_board
    site = build_site("/preview")
    path = "_projects/systems/capstone/posts/Jarvis3000/2026-09-01-jarvis-capstone.md"
    html = render(site, path)
    assert_equal "Jarvis3000", html.at_css("[data-team-chat]")["data-team-group"]
    selectors = ["#project-research", "#team-calendar-title", "#team-chat-title",
                 "#team-roles-title", "#project-board", "#project-details"]
    assert_equal selectors, html.css(selectors.join(", ")).map { |node| "##{node['id']}" }
    assert_includes html.at_css("#team-roles-title").parent.text, "Leadership has not been listed."
    assert_equal 1, html.css("#project-board [data-jarvis-kanban]").size
    assert_empty html.css("[data-ocs-kanban]")
    html.css('nav[aria-label="Project sections"] a').each do |link|
      assert html.at_css(link["href"]), "missing #{link['href']}"
    end
    assert html.at_css("#project-details").next_element

    site.config["spring"] = false
    without_spring = render(site, path)
    assert_nil without_spring.at_css("[data-team-chat]")
    assert_nil without_spring.at_css("[data-team-calendar]")
    assert without_spring.at_css("#team-roles-title")
    assert without_spring.at_css("#project-board [data-jarvis-kanban]")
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
    assert_equal 4, comparison.css(".ocskit-grid .ocskit-card").size
    assert_includes comparison.text, "Weeks 1–4"
    assert_includes comparison.text, "Stop or continue"
    assert_includes comparison.text, "Weeks 5–12"
    assert_includes comparison.text, "Weeks 13–16"
    assert_includes comparison.text, "independent operation"
    assert comparison.at_css('a[href="/capstone/ocs-in-a-kit/business-path/"]')
    assert_equal 4, journey.css(".ocskit-card").size
    assert_includes journey.text, "free incubation"
    assert_includes journey.text, "hosting"
    assert html.at_css('nav a[href="#business-comparison"]')
    assert html.at_css('nav a[href="#customer-journey"]')
  end

  def test_the_consulting_guide_has_the_details_the_kit_page_links_to
    guide = File.read(File.join(ROOT, "_projects/systems/ocs-in-a-kit/pages/business-consulting.md"), encoding: "UTF-8")

    assert_match %r{^permalink: /capstone/ocs-in-a-kit/business-path/$}, guide
    assert_equal ["1–4", "5–8", "9–12", "13–16"], guide.scan(/^\| \*\*Weeks ([\d–]+):/).flatten
    assert_includes guide, "Operate independently"
    assert_includes guide, "https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits"
  end

  def test_ocs_kit_guide_links_work_under_a_baseurl
    ["", "/preview"].each do |baseurl|
      page = render(build_site(baseurl), "_projects/systems/capstone/posts/OCS-in-a-Kit/2026-10-27-ocs-in-a-kit-capstone.md")
      assert page.at_css(%(#business-comparison a[href="#{baseurl}/capstone/ocs-in-a-kit/business-path/"]))
      assert page.at_css(%(#how-its-built a[href="#{baseurl}/systems/ocs-in-a-kit/architecture/"]))
      assert page.at_css(%(#how-its-built a[href="#{baseurl}/capstone/ocs-in-a-kit/construction/"]))
      assert page.at_css(%(#install a[href="#{baseurl}/capstone/ocs-in-a-kit/construction/#organization-setup-and-seo"]))
      assert page.at_css('#future a[href="https://github.com/Open-Coding-Society/pages/blob/main/_projects/systems/ocs-in-a-kit/README.md"]')

      assert_includes page.at_css("#who").text, "Selected account features use Flask; Spring is disabled"
      assert_includes page.at_css("#who").text, "Business uses Flask and Spring"
      assert_includes page.at_css("#considerations").text, "person opens and reviews a PR"
      assert_includes page.at_css("#progress").text, "Education remains deferred"
    end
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

  def test_the_ocs_vr_progress_page_leads_to_the_ocs_vr_page_without_a_sign_in
    site = build_site("/preview")
    path = "_projects/systems/capstone/posts/2026-2027/2026-12-03-ocsvr-progress.md"
    assert_equal "/capstone/ocsvr/progress/", SafeYAML.load(File.read(File.join(ROOT, path)).split("---", 3)[1])["permalink"]
    html = render(site, path)
    assert_empty html.css("form, input, script")
    assert_equal ["/preview/vrexperience/"], html.css("a").map { |link| link["href"] }
  end

  def test_internal_capstones_show_shared_sections_before_project_details
    projects = {
      "2026-2027/2026-08-27-communication-system-capstone.md" => "https://github.com/orgs/UGRC-CSA/projects/1",
      "2026-2027/2026-08-31-submissions-capstone.md" => "https://github.com/orgs/AAApages/projects/2/views/1",
      "2026-2027/2026-08-28-toolchain-trail.md" => "https://github.com/orgs/the7blueprints/projects/3/views/1",
      "2026-2027/2026-11-17-ocsvr-capstone.md" => "https://github.com/orgs/Open-Coding-Society/projects/8/views/1",
      "Intelligence/2026-08-31-ocs-intelligence-capstone.md" => "https://github.com/Open-Coding-Society/OCS-Intelligence/issues",
      "Presence/2026-09-12-presence-system-capstone.md" => "https://github.com/vibha1019/crowpi-attendance/issues",
      "OCS-in-a-Kit/2026-10-27-ocs-in-a-kit-capstone.md" => "https://github.com/orgs/CSA-Admin-OCS/projects/17"
    }
    site = build_site("/preview")
    projects.each do |path, board_url|
      source = "_projects/systems/capstone/posts/#{path}"
      assert_equal "post", SafeYAML.load(File.read(File.join(ROOT, source)).split("---", 3)[1])["layout"], path
      html = render(site, source)
      assert_equal board_url, html.at_css("[data-ocs-kanban]")["data-board-url"], path
      assert_equal 1, html.css("[data-ocs-kanban]").size, path
      if path.include?("communication-system")
        board = html.at_css("[data-ocs-kanban]")
        assert_equal "Team", board["data-filter"]
        columns = JSON.parse(board.at_css('script[data-hook="columns"]').text)
        assert columns.any? { |column| column["status"] == "Team Map" && column["hidden"] }
      end
      selectors = ["#project-research", "#team-calendar-title", "#team-chat-title",
                   "#team-roles-title", "#project-board", "#project-details"]
      ordered = html.css(selectors.join(", ")).map { |node| "##{node['id']}" }
      assert_equal selectors, ordered, path
      assert html.at_css("#project-details").next_element, "#{path}: missing project details"
      html.css('nav[aria-label="Project sections"] a').each do |link|
        assert html.at_css(link["href"]), "#{path}: missing #{link['href']}"
      end
      refute html.at_css("#project-board").ancestors.any? { |node|
        node["class"].to_s.split.any? { |name| name.end_with?("-infograph") }
      }, path
    end

    site.config["spring"] = false
    html = render(site, "_projects/systems/capstone/posts/2026-2027/2026-08-27-communication-system-capstone.md")
    assert_nil html.at_css('nav[aria-label="Project sections"] a[href="#team-calendar-title"]')
    assert_nil html.at_css('nav[aria-label="Project sections"] a[href="#team-chat-title"]')
    assert html.at_css("#team-roles-title")
  end

  def test_intelligence_phase_menu_precedes_the_team_calendar
    site = build_site("/preview")
    path = "_projects/systems/capstone/posts/Intelligence/2026-08-31-ocs-intelligence-capstone.md"
    html = render(site, path)
    menu = html.at_css('nav[aria-label="OCS Intelligence LLM implementation phases"]')
    calendar = html.at_css("#team-calendar-title")
    refute_nil menu
    refute_nil calendar
    nodes = html.css("*")
    assert_operator nodes.index(menu), :<, nodes.index(calendar)
    expected = ["/preview/capstone/ocs-intelligence/"] +
      site.data.fetch("projects").fetch("capstone").fetch("ocs_intelligence_infograph").fetch("stages")
        .map { |stage| "/preview/capstone/ocs-intelligence/#{stage.fetch('slug')}/" }
    assert_equal expected, menu.css("a").map { |link| link["href"] }
    assert_equal expected.first, menu.at_css('a[aria-current="page"]')["href"]
    refute html.at_css("[data-team-chat]").ancestors.any? { |node|
      node["class"].to_s.split.include?("ocs-intelligence-infograph")
    }
  end

  def test_client_capstones_show_collaboration_before_their_board
    projects = {
      "2026-11-12-xrcare.md" => ["XRCare", "[data-ocs-kanban]"],
      "2026-09-11-pnec-capstone.md" => ["PNEC", "[data-ocs-kanban]"],
      "2026-09-08-sfi-foundation-2026-capstone.md" => ["SFI Foundation", "[data-ocs-kanban]"],
      "2026-09-10-friends-of-poway-library-2026-capstone.md" => ["FOPL", ".ocs__kanban-board"],
      "2026-12-12-qikr-capstone.md" => ["Qikr", nil],
      "2026-09-08-oncologysesh-capstone.md" => ["Oncology Sesh", "[data-ocs-kanban]"],
      "2026-09-08-ncsncf-capstone.md" => ["NCSNCF", "[data-ocs-kanban]"],
      "2026-09-03-uesl-accessible-game-maker.md" => ["UESL Game Maker", "[data-ocs-kanban]"],
      "2026-09-10-pvo-2026-capstone.md" => ["PVO", "[data-ocs-kanban]"],
      "2026-09-11-shoreline-volunteer-capstone.md" => ["Shoreline", "[data-ocs-kanban]"],
      "2026-09-09-goodbrain.md" => ["My Good Brain", "[data-ocs-kanban]"],
      "2026-12-12-micropure-genomics.md" => ["MicroPure Genomics", nil],
      "2026-11-27-odin-capstone.md" => ["OCS VR", "[data-ocs-kanban]"],
      "2026-09-08-safe-passage-heals-v2.md" => ["Safe Passage Heals", "[data-sph-board]"]
    }
    site = build_site("")
    projects.each do |path, (group, board_selector)|
      html = render(site, "_projects/systems/capstone/posts/2026-2027/#{path}")
      assert_equal group, html.at_css("[data-team-chat]")["data-team-group"], path
      selectors = ["#team-calendar-title", "#team-chat-title", "#team-roles-title"]
      ordered = html.css(selectors.join(", ")).map { |node| "##{node['id']}" }
      assert_equal selectors, ordered, path
      next unless board_selector

      board = html.at_css(board_selector)
      refute_nil board, "#{path}: missing project board"
      nodes = html.css("*")
      assert_operator nodes.index(html.at_css("#team-roles-title")), :<, nodes.index(board), path
    end
    safe_passage = render(site, "_projects/systems/capstone/posts/2026-2027/2026-09-08-safe-passage-heals-v2.md")
    assert_includes safe_passage.at_css("#team-roles-title").parent.text, "Leadership has not been listed."
  end

  def test_sfi_lists_each_owners_cpt_plan_with_shared_requirements
    html = render(build_site(""), "_projects/systems/capstone/posts/2026-2027/2026-09-08-sfi-foundation-2026-capstone.md")
    owners = {
      "Jupiterian" => [54, "updateRecentPages(history, pageNumber, maxPages)"],
      "Droidsector23" => [55, "retrieve_sources(chunks, question, limit)"],
      "ruhaanb622" => [56, "find_matching_specs(records, query, category)"],
      "DrDeyar" => [57, "build_review_queue(records, requested_status)"]
    }
    cards = html.css("[data-sfi-cpt-member]")
    assert_equal owners.keys, cards.map { |card| card["data-sfi-cpt-member"] }
    cards.each do |card|
      issue, procedure = owners.fetch(card["data-sfi-cpt-member"])
      assert card.at_css(%(a[href="https://github.com/SFI-Foundation/Frontend/issues/#{issue}"])), issue.to_s
      assert_equal procedure, card.at_css("code").text
      assert_equal 9, card.css("details")[0].css("tbody tr").size
      refute_empty card.css(".ocs__checklist li")
    end
    jumps = html.css("[data-sfi-cpt-roles] a").map { |link| link["href"] }
    assert_equal cards.map { |card| "##{card['id']}" }, jumps
    assert_equal 6, html.css("caption").find { |caption| caption.text.include?("Part 2 grading") }
      .parent.css("tbody tr").size
    # Escaped data stays text: the route placeholder must not become a tag.
    assert_includes html.text, "GET /api/sfi/specs/<id>/pdf"
  end

  def test_ocs_vr_workstreams_use_their_groups_and_link_to_one_another
    paths = {
      "2026-11-17-ocsvr-capstone.md" => "OCS VR",
      "2026-11-27-odin-capstone.md" => "OCS VR",
      "2026-12-12-qikr-capstone.md" => "Qikr"
    }
    site = build_site("/preview")
    pages = paths.map do |path, group|
      html = render(site, "_projects/systems/capstone/posts/2026-2027/#{path}")
      assert_equal group, html.at_css("[data-team-chat]")["data-team-group"], path
      assert html.at_css("[data-team-calendar]"), path
      links = html.css('nav[aria-label="OCS VR workstreams"] a').map { |link| link["href"] }
      assert_equal %w[/preview/capstone/ocsvr/ /preview/capstone/odin/ /preview/capstone/vr-team-1/], links, path
      assert_includes html.text, "Qikr has its own Messages group and calendar events."
      html
    end
    odin = pages[1]
    assert odin.at_css('a[href="https://odin-diagnostics.com/"]')
    assert odin.at_css('a[href="https://open-coding-society.github.io/ODIN_Frontend/"]')
    assert_includes odin.text, "scope and arrangements are not yet finalized"
    assert_includes odin.text, "consent and privacy protections"
    assert_includes odin.text, "investigational"
    assert pages[2].at_css('a[href="https://www.qikr.ai/"]')
    assert_includes pages[2].text, "scope are still being discussed"
  end

  def test_project_group_pages_each_mount_collaboration_once
    with_groups = POSTS.select { |_, text| text.match?(/^\s+team_group:/) }
    refute_empty with_groups
    site = build_site("")
    with_groups.each do |path, text|
      includes = text.scan(/\{% include projects\/capstone\/(?:capstone-team-chat|internal-project)\.html\b/).size
      assert_equal 1, includes, path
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
