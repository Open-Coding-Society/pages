# The GitHub loop's words that live in more than one place (docs/github-loop.md): the brief's words in the lobby
# panel and the Repo tab, the Next steps words the team room and calls' agenda both put on a line, and the kit's
# GitHub reasons that capstone pages copy because they have no calls registry to ask.
#
#   LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 bundle exec ruby _projects/systems/capstone/tests/test_github_loop.rb
require "minitest/autorun"
require "yaml"

class GitHubLoopWordsTest < Minitest::Test
  SYSTEM = File.expand_path("..", __dir__)
  CALLS = File.expand_path("../calls", SYSTEM)

  def read(path)
    YAML.safe_load(File.read(path, encoding: "UTF-8"))
  end

  def repo_tab = read(File.join(SYSTEM, "data/team_room_sections/repo.yml"))
  def previously = read(File.join(SYSTEM, "data/call_panels/previously.yml"))
  def loop_words = read(File.join(SYSTEM, "data/github_loop.yml"))
  def agenda = read(File.join(CALLS, "data/call_panels/agenda.yml"))

  def kit_reason(code)
    read(File.join(CALLS, "data/reasons/#{code}.yml")).fetch("text")
  end

  def test_the_lobby_and_the_repo_tab_draw_the_brief_in_the_same_words
    assert_equal repo_tab.dig("text", "brief"), previously.dig("text", "brief")
  end

  def test_the_team_rooms_next_steps_label_is_the_agendas_section_label
    section = agenda.fetch("sections").find { |item| item["key"] == agenda.fetch("issues_section") }
    refute_nil section, "agenda.yml's issues_section names one of its sections"
    assert_equal section.fetch("label"), repo_tab.dig("text", "next_steps_label")
  end

  def test_a_next_steps_line_reads_and_files_the_same_in_the_team_room_and_the_call
    %w[not_on_github open_as_issue open_as_issue_label issue_body].each do |key|
      assert_equal agenda.dig("text", key), repo_tab.dig("text", key), key
    end
  end

  def test_the_briefs_reasons_are_the_kits
    reasons = repo_tab.dig("text", "brief", "reasons")
    refute_empty reasons
    reasons.each { |code, text| assert_equal kit_reason(code), text, code }
  end

  def test_waiting_on_yous_reasons_are_the_kits
    reasons = loop_words.fetch("reasons")
    assert_equal %w[GITHUB_BUSY GITHUB_OFF GITHUB_UNREACHABLE], reasons.keys.sort
    reasons.each { |code, text| assert_equal kit_reason(code), text, code }
  end
end
