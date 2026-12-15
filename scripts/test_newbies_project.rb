require "minitest/autorun"
require "date"
require "json"
require "tmpdir"
require "yaml"
require_relative "publish_project"

class NewbiesProjectTest < Minitest::Test
  PROJECT = File.expand_path("../_projects/lessons/newbies", __dir__)

  def frontmatter(content)
    YAML.safe_load(content.split(/^---\s*$/, 3).fetch(1), permitted_classes: [Date], aliases: true)
  end

  def test_intro_links_lessons_and_preserves_its_course_placements
    index = File.read(File.join(PROJECT, "index.md"))
    metadata = frontmatter(index)
    assert_equal "/github/pages/", metadata.fetch("permalink")
    assert_equal({ "csse" => { "week" => 2 }, "csp" => { "week" => 2 }, "csa" => { "week" => 0 } }, metadata.fetch("courses"))
    %w[jokes anatomy theme markdown jekyll hacks about].each do |lesson|
      assert_includes index, "/github/pages/#{lesson}", lesson
    end
    refute_includes index, "/github/pages/aboutcss"
    notebook = JSON.parse(File.read(File.expand_path("../_projects/lessons/about/notebooks/2026-12-02-about-builder-lesson.ipynb", __dir__)))
    lesson_metadata = frontmatter(notebook.fetch("cells").first.fetch("source").join)
    assert_equal "/github/pages/about/", lesson_metadata.fetch("permalink")
    assert_equal({ "csse" => { "week" => 2 }, "csp" => { "week" => 2 } }, lesson_metadata.fetch("courses"))
    assert_includes notebook.fetch("cells").flat_map { |cell| cell.fetch("source") }.join, "/github/pages/aboutcss/"
  end

  def test_markdown_lessons_publish_without_changing_content
    Dir.mktmpdir("newbies-publication-") do |destination|
      ProjectPublisher.run("publish", PROJECT, destination)
      paths = Dir[File.join(PROJECT, "docs/*.md")]
      assert_equal 5, paths.size
      routes = paths.map { |source| frontmatter(File.read(source)).fetch("permalink") }
      assert_equal %w[/github/pages/anatomy /github/pages/hacks /github/pages/jekyll /github/pages/markdown /github/pages/theme], routes.sort
      jokes = JSON.parse(File.read(File.join(PROJECT, "notebooks/2025-08-21-github_pages_jokes.ipynb")))
      assert_equal "/github/pages/jokes", frontmatter(jokes.fetch("cells").first.fetch("source").join).fetch("permalink")
      paths.each do |source|
        output = File.join(destination, "_posts/projects/newbies/docs", File.basename(source))
        assert_equal File.read(source), File.read(output)
      end
    end
  end

  def test_pages_enables_beginner_lessons
    registry = File.read(File.expand_path("../_projects/.makeprojects", __dir__))
    assert_match(/^lessons\/newbies:dev$/, registry)
  end
end
