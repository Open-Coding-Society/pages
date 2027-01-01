require "minitest/autorun"
require "jekyll"
require "json"
require "nokogiri"
require "open3"
require "tmpdir"
require "fileutils"
require_relative "publish_project"
require_relative "../_projects/systems/blogs/plugins/api_runner"
require_relative "../_projects/systems/courses/reader/reader"

class SpringHacksTest < Minitest::Test
  ROOT = File.expand_path("..", __dir__)

  def test_all_four_hacks_reach_grading_with_their_code_inputs
    html = render_lesson("csa1/docs/2026-08-31-java-spring-hacks.md", "hacks")
    page = Nokogiri::HTML(html)
    assert page.at_css("#code-form-blog")

    # The form truncates rendered text, including runner controls, not the Markdown source.
    payload = JSON.parse(html[/^\s*pageContent: (.*)$/, 1])
    assert_equal [%w[1 30], %w[2 30], %w[3 20], %w[4 20]], payload.scan(/Hack #(\d+) \(Weight: (\d+)%\)/)
    refute payload.end_with?("..."), "Spring Hacks exceeds the submission form's grading limit"

    # Spring reads only the first 600 characters after each weighted heading.
    model_criteria = payload.partition("Hack #3 (Weight: 20%)").last[0, 600]
    ["private", "constructor", "getter", "instance method", "Lombok", "@Id", "JpaRepository"].each do |term|
      assert_includes model_criteria, term
    end

    assert_includes page.at_css("#api-runner-spring-stack + script").text, "teamBackend: true"
    requests = JSON.parse(page.at_css("#api-runner-spring-stack")["data-requests"])
    sections = JSON.parse(page.at_css("#api-ui-spring-stack")["data-sections"])
    assert_equal %w[GET GET GET PUT PUT], requests.map { |request| request.fetch("method") }
    assert_equal requests.map { |request| request.fetch("id") }, sections.map { |section| section.fetch("id") }
    files = page.css('[data-file-source="github"]')
    assert_equal %w[.http .java .java .java], files.map { |file| File.extname(file["data-file-name"]) }.sort
    assert files.all? { |file| file.at_css("[data-runner-submit-toggle]") }
  end

  def test_pojo_practice_changes_only_the_selected_choice
    page = Nokogiri::HTML(render_lesson("cs112/docs/2026-09-01-java-spring-pojo.md", "pojo"))
    runner = page.at_css("#runner-choice-pojo")
    assert runner.at_css('[data-hook="run"]')
    refute runner.at_css("[data-runner-submit-toggle]")

    Dir.mktmpdir("spring-pojo-") do |directory|
      File.write(File.join(directory, "Main.java"), JSON.parse(runner["data-default-code"]))
      output, error, status = Open3.capture3("java", "Main.java", chdir: directory)
      assert status.success?, error
      assert_equal ["Mint chip / Vanilla", "Before: 0 / 0", "After:  1 / 0"], output.lines(chomp: true)
    end
  end

  def render_lesson(lesson, slug)
    Dir.mktmpdir("spring-hacks-") do |directory|
      source = File.realpath(directory)
      %w[courses blogs].each { |name| ProjectPublisher.run("publish", File.join(ROOT, "_projects/systems", name), source) }
      File.write(File.join(source, "_layouts/opencs.html"), "<main>{{ content }}</main>")
      FileUtils.cp_r(File.join(ROOT, "_includes/runners"), File.join(source, "_includes"))
      %w[toc.html reading_time.html submission_school_calendar.html].each do |name|
        FileUtils.cp(File.join(ROOT, "_includes", name), File.join(source, "_includes"))
      end
      FileUtils.mkdir_p(File.join(source, "_posts"))
      FileUtils.cp(File.join(ROOT, "_projects/lessons", lesson), File.join(source, "_posts"))
      Dir.chdir(source) do
        Jekyll::Site.new(Jekyll.configuration(
          "source" => source, "destination" => File.join(source, "_site"), "baseurl" => "/preview",
          "config" => [], "plugins_dir" => [], "quiet" => true, "future" => true, "incremental" => false
        )).process
      end
      File.read(File.join(source, "_site/java/spring", slug, "index.html"))
    end
  end
end
