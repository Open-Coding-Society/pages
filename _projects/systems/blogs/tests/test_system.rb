require "minitest/autorun"
require "jekyll"
require "tmpdir"
require "fileutils"
require "json"
require "nokogiri"
require "open3"
require_relative "../../../../scripts/publish_project"
require_relative "../plugins/api_runner"

class BlogsSystemTest < Minitest::Test
  BLOGS = File.expand_path("..", __dir__)
  COURSES = File.expand_path("../../courses", __dir__)
  ROOT = File.expand_path("../../../..", __dir__)

  def test_blogs_and_courses_have_disjoint_outputs
    blog_outputs = ProjectPublisher.files(BLOGS, ROOT).map(&:last)
    course_outputs = ProjectPublisher.files(COURSES, ROOT).map(&:last)
    assert_empty blog_outputs & course_outputs
    assert_includes blog_outputs, File.join(ROOT, "_layouts/post.html")
    assert_includes blog_outputs, File.join(ROOT, "_plugins/projects/blogs/api_runner.rb")
    refute_includes course_outputs, File.join(ROOT, "_layouts/post.html")
    assert_includes course_outputs, File.join(ROOT, "_includes/course-document-player.html")
    assert_includes File.read(File.join(ROOT, "_projects/.makeprojects")), "systems/blogs:dev"
  end

  def test_api_runner_sources_survive_liquid_and_markdown_in_one_editor
    Dir.mktmpdir("blogs-api-") do |source|
      FileUtils.mkdir_p(File.join(source, "_includes"))
      FileUtils.cp_r(File.join(ROOT, "_includes/runners"), File.join(source, "_includes"))
      FileUtils.mkdir_p(File.join(source, "_layouts"))
      File.write(File.join(source, "_layouts/example.html"), '{% if page.codemirror %}Editor enabled{% endif %}{{ content }}')
      code = <<~'JS'.strip
        const response = await fetch(`${pythonURI}/api/list`, fetchOptions);
        console.log('{{ site.title }}\n</script> "quotes" & more', await response.json());
      JS
      ui_code = %q(outputElement.textContent = `{{ site.title }} ${response.data.length} </script>`;)
      File.write(File.join(source, "lesson.md"), <<~DOC)
        ---
        layout: example
        permalink: /lesson/
        ---
        ````markdown
        <!-- API_RUNNER: This is a sample, not a runner. -->
        ```js
        // ordinary code
        ```
        ````

        <!-- API_RUNNER: Read & write | id: items -->
        ~~~javascript
        // @request GET list: List <items>
        #{code}
        // @request POST add [local]: Add one
        await fetch(`${javaURI}/api/list`, { ...fetchOptions, method: 'POST' });
        // @request DELETE remove [local]: Delete one
        await fetch(`${javaURI}/api/list/1`, { ...fetchOptions, method: 'DELETE' });
        ~~~

        <!-- API_UI: Show the list | for: items -->
        ```js
        // @request remove
        outputElement.textContent = 'Removed';
        // @request list
        #{ui_code}
        // @request add
        outputElement.textContent = 'Added';
        ```
      DOC
      site = Jekyll::Site.new(Jekyll.configuration(
        "source" => source, "destination" => File.join(source, "_site"), "baseurl" => "/preview",
        "layouts_dir" => File.join(source, "_layouts"), "includes_dir" => File.join(source, "_includes"),
        "config" => [], "plugins_dir" => [], "quiet" => true, "incremental" => false
      ))
      site.process
      html = Nokogiri::HTML(File.read(File.join(source, "_site/lesson/index.html")))
      assert_includes html.text, "Editor enabled"
      assert_equal 1, html.css(".api-runner-container .editor-textarea").size
      # Both runners can join a code submission, each saving under its own key.
      assert_equal %w[items items-ui], html.css(".code-runner-container").map { |el| el["data-runner-id"] }
      runner = html.at_css("#api-runner-items")
      assert_equal "/lesson/:api-runner-items", runner["data-storage-key"]
      assert_equal ["GET: List <items>", "POST: Add one (local only)", "DELETE: Delete one (local only)"],
                   runner.css("select option").map(&:text)
      assert_equal code, JSON.parse(runner["data-requests"]).first.fetch("code")
      assert_includes html.at_css('script[type="module"]').text, "/preview/assets/js/api/config.js"

      ui = html.at_css("#api-ui-items")
      assert_equal ["api-runner-items", "/lesson/:api-ui-items", "javascript"],
                   %w[data-api data-storage-key data-runner-language].map { |name| ui[name] }
      sections = JSON.parse(ui["data-sections"])
      assert_equal %w[list add remove], sections.map { |section| section["id"] }, "sections follow the API's order"
      assert_equal ui_code, sections.first.fetch("code")
      assert_equal "Show the list", ui.at_css(".challenge-box p").text
      assert ui.at_css(".api-ui-output")
      assert_includes html.css('script[type="module"]').last.text, "/preview/assets/js/pages/runners/core/ApiUiRunner.js"
    end
  end

  def test_api_runner_reports_invalid_examples_at_build_time
    marker = "<!-- API_RUNNER: Pick | id: demo -->\n```js\n"
    request = "// @request GET read: Read\nawait fetch(pythonURI);\n"
    valid = "#{marker}#{request}```\n"
    {
      "duplicate runner id" => valid + valid,
      "duplicate request id" => marker + request * 2 + "```",
      "no JavaScript" => marker + "// @request GET read: Read\n```",
      "expected // @request" => marker + request.sub("GET", "UPDATE") + "```",
      "unclosed" => marker + request
    }.each do |error, content|
      page = Struct.new(:relative_path, :content, :data).new("lesson.md", content, {})
      failure = assert_raises(Jekyll::Errors::FatalException) { ApiRunner::Parser.new(page).expand }
      assert_match(/lesson\.md:\d+: API_RUNNER: #{error}/, failure.message)
    end
  end

  def test_api_ui_must_format_every_request_of_a_runner_above_it
    runner = "<!-- API_RUNNER: Pick | id: demo -->\n```js\n// @request GET read: Read\nreturn fetch(pythonURI);\n" \
             "// @request PUT write: Write\nreturn fetch(pythonURI, { method: 'PUT' });\n```\n"
    ui = ->(body) { "<!-- API_UI: Show it | for: demo -->\n```js\n#{body}```\n" }
    read = "// @request read\noutputElement.textContent = 'read';\n"
    write = "// @request write\noutputElement.textContent = 'write';\n"
    {
      "no API_RUNNER with id demo above this API_UI" => ui.(read + write) + runner,
      "duplicate API_UI for demo" => runner + ui.(read + write) + ui.(read + write),
      "demo has no request delete" => runner + ui.(read + write + read.sub("read\n", "delete\n")),
      "duplicate section read" => runner + ui.(read + read + write),
      "no section for write" => runner + ui.(read),
      "expected // @request name" => runner + ui.("// @request GET read: Read\nx;\n" + write),
      "no JavaScript for write" => runner + ui.(read + "// @request write\n")
    }.each do |error, content|
      page = Struct.new(:relative_path, :content, :data).new("lesson.md", content, {})
      failure = assert_raises(Jekyll::Errors::FatalException) { ApiRunner::Parser.new(page).expand }
      assert_match(/lesson\.md:\d+: API_UI: #{Regexp.escape(error)}/, failure.message)
    end

    page = Struct.new(:relative_path, :content, :data).new("lesson.md", runner + ui.(write + read), {})
    ApiRunner::Parser.new(page).expand
    assert_equal %w[read write], page.data["api_runners"]["demo"]["ui"]["sections"].map { |section| section["id"] }
    assert_includes page.content, %({% include runners/api-ui.html runner_id="demo" %})
  end

  def test_publication_handoff_and_course_clean_preserve_blogs
    Dir.mktmpdir("blogs-handoff-") do |workspace|
      old_courses = File.join(workspace, "_projects/systems/courses")
      FileUtils.mkdir_p(old_courses)
      FileUtils.cp(File.join(BLOGS, "layouts/post.html"), File.join(old_courses, "post.html"))
      File.write(File.join(old_courses, "distribution.json"), JSON.generate(
        "files" => [{ "source" => "post.html", "destination" => "_layouts/post.html" }]
      ))
      ProjectPublisher.run("publish", old_courses, workspace)
      assert_raises(RuntimeError) { ProjectPublisher.run("publish", BLOGS, workspace) }
      ProjectPublisher.run("publish", COURSES, workspace)
      ProjectPublisher.run("publish", BLOGS, workspace)
      ProjectPublisher.run("clean", COURSES, workspace)
      assert_equal File.read(File.join(BLOGS, "layouts/post.html")),
                   File.read(File.join(workspace, "_layouts/post.html"))
      refute File.exist?(File.join(workspace, "_includes/course-document-player.html"))
      ProjectPublisher.run("clean", BLOGS, workspace)
      refute File.exist?(File.join(workspace, "_layouts/post.html"))
      assert File.file?(File.join(BLOGS, "layouts/post.html"))
    end
  end

  def test_standalone_document_and_reader_render_without_courses
    Dir.mktmpdir("blogs-render-") do |source|
      ProjectPublisher.run("publish", BLOGS, source)
      File.write(File.join(source, "_layouts/opencs.html"), "<main>{{ content }}</main>")
      %w[reading_time.html submission_school_calendar.html].each do |name|
        FileUtils.cp(File.join(ROOT, "_includes", name), File.join(source, "_includes"))
      end
      File.write(File.join(source, "document.md"), <<~DOC)
        ---
        layout: post
        title: Standalone document
        permalink: /standalone/
        show_reading_time: false
        assignment: true
        assignment_submission_type: code
        ---
        Document evidence.
        <div class="code-runner-container">Runner fixture</div>
      DOC
      File.write(File.join(source, "reader.md"), <<~DOC)
        ---
        layout: blog-reader
        title: Standalone reader
        permalink: /reader/
        ---
      DOC
      FileUtils.mkdir_p(File.join(source, "_posts"))
      File.write(File.join(source, "_posts/2026-10-10-example.md"), <<~DOC)
        ---
        layout: post
        title: Catalog example
        show_reading_time: false
        ---
        Example content.
      DOC
      site = Jekyll::Site.new(Jekyll.configuration(
        "source" => source, "destination" => File.join(source, "_site"),
        "layouts_dir" => File.join(source, "_layouts"),
        "includes_dir" => File.join(source, "_includes"),
        "config" => [], "plugins_dir" => [], "quiet" => true,
        "baseurl" => "/preview", "incremental" => false, "disqus" => {}
      ))
      site.process
      html = File.read(File.join(source, "_site/standalone/index.html"))
      assert_includes html, "Document evidence."
      assert_includes html, "Runner fixture"
      assert_includes html, "SUBMISSION_TYPE_BLOG = \"code\""
      refute_includes html, 'id="lesson-sidebar"'
      # Deleted: the first posted to Spring routes that never existed, and the second never parsed.
      %w[ocs-analytics-enhanced.js code-runner-analytics.js].each do |script|
        refute html.include?("/assets/js/#{script}"), "The post layout still loads #{script}"
      end
      refute File.exist?(File.join(source, "_includes/course-document-player.html"))
      reader = File.read(File.join(source, "_site/reader/index.html"))
      assert_includes reader, "Catalog example"
      assert_includes reader, "Posts from across the site: pinned posts first, then the newest."
      refute_includes reader, "data-post-search"
      assert_includes reader, 'data-blog-reader hidden'
      assert_includes reader, "/preview/2026/10/10/example.html"
      assert_includes reader, "document.scrollingElement"
      assert_includes reader, "history.pushState"
      [html, reader].each do |rendered|
        rendered.scan(%r{<script type="module">(.*?)</script>}m).each do |script|
          _, error, status = Open3.capture3("node", "--input-type=module", "--check", stdin_data: script.first)
          assert status.success?, "Standalone module does not parse: #{error}"
        end
      end
    end
  end
end
