require 'minitest/autorun'
require 'json'
require 'liquid'
require 'nokogiri'

# Render the real Profile sources without building unrelated course documents.
class ProfileSourceInclude < Liquid::Tag
  DIRECTORY = File.expand_path('../_projects/systems/profile/_includes', __dir__)

  def initialize(name, markup, tokens)
    super
    @path = markup.strip
    @filename = @path.delete_prefix('projects/profile/')
    # Other systems' includes (Onboarding's evidence card) are not what these tests check.
    return unless profile_include?
    raise 'Unexpected Profile include' unless %w[profile-gist-connection.html profile-ai-connections.html
                                                 profile-ocs-ai.html].include?(@filename)
  end

  def profile_include?
    @path.start_with?('projects/profile/')
  end

  def render(context)
    return '' unless profile_include?

    Liquid::Template.parse(File.read(File.join(DIRECTORY, @filename))).render!(context)
  end
end

Liquid::Template.register_tag('include', ProfileSourceInclude)

class AiProfileLayoutTest < Minitest::Test
  PROFILE = File.expand_path('../_projects/systems/profile', __dir__)

  def render_profile(spring, site = {})
    source = File.read(File.join(PROFILE, 'index.md')).sub(/\A---\s*\n.*?\n---\s*\n/m, '')
    Liquid::Template.parse(source, error_mode: :strict).render!(
      'site' => { 'spring' => spring, 'baseurl' => '/preview', 'data' => {} }.merge(site)
    )
  end

  def test_spring_profile_has_independent_ai_forms_after_gist
    html = render_profile(true)
    document = Nokogiri::HTML.fragment(html)
    assert_equal 1, document.css('#ai-connections').size
    assert_equal 3, document.css('#ai-connections form[data-ai-form]').size
    assert_empty document.css('#profileSettingsForm [data-ai-form]')
    assert_operator html.index('id="github"'), :<, html.index('id="ai-connections"')
    assert_equal 'OCS Intelligence', document.at_css('#ai-ocs-heading').text.strip
    assert_includes document.at_css("label[for='ai-ocs-key']").text, 'OCS Intelligence API key'
    %w[gemini groq ocs].each do |provider|
      input = document.at_css("#ai-#{provider}-key")
      assert_equal 'password', input['type']
      assert_equal 'off', input['autocomplete']
      assert input.key?('disabled')
      assert document.at_css("label[for='ai-#{provider}-key']")
    end
    assert_includes html, '/preview/assets/js/projects/profile/ai-connections.js'
    assert_includes html, "import { javaURI, fetchOptions } from '/preview/assets/js/api/config.js'"
    assert_includes html, '{ javaURI, fetchOptions }'
  end

  def test_flask_only_profile_has_no_ai_or_gist_controls_or_starter
    html = render_profile(false)
    refute_includes html, 'ai-connections'
    refute_includes html, 'initAiConnections'
    refute_includes html, 'gist-connection'
    assert_includes html, 'profileSettingsForm'
  end

  def test_missing_spring_setting_keeps_education_defaults
    assert_includes render_profile(nil), 'id="ai-connections"'
  end

  def test_shared_controls_and_direct_key_links
    document = Nokogiri::HTML.fragment(render_profile(true))
    assert document.at_css('#ai-connections.ocs__card')
    assert_equal 3, document.css('#ai-connections .ocs__status-pill[data-ai-state]').size
    assert_equal 3, document.css('#ai-connections .hidden[data-ai-disconnect]').size
    assert document.at_css('a[href="https://aistudio.google.com/api-keys"]')
    assert document.at_css('a[href="https://console.groq.com/keys"]')
    assert document.at_css('[data-ai-provider="ocs"] a[href="/preview/capstone/ocs-intelligence/"]')
    assert_empty document.css('#ai-connections style, #ai-connections [style]')
  end

  def test_ocs_key_points_to_the_ocs_ai_card_when_the_site_has_one
    document = Nokogiri::HTML.fragment(render_profile(true, 'ocs_ai_url' => 'https://ai.example.test'))
    assert document.at_css('#ocs-ai')
    assert document.at_css('[data-ai-provider="ocs"] a[href="#ocs-ai"]')
  end

  def test_existing_distribution_publishes_ai_sources_without_parent_imports
    manifest = JSON.parse(File.read(File.join(PROFILE, 'distribution.json')))
    assert_equal true, manifest.fetch('standard')
    assert_includes manifest.fetch('files'), { 'source' => 'js', 'destination' => 'assets/js/profile' }
    source = File.read(File.join(PROFILE, 'js/ai-connections.js'))
    refute_match(/import .*['"]\.\.\//, source)
  end
end
