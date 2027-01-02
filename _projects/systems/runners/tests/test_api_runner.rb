require "minitest/autorun"
require "jekyll"
require "tmpdir"
require "fileutils"
require "json"
require "nokogiri"
require_relative "../../../../scripts/publish_project"
require_relative "../plugins/api_runner"

class ApiRunnerTest < Minitest::Test
  RUNNERS = File.expand_path("..", __dir__)

  def test_api_runner_sources_survive_liquid_and_markdown_in_one_editor
    Dir.mktmpdir("runners-api-") do |source|
      ProjectPublisher.run("publish", RUNNERS, source)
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
      assert_includes html.css('script[type="module"]').last.text, "/preview/assets/js/projects/runners/core/ApiUiRunner.js"
      assert File.file?(File.join(source, "_site/assets/js/projects/runners/executors/ApiExecutor.js"))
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
    assert_includes page.content, %({% include projects/runners/api-ui.html runner_id="demo" %})
  end
end
