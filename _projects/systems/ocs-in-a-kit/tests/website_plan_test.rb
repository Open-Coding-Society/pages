# frozen_string_literal: true

require "minitest/autorun"
require "open3"
require "tmpdir"

class WebsitePlanTest < Minitest::Test
  SCRIPT = File.expand_path("../scripts/website_plan.rb", __dir__)

  def test_plan_is_read_only_and_identifies_unresolved_construction_work
    Dir.mktmpdir do |directory|
      output, error, status = Open3.capture3("ruby", SCRIPT, chdir: directory)

      assert status.success?, error
      assert_empty error
      assert_includes output, "READ ONLY"
      assert_includes output, "_projects/.makeprojects"
      assert_includes output, "_config.yml"
      assert_includes output, "not an approved manifest"
      assert_empty Dir.children(directory)
    end
  end

  def test_unimplemented_build_options_are_rejected
    output, error, status = Open3.capture3("ruby", SCRIPT, "--build")

    refute status.success?
    assert_empty output
    assert_includes error, "not implemented"
  end
end
