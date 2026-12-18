require "minitest/autorun"
require "jekyll"
require "json"
require "nokogiri"
require "tmpdir"
require "fileutils"

# The pages people outside the class use, and the quiz's pages, from their sources, rendered by
# Jekyll's Liquid in strict mode for each way _config.yml can set them. Each keeps its address, stays
# out of search, has an h2 title and no h1 (a site-wide Calendar rule hides h1s), and loads its one
# module script only when the site runs Spring and calls.enabled is true; otherwise it says calls are
# off and loads nothing, so a Flask-only site makes no Spring request. No page carries a style
# attribute: the ocs__ grammar draws them all.
class GuestPagesTest < Minitest::Test
  PROJECT = File.expand_path("..", __dir__)
  CALLS = SafeYAML.load_file(File.join(PROJECT, "data/calls.yml"))
  GUESTS = SafeYAML.load_file(File.join(PROJECT, "data/guests.yml"))
  QUIZ = SafeYAML.load_file(File.join(PROJECT, "data/quiz.yml"))
  PAGES = {
    "guest" => {
      permalink: "/calls/guest/", layout: "projects/calls/screen", start: "GuestPage.start(", module: "guest-page.js",
      title: "guest-title", main: "ocs__container ocs__stack", words: GUESTS, socket: true,
    },
    "watch" => {
      permalink: "/calls/watch/", layout: "projects/calls/screen", start: "WatchPage.start(", module: "watch-page.js",
      title: "watch-title", main: "ocs__container ocs__stack", words: GUESTS, socket: false,
    },
    "play" => {
      permalink: "/calls/play/", layout: "projects/calls/screen", start: "PlayPage.start(", module: "play-page.js",
      title: "play-title", main: "ocs__container ocs__stack", words: QUIZ, socket: false,
    },
    "quiz-sets" => {
      permalink: "/calls/quiz-sets/", layout: "opencs", start: "QuizSetsPage.start(", module: "quiz-sets.js",
      title: "quiz-sets-title", main: nil, words: QUIZ, socket: false,
    },
    "cards" => {
      permalink: "/calls/cards/", layout: "opencs", start: "AnswerCardsPage.start(", module: "answer-cards.js",
      title: "cards-title", main: nil, words: QUIZ, socket: false,
    },
    # The print view draws the cards from the address alone: no glossary, registry or motion kit.
    "cards-print" => {
      permalink: "/calls/cards/print/", layout: "projects/calls/screen", start: "AnswerCardSheet.start(", module: "answer-card-sheet.js",
      title: "cards-print-title", main: "ocs__container ocs__stack", words: QUIZ, socket: false, kit: false,
    },
  }.freeze
  ON = [{ "calls" => { "enabled" => true } }, { "calls" => { "enabled" => true }, "spring" => true }].freeze
  OFF = [{}, { "calls" => { "enabled" => false } }, { "calls" => { "enabled" => "true" } }, { "calls" => { "enabled" => true }, "spring" => false }, { "spring" => false }].freeze

  def source(name)
    File.read(File.join(PROJECT, "pages/#{name}.md"))
  end

  def front_matter(text)
    SafeYAML.load(text.split(/^---\s*$/, 3)[1])
  end

  def render(name, config)
    text = source(name)
    Dir.mktmpdir("guest-pages-") do |dir|
      site = Jekyll::Site.new(Jekyll.configuration({
        "source" => dir, "destination" => File.join(dir, "_site"), "config" => [], "plugins_dir" => [],
        "quiet" => true, "baseurl" => "/preview", "title" => "Open Coding Society", "liquid" => { "error_mode" => "strict" }
      }.merge(config)))
      FileUtils.mkdir_p(File.join(dir, "_includes/projects/calls"))
      FileUtils.cp(File.join(PROJECT, "_includes/registry.html"), File.join(dir, "_includes/projects/calls/registry.html"))
      # The site's sidebar include, which the Calls pages with the opencs layout show beside them.
      FileUtils.mkdir_p(File.join(dir, "_includes/projects/calls"))
      File.write(File.join(dir, "_includes/projects/calls/calls-menu.html"), "<ul></ul>")
      reasons = Dir[File.join(PROJECT, "data/reasons/*.yml")].to_h { |file| [File.basename(file, ".yml"), SafeYAML.load_file(file)] }
      site.data = { "projects" => { "calls" => { "calls" => CALLS, "guests" => GUESTS, "quiz" => QUIZ, "reasons" => reasons } } }
      payload = site.site_payload
      payload["page"] = front_matter(text)
      Liquid::Template.parse(text.split(/^---\s*$/, 3).last, error_mode: :strict).render!(payload, registers: { site: site, page: front_matter(text) })
    end
  end

  def test_each_page_keeps_its_address_and_layout_and_stays_out_of_search
    PAGES.each do |name, page|
      matter = front_matter(source(name))
      assert_equal page[:permalink], matter["permalink"], name
      assert_equal page[:layout], matter["layout"], name
      assert_equal true, matter["search_exclude"], name
    end
  end

  def test_calls_on_with_spring_loads_one_module_script_with_its_words
    PAGES.each do |name, page|
      ON.each do |config|
        scripts = Nokogiri::HTML.fragment(render(name, config)).css("script")
        assert_equal 1, scripts.size, "#{name} #{config.inspect}"
        script = scripts.first
        assert_equal "module", script["type"]
        assert_includes script.text, "'/preview/assets/js/projects/calls/#{page[:module]}'", name
        assert_includes script.text, "'/preview/assets/js/api/config.js'", name
        assert_includes script.text, page[:start], name
        assert_equal page[:words], JSON.parse(script.text[/words: (\{.*\}),\n/, 1]), "#{name}: its words reach the page unchanged"
        if page.fetch(:kit, true)
          assert_includes script.text, "'/preview/assets/js/motion/index.js'", name
          assert_equal CALLS, JSON.parse(script.text[/strings: (\{.*\}),\n/, 1]), "#{name}: the glossary reaches the page unchanged"
          reasons = JSON.parse(script.text[/reasons: (\[.*\]) \}/, 1])
          assert_includes reasons.map { |item| item["id"] }, "WAITING_FOR_SUPERVISOR", name
        else
          refute_includes script.text, "motion/index.js", "#{name} has nothing that moves"
        end
        if page[:socket]
          assert_includes script.text, "'/preview/assets/js/projects/messages/chat-socket.js'", "#{name}: a mesh call's messages come over Messages' socket"
        else
          refute_includes script.text, "chat-socket.js", "#{name} joins no call, so it needs no socket"
        end
      end
    end
  end

  def test_calls_off_or_flask_only_says_so_and_loads_nothing
    PAGES.each_key do |name|
      OFF.each do |config|
        html = render(name, config)
        assert_empty Nokogiri::HTML.fragment(html).css("script"), "#{name} #{config.inspect}"
        assert_includes html, CALLS["text"]["turned_off"], "#{name} #{config.inspect}"
        refute_includes html, "/api/calls", name
      end
    end
  end

  def test_every_state_has_an_h2_title_no_h1_and_no_style_attribute
    PAGES.each do |name, page|
      (ON + OFF).each do |config|
        fragment = Nokogiri::HTML.fragment(render(name, config))
        assert_nil fragment.at_css("h1"), "#{name} #{config.inspect}: a site-wide Calendar rule hides h1s"
        refute_nil fragment.at_css("h2##{page[:title]}"), "#{name} #{config.inspect}"
        assert_empty fragment.css("[style]"), "#{name} #{config.inspect}"
        if page[:main]
          main = fragment.at_css("main")
          assert_equal page[:main], main["class"], name
          assert_equal page[:title], main["aria-labelledby"], name
        else
          assert_nil fragment.at_css("main"), "#{name}: its layout has the page's main"
          refute_nil fragment.at_css("section[aria-labelledby='#{page[:title]}']"), name
        end
      end
    end
  end
end
