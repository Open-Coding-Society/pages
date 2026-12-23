require "minitest/autorun"
require_relative "test_support/repo_docs_helper"

# The header at the top of an imported document: `# Title`, a description and `- key: value` lines.
class RepoDocsHeaderTest < Minitest::Test
  PATH = "docs/ai/a.md".freeze

  PROBLEMS = {
    "front matter" => ["---\ntitle: x\n---\n# T\nD\n", "#{PATH}:1: this file has front matter; imported documents start with `# Title`"],
    "no title" => ["Intro\n- permalink: /spring/a/\n", "#{PATH}:1: start the document with `# Title` (found \"Intro\")"],
    "an empty file" => ["", "#{PATH}:1: start the document with `# Title` (found \"\")"],
    "no description" => ["# T\n\n- permalink: /spring/a/\n", "#{PATH}:2: add a one-line description under the title"],
    "no permalink" => ["# T\nDesc\n\nBody\n", "#{PATH}:1: add `- permalink: /prefix/name/` to the header"],
    "an unknown key" => ["# T\nDesc\n- permalink: /spring/a/\n- week: 4\n",
                         "#{PATH}:4: unknown header key `week`; the keys are `permalink` and `courses`"],
    "course instead of courses" => ["# T\nDesc\n- permalink: /spring/a/\n- course: {csa: {week: 4}}\n",
                                    "#{PATH}:4: unknown header key `course`; the keys are `permalink` and `courses` (`courses` takes the course and its week"],
    "a repeated key" => ["# T\nDesc\n- permalink: /spring/a/\n- permalink: /spring/b/\n", "#{PATH}:4: `permalink` is listed twice"],
    "text after the keys" => ["# T\nDesc\n- permalink: /spring/a/\nMore text\n",
                              "#{PATH}:4: write the description before the `- key: value` lines"],
    "no blank line before a heading" => ["# T\nDesc\n- permalink: /spring/a/\n## Next\n",
                                         "#{PATH}:4: end the header with a blank line before this line"],
    "a bullet that is not key: value" => ["# T\nDesc\n- Permalink: /spring/a/\n",
                                          "#{PATH}:3: header lines are `- key: value` (found \"- Permalink: /spring/a/\")"],
    "a permalink without a leading slash" => ["# T\nDesc\n- permalink: spring/a\n",
                                              "#{PATH}:3: `permalink` must be a path such as /spring/ai/name/ (found \"spring/a\")"],
    "courses that is not a map" => ["# T\nDesc\n- permalink: /spring/a/\n- courses: csa\n",
                                    "#{PATH}:4: `courses` must look like {csa: {week: 4}} (found \"csa\")"],
    "a week that is not a number" => ["# T\nDesc\n- permalink: /spring/a/\n- courses: {csa: {week: soon}}\n",
                                      "#{PATH}:4: `courses` must look like {csa: {week: 4}} (found {"],
    "courses that is not YAML" => ["# T\nDesc\n- permalink: /spring/a/\n- courses: {csa:\n", "#{PATH}:4: `courses` is not valid YAML:"],
    "Liquid in the title" => ["# Using {{ x }}\nDesc\n- permalink: /spring/a/\n", "#{PATH}:1: the title must not contain {{ or {%"],
    "Liquid in the description" => ["# T\nUses {% if x %}\n- permalink: /spring/a/\n", "#{PATH}:2: the description must not contain {{ or {%"]
  }.freeze

  def parse(text)
    RepoDocs::Header.parse(text.split("\n", -1), path: PATH)
  end

  def test_reads_the_title_description_permalink_and_where_the_body_starts
    header = parse("# House model\nHow requests are routed.\n- permalink: /spring/ai/house/\n\n\n## First\nText\n")

    assert_equal "House model", header.title
    assert_equal "How requests are routed.", header.description
    assert_equal "/spring/ai/house/", header.permalink
    assert_nil header.courses
    assert_equal 5, header.body_start, "the body starts at the first line after the blank lines (0-based)"
  end

  def test_titles_and_descriptions_are_plain_text
    header = parse("# The **House** `model` [guide](guide.md)\nUses __bold__ and `code`\ntext.\n- permalink: /spring/a/\n\nBody")

    assert_equal "The House model guide", header.title
    assert_equal "Uses bold and code text.", header.description, "a description can run over several lines"
  end

  def test_courses_takes_the_course_and_week_with_or_without_quotes
    ["{csa: {week: 4}}", "{'csa': {'week': 4}}"].each do |value|
      header = parse("# T\nDesc\n- permalink: /spring/a/\n- courses: #{value}\n\nBody")

      assert_equal({ "csa" => { "week" => 4 } }, header.courses, value)
    end
  end

  def test_every_problem_names_the_file_and_line
    PROBLEMS.each do |label, (text, message)|
      error = assert_raises(RepoDocs::Error, label) { parse(text) }

      assert_includes error.message, message, label
    end
  end
end
