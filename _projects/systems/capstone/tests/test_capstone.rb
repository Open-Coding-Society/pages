require "minitest/autorun"
require "jekyll"
require "nokogiri"
require "sass"
require "tmpdir"
require_relative "../plugins/capstone"

class CapstoneTest < Minitest::Test
  Document = Struct.new(:data, :url, :relative_path, :content, keyword_init: true)
  Posts = Struct.new(:docs)
  Site = Struct.new(:posts, :pages, :data, keyword_init: true)

  def test_catalog_discovers_frontmatter_projects_and_sorts_by_year_then_title
    projects = [
      document("Older", "/older/", { "course" => "csp", "school_year" => "2025-2026" }),
      document("Zulu", "/zulu/", { "course" => "CSA", "school_year" => "2026-2027" }),
      document("Alpha", "/alpha/", { "course" => "CSH", "school_year" => "2026-2027" }),
      document("Draft", "/draft/", { "course" => "CSA" }, "lesson_status" => "draft"),
      document("Hidden", "/hidden/", { "course" => "CSA" }, "hide" => true)
    ]
    site = Site.new(posts: Posts.new(projects), pages: [], data: {})

    Capstone::Generator.new.generate(site)

    assert_equal %w[/alpha/ /zulu/ /older/], site.data["capstone_catalog"].map { |project| project["url"] }
    assert_equal %w[2026-2027 2025-2026], site.data["capstone_years"]
  end

  def test_catalog_uses_document_metadata_and_frontmatter_overrides
    project = document("Source title", "/source/", {
      "course" => "CSP",
      "school_year" => "2026-2027",
      "title" => "Display title",
      "team" => ["Ari", "Rin"],
      "links" => { "frontend" => "https://github.com/example/frontend" }
    }, "description" => "Source description")
    site = Site.new(posts: Posts.new([project]), pages: [], data: {})

    result = Capstone.catalog(site).first

    assert_equal "Display title", result["title"]
    assert_equal "Source description", result["description"]
    assert_equal %w[Ari Rin], result["team"]
    assert_equal [{ "label" => "Frontend repository", "url" => "https://github.com/example/frontend" }], result["links"]
  end

  def test_invalid_project_metadata_fails_with_source_context
    project = document("Bad", "/bad/", { "course" => "XYZ" })
    site = Site.new(posts: Posts.new([project]), pages: [], data: {})

    error = assert_raises(Jekyll::Errors::FatalException) { Capstone.catalog(site) }

    assert_includes error.message, "_posts/capstone/bad.md"
    assert_includes error.message, "capstone_project.course"
  end

  def test_team_group_must_be_a_group_name
    named = document("Named", "/named/", { "course" => "CSP", "team_group" => "OCS Communication Systems" })
    assert_equal ["/named/"], Capstone.catalog(Site.new(posts: Posts.new([named]), pages: [], data: {})).map { |p| p["url"] }

    [["Team A", "Team B"], "   ", 42, "CSP", " csa "].each do |value|
      bad = document("Bad", "/bad/", { "course" => "CSP", "team_group" => value })
      error = assert_raises(Jekyll::Errors::FatalException) do
        Capstone.catalog(Site.new(posts: Posts.new([bad]), pages: [], data: {}))
      end

      def test_project_leadership_fields_must_be_nonempty_text
        %w[product_owner scrum_master].each do |field|
          [[], " ", 42].each do |value|
            bad = document("Bad", "/bad/", { "course" => "CSP", field => value })
            error = assert_raises(Jekyll::Errors::FatalException) do
              Capstone.catalog(Site.new(posts: Posts.new([bad]), pages: [], data: {}))
            end
            assert_includes error.message, "capstone_project.#{field}"
          end
        end
      end
      assert_includes error.message, "capstone_project.team_group"
    end
  end

  # Spring's members routes refuse with these reasons (MentorRules); the panel needs words for each.
  def test_team_chat_texts_cover_every_reason_the_members_routes_send
    texts = YAML.load_file(File.expand_path("../data/team_chat.yml", __dir__))
    %w[mentor_team_too_small team_manages_mentors mentor_class_group mentor_cannot_manage failed].each do |reason|
      assert texts.dig("mentors", "reasons", reason).to_s.strip != "", "team_chat.yml mentors.reasons.#{reason}"
    end
    %w[title lead loading signIn unavailable notMember mentorWaiting notFound openInMessages].each do |key|
      assert texts[key].to_s.strip != "", "team_chat.yml #{key}"
    end
  end

  # The Call link and the calls system's script are on the page only when a team group, Spring and calls are.
  def test_team_chat_has_a_hidden_call_link_only_with_calls_on
    on = render_team_chat("calls" => { "enabled" => true })
    link = Nokogiri::HTML.fragment(on).at_css("a[data-team-call]")
    assert_equal "Call", link.text
    assert_includes link["class"].split, "hidden"
    assert_nil link["href"], "team-chat.js sets the address once it knows the person may join"
    assert_includes on, "from '/preview/assets/js/projects/calls/call-link.js'"
    assert_includes on, 'CallLink.forGroup(groupId, "/preview")'

    [{}, { "calls" => { "enabled" => false } }, { "calls" => { "enabled" => true }, "spring" => false }].each do |config|
      html = render_team_chat(config)
      refute_includes html, "data-team-call", config.inspect
      refute_includes html, "call-link.js", config.inspect
    end
    refute_includes render_team_chat({ "calls" => { "enabled" => true } }, "course" => "CSP"), "data-team-call"
  end

  def render_team_chat(config, project = { "team_group" => "OCS Comm and Cap" })
    systems = File.expand_path("../..", __dir__)
    source = File.read(File.join(systems, "capstone/_includes/capstone-team-chat.html"))
    Dir.mktmpdir("team-chat-") do |dir|
      site = Jekyll::Site.new(Jekyll.configuration({
        "source" => dir, "destination" => File.join(dir, "_site"), "config" => [], "plugins_dir" => [],
        "quiet" => true, "baseurl" => "/preview", "liquid" => { "error_mode" => "strict" }
      }.merge(config)))
      site.data = { "projects" => {
        "capstone" => { "team_chat" => YAML.load_file(File.join(systems, "capstone/data/team_chat.yml")) },
        "calls" => { "calls" => YAML.load_file(File.join(systems, "calls/data/calls.yml")) }
      } }
      page = { "capstone_project" => project }
      payload = site.site_payload
      payload["page"] = page
      payload["include"] = {}
      Liquid::Template.parse(source, error_mode: :strict).render!(payload, registers: { site: site, page: page })
    end
  end

  def test_duplicate_urls_are_rejected
    projects = [
      document("First", "/same/", { "course" => "CSA" }),
      document("Second", "/same/", { "course" => "CSP" })
    ]
    site = Site.new(posts: Posts.new(projects), pages: [], data: {})

    error = assert_raises(Jekyll::Errors::FatalException) { Capstone.catalog(site) }

    assert_includes error.message, "unique URLs"
  end

  def test_viewer_styles_apply_outside_the_directory
    source = File.read(File.expand_path("../../../../_sass/open-coding/elements/_viewer.scss", __dir__))
    css = Sass::Engine.new(source, syntax: :scss, load_paths: [File.expand_path("../../../../_sass", __dir__)]).render

    assert_match(/(?:^|\n)\.ocs__viewer \{[^}]*display: flex;/m, css)
    assert_match(/\.ocs__viewer\[hidden\] \{\s*display: none;/, css)
  end

  def test_infograph_code_in_key_points_and_tags_breaks_anywhere_but_their_words_do_not
    source = File.read(File.expand_path("../sass/infograph.scss", __dir__))
    rules = Sass::Engine.new(source, syntax: :scss).render.scan(/([^{}]+)\{([^{}]*)\}/)
      .map { |list, body| [list.split(",").map(&:strip), body] }
    wrap_anywhere = rules.select { |_, body| body.include?("overflow-wrap: anywhere") }.flat_map(&:first)
    can_shrink = rules.select { |_, body| body.include?("min-width: 0;") }.flat_map(&:first)

    assert_includes wrap_anywhere, '[class$="-infograph"] [class$="-keypoint"] code'
    assert_includes wrap_anywhere, '[class$="-infograph"] [class$="-tech-tag"] code'
    # Breaking every key point or tag anywhere would split ordinary words on every team's phone layout.
    assert_empty (wrap_anywhere + can_shrink).grep(/-keypoint|-tech-tag/).reject { |selector| selector.end_with?(" code") }
  end

  def test_infograph_leaves_a_phone_enough_width_for_whole_words
    source = File.read(File.expand_path("../sass/infograph.scss", __dir__))
    css = Sass::Engine.new(source, syntax: :scss).render
    phone = css.scan(/@media \(max-width: 768px\) \{(.*?\})\s*\}/m).flatten.join("\n")
    side_padding = lambda do |selector|
      # The last rule wins, and the phone rules come after the ones for every width.
      value = (css.sub(phone, "") + phone).scan(/([^{}]+)\{([^{}]*)\}/)
        .select { |list, _| list.split(",").map(&:strip).include?(selector) }
        .filter_map { |_, body| body[/(?<!-)padding: ([^;]+);/, 1] }.last.split
      (value[1] || value[0]).to_f * 16
    end
    text = '[class$="-infograph"] [class$="-content"]'
    sides = ['[class$="-infograph"]', '[class$="-infograph"] [class$="-card"]', text].sum { |selector| side_padding.call(selector) }

    # The site's own margins leave 326 of a 390px phone. Padding inside padding once left 114 of them for
    # text, so most words longer than ten letters broke in half.
    assert_operator 326 - 2 * sides, :>=, 250
  end

  def test_comms_key_points_and_tags_keep_long_names_in_code
    data = YAML.load_file(File.expand_path("../data/communication_system_infograph.yml", __dir__))
    texts = data.fetch("Topics").flat_map { |topic| topic.fetch("keyPoints", []) + topic.fetch("tech", []) }
    # The page's ordinary words are under 20 characters. Anything longer with no space is a path or a name:
    # outside <code> it can't wrap, and on a phone it runs out of the card and makes the page scroll sideways.
    long_runs = texts.flat_map { |text| text.gsub(%r{<code>.*?</code>}, " ").split(/\s+/) }.select { |word| word.length >= 20 }

    refute_empty texts
    assert_empty long_runs
  end

  def test_viewer_is_opted_in_for_catalog_projects_their_descendants_and_games
    project = document("Presence", "/capstone/presence/", { "course" => "CSH" })
    child = document("Phase", "/capstone/presence/phases/", nil)
    unrelated = document("Other", "/capstone/presence-other/", nil)
    game = document("Game", "/games/game/", nil, "game_directory" => true)
    game_child = document("Guide", "/games/game/guide/", nil)
    excluded = document("Excluded", "/games/excluded/", nil, "game_directory" => true, "exclude_from_games" => true)
    site = Site.new(posts: Posts.new([project, child, unrelated, game, game_child, excluded]), pages: [], data: {})

    Capstone::Generator.new.generate(site)

    [project, child, game, game_child].each do |entry|
      assert_equal "/assets/js/projects/capstone/viewer.js", entry.data.dig("page_viewer", "script")
    end
    [unrelated, excluded].each { |entry| refute entry.data.key?("page_viewer") }
  end

  def test_viewer_does_not_replace_another_applications_viewer
    project = document("Presence", "/capstone/presence/", { "course" => "CSH" }, "page_viewer" => { "label" => "Other" })
    site = Site.new(posts: Posts.new([project]), pages: [], data: {})

    error = assert_raises(Jekyll::Errors::FatalException) { Capstone::Generator.new.generate(site) }
    assert_includes error.message, "page_viewer is already assigned"
  end

  def test_the_ocs_vr_tools_keep_their_addresses_and_have_no_sign_in_form
    posts = File.expand_path("../posts/2026-2027", __dir__)
    { "2026-12-04-ocsvr-pc-builder.md" => ["/capstone/ocsvr/pc-builder/", "pc-form"],
      "2026-12-08-ocsvr-route-finder.md" => ["/capstone/ocsvr/route-finder/", "rf-form"] }.each do |name, (permalink, form)|
      text = File.read(File.join(posts, name))
      assert_equal permalink, SafeYAML.load(text.split("---", 3)[1])["permalink"]
      assert_includes text, %(id="#{form}")
      assert_includes text, "import { createVrBackend } from '{{site.baseurl}}/assets/js/projects/capstone/ocsvr-backend.js';"
      refute_match(/password|mountVrSignIn|OCS VR account/i, text)
    end
  end

  private

  def document(title, url, project, additional = {})
    Document.new(
      data: { "title" => title, "description" => additional["description"], "capstone_project" => project }
        .merge(additional),
      url: url,
      relative_path: "_posts/capstone/#{title.downcase}.md",
      content: ""
    )
  end
end
