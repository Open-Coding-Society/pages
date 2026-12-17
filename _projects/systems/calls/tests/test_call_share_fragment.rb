require "minitest/autorun"
require "jekyll"
require "json"
require "nokogiri"
require "tmpdir"

# Share this box in my call on a lesson runner (_includes/runners/fragments/call-share.html), rendered
# by Jekyll's Liquid in strict mode for each way _config.yml can set it. Where calls can run it is one
# button and a click handler that loads everything on a press, so a lesson page loads nothing and asks
# Spring nothing until then; a Flask-only site, or calls off, gets nothing at all.
class CallShareFragmentTest < Minitest::Test
  PROJECT = File.expand_path("..", __dir__)
  FRAGMENT = File.expand_path("../../../../_includes/runners/fragments/call-share.html", __dir__)
  WORDS = SafeYAML.load_file(File.join(PROJECT, "data/in_call.yml"))

  def render(config)
    Dir.mktmpdir("call-share-") do |source|
      site = Jekyll::Site.new(Jekyll.configuration({
        "source" => source, "destination" => File.join(source, "_site"), "config" => [], "plugins_dir" => [],
        "quiet" => true, "baseurl" => "/preview", "liquid" => { "error_mode" => "strict" }
      }.merge(config)))
      site.data = { "projects" => { "calls" => { "in_call" => WORDS } } }
      Liquid::Template.parse(File.read(FRAGMENT), error_mode: :strict).render!(site.site_payload, registers: { site: site })
    end
  end

  def test_flask_only_or_calls_off_renders_nothing
    [{}, { "spring" => false }, { "calls" => { "enabled" => true }, "spring" => false },
     { "calls" => { "enabled" => false } }, { "calls" => { "enabled" => "true" } }].each do |config|
      assert_equal "", render(config).strip, config.inspect
    end
  end

  def test_where_calls_run_it_is_one_button_whose_press_loads_everything
    [{ "calls" => { "enabled" => true } }, { "calls" => { "enabled" => true }, "spring" => true }].each do |config|
      fragment = Nokogiri::HTML.fragment(render(config))
      buttons = fragment.css("button")
      assert_equal 1, buttons.size, config.inspect
      assert_equal "open", buttons.first["data-call-share"]
      assert_equal %w[ocs__btn small ocs__btn--icon], buttons.first["class"].split, "an icon button spaces its icon from its words"
      assert_empty buttons.first.css("span"), "a theme preset recolors spans inside a button"
      assert_equal WORDS["share"]["button"], buttons.first.text.strip
      script = fragment.css("script")
      assert_equal 1, script.size
      assert_equal "module", script.first["type"]
      text = script.first.text
      refute_match(/^\s*import\s/, text, "no import runs at page load")
      assert_match(/addEventListener\('click'/, text)
      assert_includes text, "import('/preview/assets/js/projects/calls/safe-share.js')"
      assert_includes text, "import('/preview/assets/js/api/config.js')"
      refute_includes text, "fetch(", "nothing asks Spring at page load"
      assert_equal WORDS["share"], JSON.parse(text[/const words = (\{.*\});/, 1])
    end
  end
end
