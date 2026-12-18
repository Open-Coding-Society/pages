require "minitest/autorun"
require "jekyll"
require "json"
require "nokogiri"
require "tmpdir"
require "fileutils"

# The /calls/ page from its source, rendered by Jekyll's Liquid in strict mode for each way
# _config.yml can set it. The scripts load only when the site runs Spring and calls.enabled is
# true; otherwise the page says calls are off and loads nothing. The strings handed to
# CallPage are data/calls.yml are unchanged.
class CallsPageTest < Minitest::Test
  ROOT = File.expand_path("../../../..", __dir__)
  PROJECT = File.expand_path("..", __dir__)
  PAGE = File.join(PROJECT, "pages/calls.md")
  DM = "_projects/systems/messages/pages/dm.md".freeze
  STRINGS = SafeYAML.load_file(File.join(PROJECT, "data/calls.yml"))
  IN_CALL = SafeYAML.load_file(File.join(PROJECT, "data/in_call.yml"))
  CODE_TOGETHER = SafeYAML.load_file(File.join(PROJECT, "data/code_together.yml"))
  KANBAN = SafeYAML.load_file(File.join(ROOT, "_data/kanban.yml"))
  SCRIPTS = %w[
    /preview/assets/js/api/config.js
    /preview/assets/js/chat/rich-text.js
    /preview/assets/js/projects/messages/conversation-embed.js
    /preview/assets/js/projects/calls/call-page.js
    /preview/assets/js/motion/index.js
  ].freeze
  KINDS = %w[call_panels person_actions person_badges calls_home reasons].freeze
  REASONS = Dir[File.join(PROJECT, "data/reasons/*.yml")].to_h { |file| [File.basename(file, ".yml"), SafeYAML.load_file(file)] }

  def body(text = File.read(PAGE))
    text.split(/^---\s*$/, 3).last
  end

  def front_matter(text = File.read(PAGE))
    SafeYAML.load(text.split(/^---\s*$/, 3)[1])
  end

  def render(config, text = File.read(PAGE), extra_systems = {})
    Dir.mktmpdir("calls-page-") do |source|
      site = Jekyll::Site.new(Jekyll.configuration({
        "source" => source, "destination" => File.join(source, "_site"), "config" => [], "plugins_dir" => [],
        "quiet" => true, "baseurl" => "/preview", "liquid" => { "error_mode" => "strict" }
      }.merge(config)))
      FileUtils.mkdir_p(File.join(source, "_includes/projects/calls"))
      FileUtils.cp(File.join(PROJECT, "_includes/registry.html"), File.join(source, "_includes/projects/calls/registry.html"))
      %w[ocs_kanban_board.html ocs_kanban_board_data.html].each { |name| FileUtils.cp(File.join(ROOT, "_includes", name), File.join(source, "_includes", name)) }
      site.data = { "kanban" => KANBAN, "projects" => { "calls" => { "calls" => STRINGS, "in_call" => IN_CALL, "code_together" => CODE_TOGETHER, "reasons" => REASONS } }.merge(extra_systems) }
      payload = site.site_payload
      payload["page"] = front_matter(text)
      Liquid::Template.parse(body(text), error_mode: :strict).render!(payload, registers: { site: site, page: front_matter(text) })
    end
  end

  # The page's module script (the Board panel's Kanban defaults are a JSON script after it).
  def scripts(html)
    Nokogiri::HTML.fragment(html).css("script[type=module]")
  end

  def test_the_page_keeps_its_address_and_stays_out_of_search
    assert_equal "/calls/", front_matter["permalink"]
    assert_equal true, front_matter["search_exclude"]
    assert_equal true, front_matter["full_width"]
  end

  def test_calls_on_with_spring_loads_the_page_scripts_once
    [{ "calls" => { "enabled" => true } }, { "calls" => { "enabled" => true }, "spring" => true }].each do |config|
      html = render(config)
      script = scripts(html)
      assert_equal 1, script.size, config.inspect
      assert_equal "module", script.first["type"]
      SCRIPTS.each { |path| assert_includes script.first.text, "'#{path}'", "#{config.inspect}: #{path}" }
      assert_includes script.first.text, "CallPage.start("
      fragment = Nokogiri::HTML.fragment(html)
      assert_equal STRINGS["text"]["loading"], fragment.at_css("#callPage .ocs__callout").text
    end
  end

  def test_the_strings_reach_the_page_unchanged
    script = scripts(render("calls" => { "enabled" => true })).first.text
    json = script[/strings: (\{.*\}),\n/, 1]
    refute_nil json, "the strings line is in the script"
    assert_equal STRINGS, JSON.parse(json)
  end

  def test_calls_off_or_flask_only_says_so_and_loads_nothing
    [
      {},
      { "calls" => { "enabled" => false } },
      { "calls" => {} },
      { "calls" => { "enabled" => "true" } },
      { "calls" => { "enabled" => true }, "spring" => false },
      { "spring" => false },
    ].each do |config|
      html = render(config)
      assert_empty Nokogiri::HTML.fragment(html).css("script"), config.inspect
      callouts = Nokogiri::HTML.fragment(html).css("#callPage .ocs__callout").map(&:text)
      assert_equal [STRINGS["text"]["turned_off"]], callouts, config.inspect
    end
  end

  def test_every_state_is_the_grammars_press_scope_with_an_h2_title_and_no_h1
    [{ "calls" => { "enabled" => true } }, {}, { "spring" => false }].each do |config|
      fragment = Nokogiri::HTML.fragment(render(config))
      page = fragment.at_css("#callPage")
      assert_equal "page", page["data-call"], config.inspect
      assert_equal STRINGS["text"]["page_title"], page.at_css("h2.ocs__section-title.ocs__section-title--page")&.text, config.inspect
      assert_nil fragment.at_css("h1"), "#{config.inspect}: a site-wide Calendar rule hides h1s"
    end
  end

  def test_calls_on_has_the_toasts_region_with_both_lists_and_its_words
    region = Nokogiri::HTML.fragment(render("calls" => { "enabled" => true })).at_css("section.ocs__toasts")
    refute_nil region
    assert_equal "manual", region["popover"]
    assert_equal STRINGS["text"]["toasts"], region["aria-label"]
    assert_equal STRINGS["text"]["dismiss"], region["data-dismiss-label"]
    assert_equal %w[status alert], region.css("ol").map { |list| list["role"] }
    assert_nil Nokogiri::HTML.fragment(render({})).at_css("section.ocs__toasts"), "calls off: no toasts"
  end

  def test_the_page_hands_every_registry_and_the_motion_kit_to_call_page
    script = scripts(render("calls" => { "enabled" => true })).first.text
    assert_includes script, "import * as motion from '/preview/assets/js/motion/index.js';"
    assert_match(/^\s+motion,$/, script)
    KINDS.each do |kind|
      json = script[/^\s+#{kind}: (\[.*\]),$/, 1]
      refute_nil json, "the #{kind} registry is handed in"
      JSON.parse(json).each { |item| assert_equal "calls", item["system"] }
    end
    reasons = JSON.parse(script[/^\s+reasons: (\[.*\]),$/, 1]).map { |item| item["id"] }
    assert_equal REASONS.keys.sort, reasons.sort
  end

  # A saved notes record's line in the chat beside the call ([[notes|<id>]] <title>, which Spring writes)
  # links to its record: the page registers the kind with Messages' RecordMarkers, with in_call.yml's
  # words, before CallPage starts and mounts the chat.
  def test_the_page_registers_the_notes_line_before_the_call_page_starts
    script = scripts(render("calls" => { "enabled" => true })).first.text
    assert_includes script, "import { CallNotesLine } from '/preview/assets/js/projects/calls/call-notes-line.js';"
    register = script.index("CallNotesLine.register(RecordMarkers, { baseurl, label: #{IN_CALL['notes_line']['label'].to_json} });")
    refute_nil register, "the notes line is registered with the in-call words"
    assert_operator register, :<, script.index("CallPage.start(")
  end

  # A walkthrough's review note in the chat beside the call ([[review|<the line on GitHub>]] <note>, which
  # Spring writes) reads "Note on <file> line <n>": the page registers the kind with code_together.yml's
  # words before CallPage starts and mounts the chat.
  def test_the_page_registers_the_review_line_before_the_call_page_starts
    script = scripts(render("calls" => { "enabled" => true })).first.text
    assert_includes script, "import { CallReviewLine } from '/preview/assets/js/projects/calls/call-review-line.js';"
    register = script.index("CallReviewLine.register(RecordMarkers, #{CODE_TOGETHER['review_line'].to_json});")
    refute_nil register, "the review line is registered with code together's words"
    assert_operator register, :<, script.index("CallPage.start(")
  end

  # Jekyll reads data as YAML 1.1, where a bare on, off, yes or no key is a boolean: a module that looks up its
  # "on" words would get nothing, and CallReviewLine.register throws, so the call page never starts. Such a key
  # is quoted ('on':).
  def test_every_key_in_the_calls_data_reads_as_a_word
    Dir[File.join(PROJECT, "data/**/*.yml")].sort.each do |file|
      keys = []
      walk = lambda do |node|
        case node
        when Hash then node.each { |key, value| keys << key if [true, false, nil].include?(key); walk.call(value) }
        when Array then node.each { |value| walk.call(value) }
        end
      end
      walk.call(SafeYAML.load_file(file))
      assert_empty keys, "#{file.delete_prefix("#{ROOT}/")} has keys Jekyll reads as true, false or nil"
    end
    assert_equal "Note on {path} line {line}", CODE_TOGETHER.dig("review_line", "on")
  end

  # The Board panel draws a team's board with Kanban's own module (createKanbanSection), from Kanban's
  # empty board and its defaults on the page. With calls off neither is there.
  def test_the_board_template_and_defaults_come_only_with_calls
    fragment = Nokogiri::HTML.fragment(render("calls" => { "enabled" => true }))
    template = fragment.at_css('template[data-ocs-template="kanban"]')
    refute_nil template, "Kanban's empty board"
    assert_includes template.inner_html, "data-ocs-kanban"
    defaults = fragment.at_css("script#ocs-kanban-defaults")
    refute_nil defaults, "Kanban's defaults"
    assert_equal KANBAN, JSON.parse(defaults.text)
    [{}, { "calls" => { "enabled" => true }, "spring" => false }].each do |config|
      html = render(config)
      refute_includes html, "data-ocs-template", config.inspect
      refute_includes html, "ocs-kanban-defaults", config.inspect
    end
  end

  def test_team_and_upcoming_urls_come_only_when_capstone_and_events_are_built
    without = scripts(render("calls" => { "enabled" => true })).first.text
    assert_includes without, "teamsUrl: null,"
    assert_includes without, "upcomingUrl: null,"
    built = { "capstone" => { "capstone_registry" => {} }, "events" => { "event_registry" => {} } }
    with = scripts(render({ "calls" => { "enabled" => true } }, File.read(PAGE), built)).first.text
    assert_includes with, "teamsUrl: '/preview/capstone/teams.json',"
    assert_includes with, "upcomingUrl: '/preview/events/upcoming.json',"
  end

  # With calls off (or on a Flask-only site) /dm carries nothing of the calls hook: no Call
  # link, no call notice, no CallEntry import and no `calls:` handed to startMessagesPage.
  # (This compared /dm byte for byte with the commit before the hook, which broke on every
  # later change to the Messages page; what it guarded is this.)
  def test_dm_with_calls_off_has_no_trace_of_calls
    dm = File.read(File.join(ROOT, DM))
    [{}, { "calls" => { "enabled" => false } }, { "calls" => { "enabled" => true }, "spring" => false }].each do |config|
      html = render(config, dm)
      fragment = Nokogiri::HTML.fragment(html)
      assert_nil fragment.at_css("#messagesCall"), config.inspect
      assert_nil fragment.at_css("#messagesCallNotice"), config.inspect
      script = fragment.css("script[type=module]").last.text
      refute_includes script, "CallEntry", config.inspect
      assert_includes script, "startMessagesPage({ config: { javaURI, javaWebSocketURI, pythonURI, fetchOptions }, richText, push });", config.inspect
      refute_includes html, "/calls/", config.inspect
    end
  end

  def test_dm_with_calls_on_hands_call_entry_the_calls_strings
    html = render({ "calls" => { "enabled" => true } }, File.read(File.join(ROOT, DM)))
    fragment = Nokogiri::HTML.fragment(html)
    assert fragment.at_css("a#messagesCall.dm__action.hidden")
    assert fragment.at_css("p#messagesCallNotice.dm__notice")
    script = fragment.css("script[type=module]").last.text
    assert_includes script, "import { CallEntry } from '/preview/assets/js/projects/calls/call-entry.js';"
    call = script[/calls: new CallEntry\(\{ javaURI, fetchOptions, baseurl: "\/preview", text: (\{.*\}) \}\) \}\);/, 1]
    refute_nil call, "startMessagesPage gets a CallEntry"
    assert_equal STRINGS["text"], JSON.parse(call)
    assert_includes script, "import { CallNotesLine } from '/preview/assets/js/projects/calls/call-notes-line.js';"
    register = script.index("CallNotesLine.register(RecordMarkers, { baseurl: \"/preview\", label: #{IN_CALL['notes_line']['label'].to_json} });")
    refute_nil register, "/dm registers the notes line with the in-call words"
    assert_operator register, :<, script.index("startMessagesPage(")
    assert_includes script, "import { CallReviewLine } from '/preview/assets/js/projects/calls/call-review-line.js';"
    review = script.index("CallReviewLine.register(RecordMarkers, #{CODE_TOGETHER['review_line'].to_json});")
    refute_nil review, "/dm registers a walkthrough's review note with code together's words"
    assert_operator review, :<, script.index("startMessagesPage(")
  end
end

