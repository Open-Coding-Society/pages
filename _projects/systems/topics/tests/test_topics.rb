require "minitest/autorun"
require "jekyll"
require "tmpdir"
require "fileutils"
require "open3"
require_relative "../../../../scripts/publish_project"
require_relative "../plugins/topics"

class TopicsTest < Minitest::Test
  ROOT = File.expand_path("../../../..", __dir__)
  PROJECT = File.expand_path("..", __dir__)

  def test_topic_urls_are_servable_for_all_permalink_forms
    assert_equal "/topics/view/example/", Topics.view_url("/example")
    assert_equal "/topics/view/example/", Topics.view_url("/example/")
    assert_equal "/topics/view/example.html", Topics.view_url("/example.html")
  end

  def test_topic_pages_and_original_course_documents_have_separate_contexts
    Dir.mktmpdir("topics-") do |source|
      ProjectPublisher.run("publish", PROJECT, source)
      ProjectPublisher.run("publish", File.join(ROOT, "_projects/systems/blogs"), source)
      redirect_layout = File.join(source, "_layouts/projects/courses")
      FileUtils.mkdir_p(redirect_layout)
      FileUtils.cp(File.join(ROOT, "_projects/systems/courses/reader/redirect.html"), File.join(redirect_layout, "reader-redirect.html"))
      File.write(File.join(source, "_layouts/opencs.html"), "<main>{{ content }}</main>")
      File.write(File.join(source, "_includes/course-document-player.html"), '<div id="course-player">{{ content }}</div>')
      %w[reading_time.html submission_school_calendar.html].each do |name|
        FileUtils.cp(File.join(ROOT, "_includes", name), File.join(source, "_includes"))
      end
      ProjectPublisher.run("publish", File.join(ROOT, "_projects/systems/runners"), source)
      File.write(File.join(source, "jokes.md"), <<~DOC)
        ---
        layout: post
        title: Jokes API
        categories: [Flask]
        topic_group: Hacks
        permalink: /flask/hacks/jokes-api/
        ---
        <!-- API_RUNNER: Inspect the count. | id: jokes -->
        ```javascript
        // @request GET count: Count jokes
        await fetch(`${pythonURI}/api/jokes/count`, fetchOptions);
        ```
      DOC
      File.write(File.join(source, "lesson.md"), <<~DOC)
        ---
        layout: post
        title: Java Algorithms
        categories: [Java, Algorithms]
        permalink: /java/algorithms/
        courses: {csa: {week: 14}}
        assignment: true
        assignment_submission_type: code
        show_reading_time: false
        chat: true
        ---
        ## Algorithm heading
        Algorithm evidence.
        {% include_relative evidence.md %}
        <div class="code-runner-container">Interactive runner</div>
      DOC
      File.write(File.join(source, "evidence.md"), "**Relative evidence**")
      File.write(File.join(source, "outline.md"), <<~DOC)
        ---
        layout: opencs
        title: CS112 Outline
        categories: [Java, CS112]
        permalink: /csa/cs112/
        ---
        <a href="/preview/java/algorithms/">Supporting lesson</a>
      DOC
      File.write(File.join(source, "converted.md"), <<~DOC)
        ---
        layout: opencs
        title: Converted Quest
        categories: [Java]
        permalink: /converted-quest/
        ---
        <!-- Converted from: Quest-Outline.docx -->
        Quest outline.
      DOC
      File.write(File.join(source, "course-browser.md"), <<~DOC)
        ---
        layout: opencs
        permalink: /course-browser/
        ---
        {% include projects/topics/topics-browser.html course_context=true %}
      DOC
      reference_includes = File.join(source, "_includes/projects/lessons")
      FileUtils.mkdir_p(reference_includes)
      FileUtils.cp(File.join(ROOT, "_projects/lessons/_includes/language-reference.html"), reference_includes)
      FileUtils.cp(File.join(ROOT, "_projects/lessons/javascript/index.md"), File.join(source, "javascript-reference.md"))
      %w[hidden draft excluded].each do |kind|
        flag = { "hidden" => "hide: true", "draft" => "lesson_status: draft", "excluded" => "search_exclude: true" }.fetch(kind)
        File.write(File.join(source, "#{kind}.md"), "---\nlayout: post\ncategories: [Java]\n#{flag}\n---\nExcluded\n")
      end
      site = Jekyll::Site.new(Jekyll.configuration(
        "source" => source, "destination" => File.join(source, "_site"),
        "layouts_dir" => File.join(source, "_layouts"), "includes_dir" => File.join(source, "_includes"),
        "config" => [], "plugins_dir" => File.join(source, "_plugins/projects/runners"), "quiet" => true, "incremental" => false,
        "baseurl" => "/preview", "disqus" => {}
      ))
      site.process
      index = JSON.parse(File.read(File.join(source, "_site/assets/js/projects/topics/data.json")))
      assert_equal 4, index.size
      jokes = index.find { |entry| entry["url"] == "/flask/hacks/jokes-api/" }
      assert_equal "/flask/hacks/jokes-api/?context=topics", jokes.fetch("viewUrl")
      guide = File.read(File.join(source, "_site/flask/hacks/jokes-api/index.html"))
      assert_equal 1, guide.scan('id="api-runner-jokes"').size
      redirect = File.read(File.join(source, "_site/topics/view/flask/hacks/jokes-api/index.html"))
      assert_includes redirect, "/preview#{jokes.fetch('viewUrl')}"
      refute_includes redirect, "api-runner-jokes"
      lesson = index.find { |entry| entry["url"] == "/java/algorithms/" }
      assert_equal %w[java algorithms], lesson["categories"]
      assert_equal %w[Java Algorithms], lesson["labels"]
      assert_equal "lesson.md", lesson["path"]
      refute lesson.key?("source")
      converted = index.find { |entry| entry["url"] == "/converted-quest/" }
      assert_equal "Quest-Outline.docx", converted["source"]
      assert_equal ["CSA week 14"], lesson["weeks"]
      %w[lesson.md outline.md].each do |path|
        source_page = site.pages.find { |page| page.relative_path == path }
        assert_equal "topics_view", source_page.data.fetch("page_viewers").first.fetch("activation_param")
      end
      assert_includes lesson["content"], "Algorithm evidence."
      original = File.read(File.join(source, "_site/java/algorithms/index.html"))
      assert_includes original, 'id="course-player"'
      topic = File.read(File.join(source, "_site/topics/view/java/algorithms/index.html"))
      refute_includes topic, 'id="course-player"'
      refute_includes topic, "Interactive runner"
      refute_includes topic, "Algorithm evidence."
      assert_includes topic, "/preview/java/algorithms/?context=topics"
      assert_includes topic, "location.replace(target.href)"
      assert_includes original, "Interactive runner"
      assert_includes original, "<strong>Relative evidence</strong>"
      outline = File.read(File.join(source, "_site/topics/view/csa/cs112/index.html"))
      assert_includes outline, "/preview/csa/cs112/?context=topics"
      browser = File.read(File.join(source, "_site/topics/index.html"))
      assert_includes browser, "Java Algorithms"
      assert_includes browser, "/preview/java/algorithms/?context=topics"
      assert_includes browser, '<h2>Topics</h2>'
      refute_includes browser, '<h3>Topic Filters</h3>'
      refute_includes browser, 'OR matches any selected key topic'
      refute_includes browser, 'data-topics-overview'
      assert_includes browser, '<summary><h3>Topic Filter</h3></summary>'
      assert_includes browser, '<summary><h3>More Categories</h3></summary>'
      primary = browser.split('<legend class="topics-browser__accessible-label">Topic Filter</legend>', 2).last.split('</fieldset>', 2).first
      secondary = browser.split('<legend class="topics-browser__accessible-label">More Categories</legend>', 2).last.split('</fieldset>', 2).first
      assert_match(/<details[^>]*data-topics-primary[^>]*\bopen\b/, browser)
      assert_match(/<details[^>]*data-topics-secondary[^>]*\bopen\b/, browser)
      refute_includes browser, 'data-topics-nav'
      refute_includes browser, 'data-topics-shortcuts'
      assert_includes secondary, 'class="ocs__btn small accent"'
      match = browser.split('data-topics-match', 2).last.split('</p>', 2).first
      assert_match(/<button[^>]*class="ocs__btn small accent fill"[^>]*value="or"[^>]*aria-pressed="true"[^>]*disabled/, match)
      assert_match(/<button[^>]*class="ocs__btn small accent"[^>]*value="and"[^>]*aria-pressed="false"[^>]*disabled/, match)
      assert_match(/<button[^>]*data-topics-clear[^>]*disabled[^>]*>CLEAR<\/button>/, match)
      assert_match(/value="or"[^>]*>OR<\/button>/, match)
      assert_match(/value="and"[^>]*>AND<\/button>/, match)
      assert_operator browser.index('data-topics-primary'), :<, browser.index('data-topics-match')
      assert_operator browser.index('data-topics-match'), :<, browser.index('<legend class="topics-browser__accessible-label">Topic Filter</legend>')
      refute_includes primary, 'data-topics-match'
      refute_includes browser, "Explore reference material by category."
      assert_includes browser, '<label class="topics-browser__accessible-label" for="topics-query">Search</label>'
      assert_includes browser, '<select class="ocs__input" id="topics-view">'
      filter_box = browser.split('id="topics-filters"', 2).last.split('</div>', 2).first
      assert_includes filter_box, 'data-topics-clear'
      assert_match(/<button[^>]*data-topics-clear[^>]*\bdisabled\b/, filter_box)
      assert_includes browser, '<label class="topics-browser__accessible-label" for="topics-view">View</label>'
      assert_operator browser.index('id="topics-view"'), :<, browser.index('id="topics-query"')
      assert_operator browser.index('data-topics-clear'), :<, browser.index('data-topics-results')
      assert_includes browser, 'aria-controls="topics-filters"'
      assert_includes browser, 'data-topics-search-clear'
      assert_includes browser, 'aria-label="Clear search"'
      refute_includes browser, '>Clear Search</button>'
      assert_includes browser, 'data-topics-title-count'
      assert_includes browser, 'data-topics-body-count'
      %w[sass python java javascript flask spring systems cs111 cs112 cs113].each do |category|
        assert_includes primary, "value=\"#{category}\""
        refute_includes secondary, "value=\"#{category}\""
      end
      assert_includes secondary, 'value="algorithms"'
      assert_equal 1, browser.scan('value="algorithms"').size
      assert_includes browser, 'data-topics-body-results'
      assert_operator browser.index('data-topics-bootstrap'), :<, browser.index('data-topic-url')
      assert_includes browser, '<noscript>Enable JavaScript'
      assert_includes browser, 'data-topics-script'
      refute_includes browser, "js-search-results"
      refute_includes browser, "CSA week 14"
      course_browser = File.read(File.join(source, "_site/course-browser/index.html"))
      assert_includes course_browser, "CSA week 14"
      assert_includes course_browser, 'href="/preview/java/algorithms/"'
      reference = File.read(File.join(source, "_site/navigation/js-reference/index.html"))
      assert_includes reference, 'id="course-player"'
      assert_includes reference, 'data-course-context="true"'
      assert_includes reference, 'data-initial-category="javascript"'
      assert_includes reference, 'data-topics-match'
      assert_includes reference, 'href="/preview/java/algorithms/"'
      refute_includes reference, 'href="/preview/topics/view/java/algorithms/"'
    end

  end

  def test_primary_category_configuration_rejects_duplicates
    Dir.mktmpdir("topics-invalid-") do |source|
      FileUtils.mkdir_p(File.join(source, "_data/projects/topics"))
      File.write(File.join(source, "_data/projects/topics/topics_primary.yml"), "- Java\n- java\n")
      site = Jekyll::Site.new(Jekyll.configuration("source" => source, "config" => [], "quiet" => true))
      site.read
      error = assert_raises(Jekyll::Errors::FatalException) { Topics::Generator.new.generate(site) }
      assert_includes error.message, "_data/projects/topics/topics_primary.yml"
    end
  end

  def test_topic_group_is_a_trimmed_name_or_absent
    document = Struct.new(:data, :path)
    assert_nil Topics.group(document.new({}, "plain.md"))
    assert_nil Topics.group(document.new({ "topic_group" => nil }, "plain.md"))
    assert_equal "AI", Topics.group(document.new({ "topic_group" => " AI " }, "ai.md"))
    ["", "  ", 5, %w[AI]].each do |value|
      error = assert_raises(Jekyll::Errors::FatalException) { Topics.group(document.new({ "topic_group" => value }, "bad.md")) }
      assert_equal "bad.md: topic_group must be a non-empty name", error.message
    end
  end

  def test_catalog_entries_carry_the_topic_group
    Dir.mktmpdir("topics-group-") do |source|
      FileUtils.mkdir_p(File.join(source, "_data/projects/topics"))
      File.write(File.join(source, "_data/projects/topics/topics_primary.yml"), "- Spring\n")
      File.write(File.join(source, "grouped.md"), "---\ntitle: Grouped\ncategories: [Spring]\ntopic_group: AI\n---\nBody\n")
      File.write(File.join(source, "plain.md"), "---\ntitle: Plain\ncategories: [Spring]\n---\nBody\n")
      site = Jekyll::Site.new(Jekyll.configuration("source" => source, "config" => [], "quiet" => true))
      site.read
      Topics::Generator.new.generate(site)
      groups = site.data["topics_catalog"].to_h { |entry| [entry["title"], entry["group"]] }
      assert_equal({ "Grouped" => "AI", "Plain" => nil }, groups)
    end
  end

  def test_registered_system_architectures_are_published_and_indexed
    names = %w[blogs calendar capstone courses events grades login ocs-in-a-kit profile runners topics ui-builder]
    Dir.mktmpdir("system-topics-") do |source|
      FileUtils.mkdir_p(File.join(source, "_projects/_template"))
      FileUtils.cp(File.join(ROOT, "Makefile"), source)
      FileUtils.cp(File.join(ROOT, "_projects/.makeprojects"), File.join(source, "_projects"))
      FileUtils.cp(File.join(ROOT, "_projects/_template/Makefile"), File.join(source, "_projects/_template"))
      names.each do |name|
        project = File.join(source, "_projects/systems", name)
        FileUtils.mkdir_p(File.join(project, "docs"))
        FileUtils.cp(File.join(ROOT, "_projects/systems", name, "docs/ARCHITECTURE.md"), File.join(project, "docs"))
        manifest = File.join(ROOT, "_projects/systems", name, "distribution.json")
        FileUtils.cp(manifest, project) if File.exist?(manifest)
      end
      output, status = Open3.capture2e("make", "build-system-docs", chdir: source)
      assert status.success?, output

      ProjectPublisher.run("publish", PROJECT, source)
      redirect_layout = File.join(source, "_layouts/projects/courses")
      FileUtils.mkdir_p(redirect_layout)
      FileUtils.cp(File.join(ROOT, "_projects/systems/courses/reader/redirect.html"), File.join(redirect_layout, "reader-redirect.html"))
      File.write(File.join(source, "_layouts/post.html"), "<main>{{ content }}</main>")
      File.write(File.join(source, "_layouts/opencs.html"), "<main>{{ content }}</main>")
      site = Jekyll::Site.new(Jekyll.configuration(
        "source" => source, "destination" => File.join(source, "_site"),
        "layouts_dir" => File.join(source, "_layouts"), "includes_dir" => File.join(source, "_includes"),
        "config" => [], "plugins_dir" => [], "quiet" => true, "future" => true, "baseurl" => "/preview"
      ))
      site.process
      entries = JSON.parse(File.read(File.join(source, "_site/assets/js/projects/topics/data.json")))
      systems = entries.select { |entry| entry["categories"].include?("systems") }
      assert_equal names.map { |name| "/systems/#{name}/architecture/" }.sort, systems.map { |entry| entry["url"] }.sort
      systems.each do |entry|
        assert_equal "#{entry['url']}?context=topics", entry["viewUrl"]
        assert File.exist?(File.join(source, "_site", entry["url"], "index.html")), entry["url"]
      end

      architecture = File.read(File.join(source, "_site/systems/topics/architecture/index.html"))
      generator = "https://github.com/Open-Coding-Society/pages/blob/main/_projects/systems/topics/plugins/topics.rb"
      assert_equal 2, architecture.scan("href=\"#{generator}\"").size
      %w[blogs courses].each { |name| assert_includes architecture, "href=\"/preview/systems/#{name}/architecture/\"" }
      assert_includes File.read(File.join(source, "_site/systems/blogs/architecture/index.html")),
                      'href="/preview/systems/courses/architecture/"'
      assert_includes File.read(File.join(source, "_site/systems/courses/architecture/index.html")),
                      'href="/preview/systems/blogs/architecture/"'
      assert_includes File.read(File.join(source, "_site/systems/calendar/architecture/index.html")),
                      'href="/preview/calendar/tests"'
      kit = File.read(File.join(source, "_site/systems/ocs-in-a-kit/architecture/index.html"))
      assert_equal 2, kit.scan('class="language-mermaid"').size
      assert_includes kit, 'href="/preview/capstone/ocs-in-a-kit/construction/#source-to-site-map"'
      assert_includes kit, 'href="/preview/capstone/ocs-in-a-kit/business-path/"'
      names.each do |name|
        html = File.read(File.join(source, "_site/systems", name, "architecture/index.html"))
        refute_match(/href="(?:\.\.\/|\/\/)/, html, "#{name} has a source-relative or protocol-relative link")
        html.scan(%r{href="https://github\.com/Open-Coding-Society/pages/(?:blob|tree)/main/([^"#]+)}).flatten.each do |path|
          assert File.exist?(File.join(ROOT, path)), "Missing source: #{path}"
        end
      end
    end
  end
end
