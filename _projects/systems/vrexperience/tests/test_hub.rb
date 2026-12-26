require "minitest/autorun"
require "fileutils"
require "jekyll"
require "json"
require "nokogiri"
require "sass"
require "tmpdir"
require_relative "../../../../scripts/publish_project"

# The hub page (/vrexperience/) built by Jekyll from its sources, published the way distribution.json and the project
# Makefile publish them, with spring on and off and with a baseurl. It checks the page's data, its script's imports,
# that every adventure post is listed with its own date, and that nothing is left unpublished.
class VrExperiencePageTest < Minitest::Test
  ROOT = File.expand_path("../../../..", __dir__)
  PROJECT = File.expand_path("..", __dir__)
  BLOGS = File.join(ROOT, "_projects/systems/blogs/_includes")
  JSON_SCRIPTS = %w[vr-hub-words vr-hub-map vr-hub-adventures vr-hub-school].freeze
  MAP = File.join(PROJECT, "data/progress_map.yml")
  POSTS = File.join(PROJECT, "posts")
  MADE_UP = {
    "2026-12-20-first.md" => { "title" => "First </script><b>one", "date" => "2026-12-20 06:00:00 -0800", "vr_adventure" => true,
                               "description" => "A made up adventure.", "permalink" => "/vrexperience/adventures/first",
                               "mission_ids" => %w[a.one a.two], "unit4_topic" => "4.1",
                               "image" => "/images/first.jpg", "image_alt" => "A </script> \"cable\"" },
    "2026-12-21-second.md" => { "title" => "Second", "date" => "2026-12-21 06:00:00 -0800", "vr_adventure" => true,
                                "permalink" => "/vrexperience/adventures/second" },
    "2026-12-22-other.md" => { "title" => "Not an adventure", "date" => "2026-12-22 06:00:00 -0800", "permalink" => "/systems/x/" },
  }.freeze

  def copy(from, to)
    FileUtils.mkdir_p(File.dirname(to))
    FileUtils.cp(from, to)
  end

  def write(path, text)
    FileUtils.mkdir_p(File.dirname(path))
    File.write(path, text)
  end

  def real_posts
    Dir.glob(File.join(POSTS, "*.md")).to_h { |file| [File.basename(file), File.read(file)] }
  end

  def made_up_posts
    MADE_UP.transform_values { |front| "#{front.merge('layout' => 'post').to_yaml}---\nText.\n" }
  end

  # Builds a site holding only what this page uses and yields its folder and the page's HTML.
  def build(posts: made_up_posts, spring: true, baseurl: "/preview", map: true, school: nil)
    Dir.mktmpdir("vrexperience-page-") do |source|
      ProjectPublisher.files(PROJECT, source).each do |from, to|
        copy(from, to) unless (from == MAP && !map) || from.start_with?(POSTS)
      end
      write(File.join(source, "_data/school_calendar.yml"), school) if school
      posts.each { |name, text| write(File.join(source, "_posts/projects/vrexperience/posts", name), text) }
      %w[blog-catalog.html post_list_image_card.html].each { |name| copy(File.join(BLOGS, name), File.join(source, "_includes", name)) }
      write(File.join(source, "_layouts/opencs.html"), "<main>{{ content }}</main>")
      write(File.join(source, "_layouts/post.html"), "{{ content }}")
      # Absolute folders: run from the repository, Jekyll would otherwise read its real _layouts.
      site = Jekyll::Site.new(Jekyll.configuration(
        "source" => source, "destination" => File.join(source, "_site"), "config" => [], "plugins_dir" => [],
        "layouts_dir" => File.join(source, "_layouts"), "includes_dir" => File.join(source, "_includes"),
        "data_dir" => File.join(source, "_data"), "quiet" => true, "incremental" => false, "baseurl" => baseurl,
        "spring" => spring, "future" => true, "sass" => { "sass_dir" => File.join(source, "_sass") },
        "liquid" => { "error_mode" => "strict" }
      ))
      site.process
      yield File.join(source, "_site"), Nokogiri::HTML(File.read(File.join(source, "_site/vrexperience/index.html")))
    end
  end

  def json(page, id)
    JSON.parse(page.at_css("script##{id}").text)
  end

  def cards(page)
    page.css(".post-list > li").map do |card|
      { "url" => card.at_css("a.post-link")["href"], "title" => card.at_css("a.post-link").text.strip, "date" => card.at_css(".post-meta").text.strip }
    end
  end

  def test_the_page_data_parses_and_never_closes_its_script
    [true, false].each do |spring|
      build(spring: spring) do |_, page|
        JSON_SCRIPTS.each do |id|
          script = page.at_css("script##{id}")
          assert script, "#{id} is on the page"
          assert_equal "application/json", script["type"]
          refute_includes script.inner_html, "<", "#{id} escapes every <"
          JSON.parse(script.text)
        end
        assert_equal SafeYAML.load_file(File.join(PROJECT, "data/hub.yml")), json(page, "vr-hub-words")
        adventures = json(page, "vr-hub-adventures")
        assert_equal ["Second", "First </script><b>one"], adventures.map { |adventure| adventure["title"] }
        assert_equal [[], %w[a.one a.two]], adventures.map { |adventure| adventure["mission_ids"] }
        assert_equal [nil, "4.1"], adventures.map { |adventure| adventure["unit4_topic"] }
        assert_equal [nil, "/preview/images/first.jpg"], adventures.map { |adventure| adventure["image"] }
        assert_equal [nil, "A </script> \"cable\""], adventures.map { |adventure| adventure["image_alt"] }
      end
    end
  end

  def test_the_page_builds_with_and_without_the_progress_map
    build(map: false) { |_, page| assert_nil json(page, "vr-hub-map") }
    build { |_, page| assert_equal SafeYAML.load_file(MAP), json(page, "vr-hub-map") } if File.file?(MAP)
  end

  def test_the_school_weeks_are_on_the_page_and_a_site_without_them_builds
    build { |_, page| assert_nil json(page, "vr-hub-school") }
    build(school: "first_day: 2026-08-13\n") { |_, page| assert_nil json(page, "vr-hub-school") }
    school = File.read(File.join(ROOT, "_data/school_calendar.yml"))
    listed = SafeYAML.load(school).fetch("weeks").values.map { |week| week.slice("monday", "holidays", "skip_week") }
    build(school: school) { |_, page| assert_equal({ "weeks" => listed }, json(page, "vr-hub-school")) }
  end

  def test_every_adventure_is_a_card_with_its_own_date_and_the_address_the_data_has
    ["/preview", ""].each do |baseurl|
      build(baseurl: baseurl) do |site, page|
        assert_equal [
          { "url" => "#{baseurl}/vrexperience/adventures/second", "title" => "Second", "date" => "Dec 21, 2026" },
          { "url" => "#{baseurl}/vrexperience/adventures/first", "title" => "First </script><b>one", "date" => "Dec 20, 2026" },
        ], cards(page)
        assert_equal cards(page).map { |card| card["url"] }, json(page, "vr-hub-adventures").map { |adventure| adventure["url"] }
        assert File.file?(File.join(site, "vrexperience/adventures/first.html")), "the card leads to a page"
      end
    end
  end

  def test_the_adventures_can_be_read_without_javascript
    build do |_, page|
      hub = page.at_css("#vrHub")
      assert hub.at_css("noscript")
      assert_equal "OCS VR", hub.at_css("h1").text
      catalog = hub.at_css("#vrHubAdventures")
      assert_equal 2, catalog.css(".post-list > li").size
      assert_includes catalog.text, "Phones and Chromebooks can't run the game."
      assert_nil page.at_css('a[href*="/login"]'), "nobody is sent to the OCS sign-in"
    end
  end

  def test_how_to_play_is_folded_over_the_cards_and_the_sign_in_is_one_line
    words = SafeYAML.load_file(File.join(PROJECT, "data/hub.yml"))
    build do |_, page|
      catalog = page.at_css("#vrHubAdventures")
      how = catalog.at_css("details")
      assert_nil how["open"]
      assert_equal words.dig("how_to_play", "title"), how.at_css("summary").text
      assert_equal words.dig("how_to_play", "steps"), how.css("li").map(&:text)
      %w[old_button headset devices].filter_map { |name| words.dig("how_to_play", name) }.each { |text| assert_includes how.text, text }
      assert_equal "/preview#{words.dig('how_to_play', 'more', 'url')}", how.at_css("a")["href"]
      invite = catalog.at_css(".vr-hub__invite")
      assert_equal "Have a VR account? Sign in to see your missions.", invite.text
      assert_equal "#today", invite.at_css("a")["href"]
      order = catalog.css("h2, .vr-hub__invite, details, .post-list").map(&:name)
      assert_equal %w[h2 p details ul], order
    end
  end

  def test_a_shortened_address_leads_to_the_adventures
    build do |site, _page|
      short = Nokogiri::HTML(File.read(File.join(site, "vrexperience/adventures/index.html")))
      assert_equal "0; url=/preview/vrexperience/#adventures", short.at_css('meta[http-equiv="refresh"]')["content"]
      assert_equal "/preview/vrexperience/#adventures", short.at_css("a")["href"]
    end
  end

  def test_no_adventures_yet_is_said_in_our_own_words
    build(posts: {}) do |_, page|
      empty = SafeYAML.load_file(File.join(PROJECT, "data/hub.yml")).dig("adventures", "empty")
      assert_includes page.at_css("#vrHubAdventures").text, empty
      refute_includes page.text, "No documentation is available"
      assert_equal [], json(page, "vr-hub-adventures")
    end
  end

  def test_no_style_attributes
    build { |_, page| assert_empty page.css("[style], style") }
    Dir.glob(File.join(PROJECT, "js/*.js")).each do |file|
      refute_match(/\.style\b|innerHTML|insertAdjacentHTML/, File.read(file), File.basename(file))
    end
  end

  # [[address, [names]]] for each import() in the page's script.
  def page_imports(script)
    one = script.scan(/const \{([^}]*)\} = await import\('([^']+)'\)/).map { |names, url| [url, names] }
    many = script.scan(/const \[(.*?)\] = await Promise\.all\(\[(.*?)\]\);/m).flat_map do |names, urls|
      names = names.scan(/\{([^}]*)\}/).flatten
      urls = urls.scan(/import\('([^']+)'\)/).flatten
      assert_equal urls.size, names.size, "one set of names for each import"
      urls.zip(names)
    end
    (one + many).map { |url, names| [url, names.split(",").map { |name| name.split(":").first.strip }] }
  end

  def assert_exports(file, names, from)
    assert File.file?(file), "#{from} imports #{file}, which exists"
    source = File.read(file)
    names.each do |name|
      assert_match(/^export (?:async )?(?:function|class|const|let|var) #{Regexp.escape(name)}\b/, source, "#{File.basename(file)} exports #{name} for #{from}")
    end
  end

  def test_every_import_exists_and_exports_what_is_used
    ["/preview", ""].each do |baseurl|
      build(baseurl: baseurl) do |_, page|
        script = page.at_css('script[type="module"]').text
        refute_includes script, "../"
        imports = page_imports(script)
        assert_equal script.scan("import(").size, imports.size, "this test reads every import"
        assert_operator imports.size, :>=, 9
        imports.each do |url, names|
          path = url.delete_prefix(baseurl)
          file = path.sub(%r{\A/assets/js/projects/vrexperience/}, "#{PROJECT}/js/").sub(%r{\A/assets/}, "#{ROOT}/assets/")
          assert_exports(file, names, "the page")
        end
        assert_includes script, "address: '#{baseurl}/vrexperience/'"
      end
    end
  end

  def test_modules_import_only_each_other_and_only_what_is_exported
    Dir.glob(File.join(PROJECT, "js/*.js")).each do |file|
      source = File.read(file)
      refute_match(/(?:from\s+|import\s*\(?\s*)['"]\.\.\//, source, "#{File.basename(file)} imports with ./ only")
      source.scan(/^import \{([^}]*)\} from '\.\/([^']+)';/m).each do |names, name|
        names = names.split(",").map { |used| used.strip.split(" as ").first }.compact.reject(&:empty?)
        assert_exports(File.join(PROJECT, "js", name), names, File.basename(file))
      end
    end
  end

  def test_the_sample_is_chosen_before_anything_that_talks_to_the_server_loads
    script = File.read(File.join(PROJECT, "pages/hub.md"))
    source = script[/async function source\(.*?\n  }\n/m]
    sample, real = source.split("return { source: createSampleSource", 2)
    %w[config.js vr-source.js vr-sign-in.js].each do |name|
      refute_includes sample, name
      assert_includes real, name
      assert_equal 1, script.scan("/#{name}'").size, "#{name} loads in one place"
    end
  end

  def test_the_front_matter
    front = SafeYAML.load(File.read(File.join(PROJECT, "pages/hub.md"))[/\A---\n(.*?)\n---\n/m, 1])
    assert_equal ["opencs", "/vrexperience/", "vr_adventure"], front.values_at("layout", "permalink", "post_filter")
    assert_equal [true, true], front.values_at("full_width", "regenerate")
    assert front.values_at("title", "description").none? { |text| text.to_s.empty? }
  end

  def test_the_styles_compile_and_stay_inside_the_hub
    sass = File.join(PROJECT, "sass")
    css = Sass::Engine.new(File.read(File.join(sass, "main.scss")), syntax: :scss, load_paths: [sass, File.join(ROOT, "_sass")]).render
    selectors = css.gsub(%r{/\*.*?\*/}m, "").scan(/([^{};]+)\{/).flatten.map(&:strip).reject { |text| text.start_with?("@") }
    refute_empty selectors
    selectors.flat_map { |text| text.split(",") }.each { |selector| assert_includes selector, ".vr-hub", selector.strip }
    invite = css.scan(/([^{}]+)\{([^{}]*)\}/).select { |names, _| names.include?(".vr-hub__invite") }.map { |_, rules| rules.strip }
    assert_equal ["display: none;", "display: block;", "display: none;"], invite, "both lines start hidden, one shows to who is signed out, and none beside a problem"
    h1 = css.scan(/([^{}]+)\{([^{}]*)\}/).find { |names, _| names.strip == ".vr-hub__title" }
    assert_match(/display:\s*block/, h1[1], "the title shows although the calendar's sass hides every h1")
  end

  # What the pictures of the page showed once, and no other test can see.
  def test_the_styles_keep_what_the_reviews_asked_for
    sass = File.join(PROJECT, "sass")
    css = Sass::Engine.new(File.read(File.join(sass, "main.scss")), syntax: :scss, load_paths: [sass, File.join(ROOT, "_sass")]).render.gsub(%r{/\*.*?\*/}m, "")
    rules = css.scan(/([^{}]+)\{([^{}]*)\}/).map { |names, body| [names.strip, body] }
    of = ->(part) { rules.select { |names, _| names.include?(part) }.map(&:last).join }
    assert_match(/align-self:\s*start/, of.(".vr-hub__picture"), "the picture isn't stretched to the text beside it")
    assert_match(%r{aspect-ratio:\s*16\s*/\s*9}, of.(".vr-hub__picture"))
    refute_match(/margin[^;]*:\s*[^;]*-/, of.(".vr-hub__press"), "a name on two lines would lie over the date under it")
    refute_match(/sticky|fixed/, of.(".vr-hub__sample"), "the banner covers nothing while the page scrolls")
    assert_match(/display:\s*none/, of.("[data-down]:has(.ocs__banner--bad) .vr-hub__invite-down"), "a problem isn't told twice")
    assert_match(/max-width:\s*none/, of.(".page-content:has(.vr-hub) > .wrapper"), "wide without another system's styles")
    assert_match(/pointer-events:\s*none/, of.(".vr-hub__card-foot"), "a press beside the button opens the card")
    # The Light and Midnight themes have a 14px root.
    sizes = css.scan(/font-size:\s*([0-9.]+)rem/).flatten.map(&:to_f)
    assert_operator sizes.min * 14, :>=, 13, "no text is smaller than 13px in any theme"
  end

  def test_the_real_adventures_match_the_progress_map
    adventures = real_posts.filter_map { |name, text| [name, SafeYAML.load(text[/\A---\n(.*?)\n---\n/m, 1])] if text.include?("vr_adventure:") }.to_h
    refute_empty adventures
    modules = SafeYAML.load_file(MAP).fetch("modules")
    known = modules.flat_map { |entry| entry.fetch("missions").map { |mission| mission.fetch("id") } }
    adventures.each do |name, front|
      assert_equal true, front["vr_adventure"], name
      assert_match(%r{\A/vrexperience/adventures/[a-z0-9-]+\z}, front["permalink"], name)
      assert front["date"], "#{name} has its own date and time"
      refute_empty front.fetch("mission_ids"), name
      assert_empty front["mission_ids"] - known, "#{name} has missions the map doesn't"
      next unless front["image"]

      assert File.file?(File.join(PROJECT, front["image"].sub("/images/projects/vrexperience/", "images/"))), "#{name}: #{front['image']} exists"
    end
    used = adventures.values.flat_map { |front| front["mission_ids"] }
    assert_equal used.uniq, used, "a mission is in one adventure"
    assert_empty known - used, "every mission is in an adventure"
    assert_equal modules.map { |entry| entry["adventure"] }.compact.sort, adventures.values.map { |front| front["permalink"] }.sort
    build(posts: real_posts) do |_, page|
      dates = adventures.values.to_h { |front| ["/preview#{front['permalink']}", Time.parse(front["date"].to_s).strftime("%b %-d, %Y")] }
      assert_equal dates, cards(page).to_h { |card| card.values_at("url", "date") }
    end
  end

  def test_the_architecture_document_is_not_an_adventure
    front = SafeYAML.load(File.read(File.join(PROJECT, "docs/ARCHITECTURE.md"))[/\A---\n(.*?)\n---\n/m, 1])
    assert_equal [["Systems"], "/systems/vrexperience/architecture/"], front.values_at("categories", "permalink")
    assert_nil front["vr_adventure"]
    assert front["date"]
  end

  def test_every_source_folder_is_published
    # tests stay here. The project Makefile publishes docs as posts and images as they are.
    folders = Dir.children(PROJECT).select { |name| File.directory?(File.join(PROJECT, name)) } - %w[tests docs images]
    Dir.mktmpdir("vrexperience-publish-") do |workspace|
      published = ProjectPublisher.files(PROJECT, workspace).to_h { |from, to| [from.delete_prefix("#{PROJECT}/"), to.delete_prefix("#{workspace}/")] }
      folders.flat_map { |folder| Dir.glob("#{folder}/**/*", base: PROJECT) }.each do |file|
        assert published.key?(file), "#{file} is published" if File.file?(File.join(PROJECT, file))
      end
      assert_equal "navigation/projects/vrexperience/hub.md", published["pages/hub.md"]
      assert_equal "_includes/projects/vrexperience/hub_data.html", published["_includes/hub_data.html"]
      assert_equal "_data/projects/vrexperience/hub.yml", published["data/hub.yml"]
      assert_equal "assets/js/projects/vrexperience/hub-page.js", published["js/hub-page.js"]
      assert_equal "_sass/projects/vrexperience/main.scss", published["sass/main.scss"]
    end
  end

  def test_the_hub_is_registered_once_and_without_a_tag
    lines = File.readlines(File.join(ROOT, "_projects/.makeprojects"), chomp: true).select { |line| line.start_with?("systems/vrexperience") }
    assert_equal ["systems/vrexperience"], lines
  end

  def test_the_node_shim_runs_every_test_file
    shim = File.read(File.join(ROOT, "tests/vrexperience.test.mjs"))
    Dir.glob(File.join(PROJECT, "tests/*.test.mjs")).each { |file| assert_includes shim, "/#{File.basename(file)}'", "the shim runs #{File.basename(file)}" }
  end
end
