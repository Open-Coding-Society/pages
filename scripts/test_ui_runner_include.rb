require "minitest/autorun"
require "jekyll"
require "json"
require "nokogiri"
require "open3"

class UiRunnerIncludeTest < Minitest::Test
  ROOT = File.expand_path("..", __dir__)

  def run_runner(code, execute: false)
    site = Jekyll::Site.new(Jekyll.configuration(
      "source" => ROOT, "destination" => File.join(ROOT, "_site"),
      "config" => [], "plugins_dir" => [], "quiet" => true
    ))
    page = { "permalink" => "/test/" }
    payload = site.site_payload
    payload["page"] = page
    payload["test_code"] = code
    html = Liquid::Template.parse(
      '{% include runners/ui.html runner_id="test" code=test_code %}',
      error_mode: :strict
    ).render!(payload, registers: { site: site, page: page })
    fragment = Nokogiri::HTML.fragment(html)
    runner = fragment.at_css("#ui-runner-test")
    script = fragment.at_css('script[type="module"]').text
    javascript = <<~'JS'
      const vm = require('node:vm');
      const input = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
      let editorCode;
      class BaseRunner {
        initializeEditor(options) { editorCode = options.defaultCode; return {}; }
        setOutputHeight() {}
        bindEditorButtons() {}
        bindButton() {}
        bindShortcut() {}
      }
      class UiExecutor {}
      const runner = {
        dataset: { defaultCode: input.defaultCode, storageKey: 'test' },
        querySelector() { return {}; }
      };
      vm.runInNewContext(input.script.replace(/^import .*;\s*$/m, ''), {
        BaseRunner, UiExecutor, document: { getElementById() { return runner; } }
      });
      let output;
      if (input.execute) {
        const outputElement = { appendChild(element) { output = element.textContent; } };
        vm.runInNewContext(editorCode, {
          outputElement, document: { createElement() { return {}; } }
        });
      }
      process.stdout.write(JSON.stringify({ editorCode, output }));
    JS
    input = { defaultCode: runner["data-default-code"], script: script, execute: execute }
    stdout, stderr, status = Open3.capture3("node", "-e", javascript, stdin_data: JSON.generate(input))
    assert status.success?, stderr
    JSON.parse(stdout)
  end

  def test_code_round_trips_through_the_rendered_runner
    code = <<~'JS'
      const message = `Value: ${name}`;
      const html = '</script> "quoted" & more';
      const lines = 'first\n\nsecond';
    JS
    assert_equal code.strip, run_runner(code).fetch("editorCode")
  end

  def test_runner_preserves_newline_escapes_for_execution
    code = <<~'JS'
      const container = document.createElement('pre');
      container.textContent = 'Flags\n\n[California]';
      outputElement.appendChild(container);
    JS
    result = run_runner(code, execute: true)
    assert_equal code.strip, result.fetch("editorCode")
    assert_equal "Flags\n\n[California]", result.fetch("output")
  end
end
