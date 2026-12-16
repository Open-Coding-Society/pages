require "minitest/autorun"
require "jekyll"
require "open3"
require "tmpdir"
require_relative "publish_project"

class PortfolioProjectTest < Minitest::Test
  PROJECT = File.expand_path("../_projects/systems/portfolio", __dir__)
  ABOUT_PROJECT = File.expand_path("../_projects/lessons/newbies", __dir__)
  PROJECT_MAKEFILE = File.expand_path("../_projects/_template/Makefile", __dir__)
  PUBLISHER = File.expand_path("publish_project.rb", __dir__)

  def publish_about(workspace)
    FileUtils.mkdir_p(File.join(workspace, "scripts"))
    FileUtils.cp(PUBLISHER, File.join(workspace, "scripts/publish_project.rb"))
    output, status = Open3.capture2e("make", "-C", ABOUT_PROJECT, "-f", PROJECT_MAKEFILE,
                                   "assets", "WORKSPACE_ROOT=#{workspace}")
    assert status.success?, output
  end

  def test_only_portfolio_pages_are_published
    Dir.mktmpdir("portfolio-publication-") do |destination|
      ProjectPublisher.run("publish", PROJECT, destination)
      %w[index about aboutcss].each do |name|
        source = File.join(PROJECT, "pages/#{name}.md")
        output = File.join(destination, "navigation/projects/portfolio/#{name}.md")
        assert_equal File.read(source), File.read(output)
      end
      refute Dir.exist?(File.join(destination, "_posts/projects/portfolio"))
    end
  end

  def test_portfolio_home_redirect_respects_a_subdirectory_baseurl
    Dir.mktmpdir("portfolio-site-") do |source|
      source = File.realpath(source)
      publish_about(source)
      ProjectPublisher.run("publish", PROJECT, source)
      FileUtils.mkdir_p(File.join(source, "_layouts"))
      File.write(File.join(source, "_layouts/post.html"), "{{ content }}")
      File.write(File.join(source, "_config.yml"), "{}\n")
      config = Jekyll.configuration(
        "config" => File.join(source, "_config.yml"),
        "source" => source,
        "destination" => File.join(source, "_site"),
        "baseurl" => "/portfolio",
        "safe" => true,
        "plugins" => [],
        "quiet" => true
      )
      Jekyll::Site.new(config).process
      assert_includes File.read(File.join(source, "_site/index.html")), 'window.location.replace("/portfolio/gamify")'
      about = File.read(File.join(source, "_site/about/index.html"))
      assert_match(/<h2[^>]*>As a conversation Starter<\/h2>/, about)
      assert_includes about, "/portfolio/images/projects/about/missionary.jpg"
      assert File.file?(File.join(source, "_site/images/projects/about/missionary.jpg"))
      assert File.file?(File.join(source, "_site/aboutcss/index.html"))
    end
  end

  def test_about_example_is_shared_but_not_published_by_the_lesson
    registry = File.read(File.expand_path("../_projects/.makeprojects", __dir__))
    assert_match(/^lessons\/newbies(?::[a-z,]+)?$/, registry)
    assert_equal File.read(File.join(ABOUT_PROJECT, "examples/about.md")), File.read(File.join(PROJECT, "pages/about.md"))
    Dir.mktmpdir("about-publication-") do |destination|
      publish_about(destination)
      assert File.file?(File.join(destination, "_includes/projects/about/about-example.html"))
      assert_equal File.binread(File.join(ABOUT_PROJECT, "about-images/familytree.png")),
                   File.binread(File.join(destination, "images/projects/about/familytree.png"))
      refute Dir.exist?(File.join(destination, "navigation"))
    end
  end

  def test_pages_does_not_enable_the_portfolio_system
    registry = File.read(File.expand_path("../_projects/.makeprojects", __dir__))
    refute_match(/^systems\/portfolio(?::[a-z,]+)?$/, registry)
  end
end
