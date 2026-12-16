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
    assert_equal({ "csse" => { "week" => 4 }, "csp" => { "week" => 2 }, "csa" => { "week" => 0 } }, metadata.fetch("courses"))
    %w[jokes anatomy theme markdown jekyll hacks about].each do |lesson|
      assert_includes index, "/github/pages/#{lesson}", lesson
    end
    refute_includes index, "/github/pages/aboutcss"
    notebook = JSON.parse(File.read(File.expand_path("../_projects/lessons/about/notebooks/2026-12-02-about-builder-lesson.ipynb", __dir__)))
    lesson_metadata = frontmatter(notebook.fetch("cells").first.fetch("source").join)
    assert_equal "/github/pages/about/", lesson_metadata.fetch("permalink")
    assert_equal({ "csse" => { "week" => 4 }, "csp" => { "week" => 2 } }, lesson_metadata.fetch("courses"))
    assert_includes notebook.fetch("cells").flat_map { |cell| cell.fetch("source") }.join, "/github/pages/aboutcss/"
  end

  def test_intro_assignment_submits_the_game_portfolio_link
    index = File.read(File.join(PROJECT, "index.md"))
    metadata = frontmatter(index)
    assert_equal true, metadata.fetch("assignment")
    assert_equal "link", metadata.fetch("assignment_submission_type")
    assert_equal ["jm1021"], metadata.fetch("assignment_creator_uids")
    assert_includes index, "window.location.replace"
    assert_includes index, "gameLevelClasses"
    assert_includes index, "Copy that entire folder alongside the original"
    assert_includes index, "@assets/js/projects/my-games/levels/"
    %w[RPG Racing Platform Clicker].each { |type| assert_includes index, type }
    assert_includes index, "public URL of your portfolio's root index page"
    assert_equal [20, 20, 60], index.scan(/### Hack #\d+ \(Weight: (\d+)%\)/).flatten.map(&:to_i)
    assert_match(/Each (?:game )?type (?:is worth|contributes) 15%/, index)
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

  def test_about_assignment_has_link_submission_and_grading_criteria
    notebook = JSON.parse(File.read(File.expand_path("../_projects/lessons/about/notebooks/2026-12-02-about-builder-lesson.ipynb", __dir__)))
    metadata = frontmatter(notebook.fetch("cells").first.fetch("source").join)
    assert_equal true, metadata.fetch("assignment")
    assert_equal "link", metadata.fetch("assignment_submission_type")
    assert_equal ["jm1021"], metadata.fetch("assignment_creator_uids")

    content = notebook.fetch("cells").select { |cell| cell.fetch("cell_type") == "markdown" }
                      .flat_map { |cell| cell.fetch("source") }.join
    assert_match(/at least three.*cards/i, content)
    assert_match(/Markdown.*key events and experiences/i, content)
    assert_match(/at least five photos/i, content)
    assert_equal [40, 30, 30], content.scan(/### Hack #\d+ \(Weight: (\d+)%\)/).flatten.map(&:to_i)
  end

  def test_pages_enables_beginner_lessons
    registry = File.read(File.expand_path("../_projects/.makeprojects", __dir__))
    assert_match(/^lessons\/newbies:dev$/, registry)
  end
end
