# /capstone/teams.json (pages/teams.json), the capstone teams the Calls system links a team's call
# to, built in a temporary Jekyll site with this system's catalog generator (loaded once, here) and
# fixture projects.
#
#   LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 bundle exec ruby _projects/systems/capstone/tests/test_teams_json.rb
require "minitest/autorun"
require "jekyll"
require "json"
require "tmpdir"
require "fileutils"
require "yaml"
require_relative "../plugins/capstone"

class TeamsJsonTest < Minitest::Test
  SYSTEM = File.expand_path("..", __dir__)

  def project(title, extra = {}, page = {})
    {
      "layout" => "post", "title" => title, "permalink" => "/capstone/2026/#{title.downcase.tr(' ', '-')}/",
      "capstone_project" => { "course" => "CSA", "school_year" => "2026-2027", "team" => ["Ada Student", "Grace Student"] }.merge(extra)
    }.merge(page)
  end

  # Builds the site from the given posts (front matter each) and reads the page's JSON.
  def teams(posts)
    Dir.mktmpdir("capstone-teams-") do |source|
      FileUtils.cp(File.join(SYSTEM, "pages/teams.json"), File.join(source, "teams.json"))
      FileUtils.mkdir_p(File.join(source, "_posts"))
      posts.each_with_index do |data, index|
        File.write(File.join(source, "_posts/2026-09-0#{index + 1}-project-#{index}.md"), "#{YAML.dump(data)}---\n")
      end
      site = Jekyll::Site.new(Jekyll.configuration({
        "source" => source, "destination" => File.join(source, "_site"), "config" => [], "quiet" => true, "plugins_dir" => []
      }))
      site.process
      JSON.parse(File.read(File.join(source, "_site/capstone/teams.json")))
    end
  end

  def test_each_team_with_a_group_gives_its_group_title_and_page
    rows = teams([project("Turing", "team_group" => "Team Turing")])
    assert_equal [{ "group" => "Team Turing", "title" => "Turing", "url" => "/capstone/2026/turing/#team-room" }], rows
  end

  def test_projects_without_a_team_group_and_drafts_are_left_out
    rows = teams([
      project("Turing", "team_group" => "Team Turing"),
      project("Hopper"),
      project("Lovelace", { "team_group" => "Team Lovelace" }, "lesson_status" => "draft")
    ])
    assert_equal ["Team Turing"], rows.map { |row| row["group"] }
  end

  def test_the_project_title_from_its_front_matter_wins_and_no_member_is_named
    rows = teams([project("Post title", "team_group" => " Team Turing ", "title" => "Turing Machine")])
    assert_equal({ "group" => "Team Turing", "title" => "Turing Machine", "url" => "/capstone/2026/post-title/#team-room" }, rows.first)
    refute_includes JSON.generate(rows), "Ada Student"
  end

  def test_no_teams_is_an_empty_list
    assert_equal [], teams([project("Hopper")])
  end
end
