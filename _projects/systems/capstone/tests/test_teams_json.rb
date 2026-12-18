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

  # Builds the site from the given posts (front matter each, or [front matter, body]) and the given
  # capstone data files (name => mapping, as _data/projects/capstone/<name>.yml), and reads the page's JSON.
  def teams(posts, data = {})
    Dir.mktmpdir("capstone-teams-") do |source|
      FileUtils.cp(File.join(SYSTEM, "pages/teams.json"), File.join(source, "teams.json"))
      FileUtils.mkdir_p(File.join(source, "_posts"))
      FileUtils.mkdir_p(File.join(source, "_data/projects/capstone"))
      data.each { |name, mapping| File.write(File.join(source, "_data/projects/capstone/#{name}.yml"), YAML.dump(mapping)) }
      posts.each_with_index do |post, index|
        front, body = post.is_a?(Array) ? post : [post, ""]
        File.write(File.join(source, "_posts/2026-09-0#{index + 1}-project-#{index}.md"), "#{YAML.dump(front)}---\n#{body}")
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

  # The GitHub loop: a team's repo (owner/name) and board, links only, read strictly.
  def test_a_repository_link_gives_the_repo_and_a_board_link_the_board
    rows = teams([
      project("Turing", "team_group" => "Team Turing", "links" => { "repository" => "https://github.com/ocs-demo/turing.git" }),
      [project("Jarvis", "team_group" => "Jarvis3000"), "{% assign data = site.data.projects.capstone.jarvis_infograph %}\n{{ data.Repo }}\n"]
    ], {
      "jarvis_infograph" => { "Repo" => "https://github.com/Arnav210/Jarvis3000", "Board" => { "url" => "https://github.com/users/Arnav210/projects/3" } }
    })
    turing = rows.find { |row| row["group"] == "Team Turing" }
    jarvis = rows.find { |row| row["group"] == "Jarvis3000" }
    assert_equal "ocs-demo/turing", turing["repo"]
    refute turing.key?("board")
    assert_equal "Arnav210/Jarvis3000", jarvis["repo"]
    assert_equal "https://github.com/users/Arnav210/projects/3", jarvis["board"]
  end

  def test_a_repository_mapping_with_a_url_counts_and_the_front_matter_link_wins
    rows = teams([
      [project("Library", "team_group" => "FOPL", "links" => { "repository" => "https://github.com/FOPL-Team-2026/site" }),
       "{% assign fopl = site.data.projects.capstone.fopl %}"],
      [project("Planner", "team_group" => "Planner"), "{% assign planner = site.data.projects.capstone.planner %}"]
    ], {
      "fopl" => { "Repository" => { "url" => "https://github.com/FOPL-Team-2026/bb-pages" }, "Board" => { "url" => "https://github.com/nathantrieu360/apcspteam/issues" } },
      "planner" => { "Repository" => { "url" => "https://github.com/ocs-demo/planner/" } }
    })
    assert_equal "FOPL-Team-2026/site", rows.find { |row| row["group"] == "FOPL" }["repo"]
    assert_equal "https://github.com/nathantrieu360/apcspteam/issues", rows.find { |row| row["group"] == "FOPL" }["board"]
    assert_equal "ocs-demo/planner", rows.find { |row| row["group"] == "Planner" }["repo"]
  end

  def test_without_a_repository_link_the_frontend_then_the_backend_is_offered
    rows = teams([
      project("Split", "team_group" => "Split", "links" => { "frontend" => "https://github.com/ocs-demo/split-frontend", "backend" => "https://github.com/ocs-demo/split-backend" }),
      project("Branch", "team_group" => "Branch", "links" => { "frontend" => "https://github.com/ocs-demo/branch/tree/feature", "backend" => "https://github.com/ocs-demo/branch-api" })
    ])
    assert_equal "ocs-demo/split-frontend", rows.find { |row| row["group"] == "Split" }["repo"]
    assert_equal "ocs-demo/branch-api", rows.find { |row| row["group"] == "Branch" }["repo"]
  end

  def test_a_project_without_a_repo_or_board_has_neither_key
    rows = teams([project("Hopper Team", "team_group" => "Team Hopper")])
    assert_equal ["group", "title", "url"], rows.first.keys.sort
  end

  def test_anything_but_a_github_repo_or_board_address_is_left_out
    rows = teams([
      project("Gitlab", "team_group" => "Gitlab", "links" => { "repository" => "https://gitlab.com/ocs-demo/turing" }),
      project("Deep", "team_group" => "Deep", "links" => { "repository" => "https://github.com/ocs-demo/turing/tree/main" }),
      [project("Odd", "team_group" => "Odd"), "{% assign odd = site.data.projects.capstone.odd %}"],
      [project("Script", "team_group" => "Script"), "{% assign script = site.data.projects.capstone.script %}"]
    ], {
      "odd" => { "Repo" => "https://github.com/../../etc", "Board" => { "url" => "https://github.com/orgs/x/projects/1?q=<script>" } },
      "script" => { "Repo" => "javascript:alert(1)", "Board" => { "url" => "https://example.com/board" } }
    })
    rows.each do |row|
      refute row.key?("repo"), row.inspect
      refute row.key?("board"), row.inspect
    end
    assert_equal 4, rows.size
  end
end
