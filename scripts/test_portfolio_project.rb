require "minitest/autorun"
require "jekyll"
require "tmpdir"
require_relative "publish_project"

class PortfolioProjectTest < Minitest::Test
  PROJECT = File.expand_path("../_projects/systems/portfolio", __dir__)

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
      assert File.file?(File.join(source, "_site/about/index.html"))
      assert File.file?(File.join(source, "_site/aboutcss/index.html"))
    end
  end

  def test_pages_does_not_enable_the_portfolio_system
    registry = File.read(File.expand_path("../_projects/.makeprojects", __dir__))
    refute_match(/^systems\/portfolio(?::dev)?$/, registry)
  end
end
