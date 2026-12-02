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

  def test_about_lesson_displays_the_flag_data_with_blank_lines
    path = File.join(ROOT, "_projects/lessons/newbies/notebooks/2026-12-02-about-builder-lesson.ipynb")
    notebook = JSON.parse(File.read(path))
    cell = notebook.fetch("cells").map { |entry| entry.fetch("source").join }
      .find { |source| source.include?("{% capture code3 %}") }
    code = cell.match(/\{% capture code3 %\}\s*\n(.*?)\{% endcapture %\}/m)[1]
    result = run_runner(code, execute: true)
    assert_equal code.strip, result.fetch("editorCode")
    assert_match(/\AFlags load from https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/\n\n\[/, result.fetch("output"))
    assert_includes result.fetch("output"), "California - forever"
  end
end
