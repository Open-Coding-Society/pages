# frozen_string_literal: true

require "minitest/autorun"
require "open3"
require "tmpdir"
require "yaml"

class DerivativeAccessCheckTest < Minitest::Test
  ROOT = File.expand_path("../../../..", __dir__)
  TARGETS = %w[website business education].freeze

  def steps_for(target)
    YAML.load_file(File.join(ROOT, ".github/workflows/#{target}-transfer.yml"))
        .fetch("jobs").fetch("prepare").fetch("steps")
  end

  def run_check(target, default_branch: "main", fail_endpoint: "")
    script = steps_for(target).find { |step| step["name"] == "Check #{target.capitalize} access" }.fetch("run")
    Dir.mktmpdir do |dir|
      gh = File.join(dir, "gh")
      File.write(gh, <<~SH)
        #!/bin/sh
        if [ "$2" = "$FAIL_ENDPOINT" ]; then
          echo "API unavailable" >&2
          exit 1
        fi
        case "$2" in
          "repos/Open-Coding-Society/$TARGET_NAME") echo "$DEFAULT_BRANCH" ;;
          "repos/Open-Coding-Society/$TARGET_NAME/git/ref/heads/main") echo "target-revision" ;;
          *) echo "Unexpected API request: $2" >&2; exit 1 ;;
        esac
      SH
      File.chmod(0o755, gh)
      summary = File.join(dir, "summary")
      env = {
        "PATH" => "#{dir}:#{ENV.fetch("PATH")}",
        "PAGES_REVISION" => "pages-revision",
        "GITHUB_STEP_SUMMARY" => summary,
        "DEFAULT_BRANCH" => default_branch,
        "TARGET_NAME" => target,
        "FAIL_ENDPOINT" => fail_endpoint
      }
      output, error, status = Open3.capture3(env, "bash", "-c", script)
      [output, error, status, File.exist?(summary) ? File.read(summary) : nil]
    end
  end

  def test_checks_the_selected_target_before_checkout
    TARGETS.each do |target|
      steps = steps_for(target)
      token = steps.index { |step| step["id"] == "app-token" }
      check = steps.index { |step| step["name"] == "Check #{target.capitalize} access" }
      checkout = steps.index { |step| step["name"] == "Check out #{target.capitalize} main" }
      assert_equal target, steps[token].dig("with", "repositories")
      assert_equal "write", steps[token].dig("with", "permission-contents")
      assert_equal "${{ steps.app-token.outputs.token }}", steps[check].dig("env", "GH_TOKEN")
      assert_operator token, :<, check
      assert_operator check, :<, checkout
      assert steps.any? { |step| step["if"] == "failure() && steps.app-token.outcome == 'failure'" }

      _, error, status, summary = run_check(target)
      assert status.success?, error
      assert_includes summary, "pages-revision"
      assert_includes summary, "Open-Coding-Society/#{target}"
      assert_includes summary, "target-revision"
    end
  end

  def test_rejects_an_unexpected_default_branch
    TARGETS.each do |target|
      output, _, status, summary = run_check(target, default_branch: "other")
      refute status.success?
      assert_includes output, "default branch is not main"
      assert_nil summary
    end
  end

  def test_api_failure_identifies_target_and_never_reports_success
    TARGETS.each do |target|
      ["repos/Open-Coding-Society/#{target}", "repos/Open-Coding-Society/#{target}/git/ref/heads/main"].each do |endpoint|
        output, error, status, summary = run_check(target, fail_endpoint: endpoint)
        refute status.success?
        assert_includes error, "API unavailable"
        assert_includes output, "Open-Coding-Society/#{target}"
        assert_nil summary
      end
    end
  end
end
