require "minitest/autorun"
require "fileutils"
require "jekyll"
require "nokogiri"
require "tmpdir"
require_relative "../../../../scripts/publish_project"

# The OCS VR page (/vrexperience/) and its guides, built by Jekyll from their sources with a baseurl. The page is plain HTML:
# it asks no server anything, and every address that was ever given out still leads somewhere.
class VrExperiencePageTest < Minitest::Test
  ROOT = File.expand_path("../../../..", __dir__)
  PROJECT = File.expand_path("..", __dir__)
  GUIDES = %w[set-up-a-pc build-a-computer build-a-network build-challenges the-internet parallel-computing].freeze
  GODOT = %w[/godot/ /godot/hello-world].freeze
  OLD_WORDS = /missions?|adventures?|assign|your teacher|calendar/i

  def self.site
    @site ||= Dir.mktmpdir("vrexperience-page-").tap do |source|
      Minitest.after_run { FileUtils.remove_entry(source) }
      ProjectPublisher.files(PROJECT, source).each { |from, to| FileUtils.mkdir_p(File.dirname(to)) && FileUtils.cp(from, to) }
      FileUtils.mkdir_p(File.join(source, "_layouts"))
      %w[opencs post].each { |name| File.write(File.join(source, "_layouts/#{name}.html"), "<main>{{ content }}</main>") }
      # Absolute folders: run from the repository, Jekyll would otherwise read its real _layouts.
      Jekyll::Site.new(Jekyll.configuration(
        "source" => source, "destination" => File.join(source, "_site"), "layouts_dir" => File.join(source, "_layouts"),
        "config" => [], "plugins" => [], "quiet" => true, "baseurl" => "/preview", "future" => true
      )).process
    end
  end

  def page(address)
    file = [address, "#{address}.html", "#{address}/index.html"].map { |name| File.join(self.class.site, "_site", name) }.find { |name| File.file?(name) }
    assert file, "#{address} is not built"
    Nokogiri::HTML(File.read(file))
  end

  def links(html)
    html.css("a").map { |link| link["href"] }
  end

  def test_the_page_has_play_build_and_the_lesson_and_nothing_else
    html = page("vrexperience")
    assert_equal ["Play the game", "Build your own game", "The lesson"], html.css("section h2").map(&:text)
    assert_empty html.css("script, style, form, button, [style]")
    assert_equal ["OCS VR"], html.css("h1.ocs__section-title--page").map(&:text), "the site hides any other h1"
    in_order = [GODOT.first, *GUIDES.map { |name| "/vrexperience/adventures/#{name}" }, GODOT.last]
    assert_equal in_order.map { |url| "/preview#{url}" }, links(html), "the guides are in the order to play them"
  end

  def test_there_is_no_link_to_the_lesson_until_it_is_live
    ["vrexperience", *GUIDES.map { |name| "vrexperience/adventures/#{name}" }].each { |address| refute_includes page(address).to_s, "unit-4/build-a-pc", address }
  end

  def test_old_addresses_still_lead_to_the_page
    assert_includes page("vrexperience/adventures").at_css("meta")["content"], "/preview/vrexperience/#adventures"
    assert_includes page("systems/vrexperience/architecture").at_css("meta")["content"], "/preview/vrexperience/"
    assert page("vrexperience").at_css("#adventures")
    GUIDES.each { |name| assert page("vrexperience/adventures/#{name}").at_css("h2"), name }
    assert page("vrexperience/adventures/set-up-a-pc").at_css("#how-to-play"), "it was given out"
  end

  def test_the_guides_link_to_each_other_only_where_there_is_a_page
    GUIDES.each do |name|
      inside = links(page("vrexperience/adventures/#{name}")).select { |url| url.include?("/vrexperience/") }
      inside.each { |url| assert page(url.delete_prefix("/preview/").split("#").first), url }
    end
  end

  def test_a_job_in_the_game_is_a_level_in_everything_people_read
    ["vrexperience", "vrexperience/adventures", *GUIDES.map { |name| "vrexperience/adventures/#{name}" }].each do |address|
      assert_empty page(address).text.scan(OLD_WORDS), address
    end
    Dir.glob(File.join(PROJECT, "{pages,posts}/*.md")).each do |file|
      front = SafeYAML.load(File.read(file).split("---", 3)[1])
      assert_empty front.values_at("title", "description").join(" ").scan(OLD_WORDS), file
    end
  end

  def test_the_guides_use_pictures_that_are_in_the_repository
    GUIDES.each do |name|
      page("vrexperience/adventures/#{name}").css("img").each do |img|
        assert File.file?(File.join(PROJECT, "images", File.basename(img["src"]))), img["src"]
        refute_empty img["alt"]
      end
    end
  end
end
