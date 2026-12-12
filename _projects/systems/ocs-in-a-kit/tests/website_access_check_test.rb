# frozen_string_literal: true

require "minitest/autorun"
require "open3"
require "tmpdir"
require "yaml"

class WebsiteAccessCheckTest < Minitest::Test
  WORKFLOW = File.expand_path("../../../../.github/workflows/website-integration-check.yml", __dir__)
  SCRIPT = YAML.load_file(WORKFLOW).fetch("jobs").fetch("check-access")
               .fetch("steps").last.fetch("run")

  def run_check(default_branch: "main", fail_api: false)
    Dir.mktmpdir do |dir|
      gh = File.join(dir, "gh")
      File.write(gh, <<~SH)
        #!/bin/sh
        if [ "$FAIL_API" = "yes" ]; then
          echo "API unavailable" >&2
          exit 1
        fi
        case "$2" in
          repos/Open-Coding-Society/website) echo "$DEFAULT_BRANCH" ;;
          repos/Open-Coding-Society/website/git/ref/heads/main) echo "target-revision" ;;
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
        "FAIL_API" => fail_api ? "yes" : "no"
      }
      output, error, status = Open3.capture3(env, "bash", "-c", SCRIPT)
      [output, error, status, File.exist?(summary) ? File.read(summary) : nil]
    end
  end

  def test_records_both_revisions_after_checking_access
    _, error, status, summary = run_check

    assert status.success?, error
    assert_includes summary, "pages-revision"
    assert_includes summary, "target-revision"
    assert_includes summary, "No files were generated or changed"
  end

  def test_rejects_an_unexpected_default_branch
    output, _, status, summary = run_check(default_branch: "other")

    refute status.success?
    assert_includes output, "default branch is not main"
    assert_nil summary
  end

  def test_api_failure_does_not_report_success
    _, error, status, summary = run_check(fail_api: true)

    refute status.success?
    assert_includes error, "API unavailable"
    assert_nil summary
  end
end
