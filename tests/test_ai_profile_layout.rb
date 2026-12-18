require 'minitest/autorun'
require 'json'
require 'liquid'
require 'nokogiri'

# Render the real Profile sources without building unrelated course documents.
class ProfileSourceInclude < Liquid::Tag
  DIRECTORY = File.expand_path('../_projects/systems/profile/_includes', __dir__)

  def initialize(name, markup, tokens)
    super
    name = markup.strip
    @filename = case name
                when 'projects/profile/profile-gist-connection.html', 'projects/profile/profile-ai-connections.html',
                     'projects/profile/profile-ocs-ai.html', 'projects/profile/profile-security.html',
                     'projects/profile/profile-login-locks.html'
                  File.join(DIRECTORY, name.delete_prefix('projects/profile/'))
                when 'projects/onboarding/profile-evidence.html'
                  File.expand_path('../_projects/systems/onboarding/_includes/profile-evidence.html', __dir__)
                when 'projects/calls/sound-and-vibration.html'
                  File.expand_path('../_projects/systems/calls/_includes/sound-and-vibration.html', __dir__)
                else
                  raise "Unexpected Profile include: #{name}"
                end
  end

  def render(context)
    Liquid::Template.parse(File.read(@filename)).render!(context)
  end
end

Liquid::Template.register_tag('include', ProfileSourceInclude)

class AiProfileLayoutTest < Minitest::Test
  PROFILE = File.expand_path('../_projects/systems/profile', __dir__)

  # calls_system: false is a site without the Calls system, like the Profile-only site
  # scripts/test_system_project_distribution.rb builds: no Calls data and no Calls includes.
  def render_profile(spring, courses_enabled: nil, calls_system: true)
    source = File.read(File.join(PROFILE, 'index.md')).sub(/\A---\s*\n.*?\n---\s*\n/m, '')
    data = calls_system ? { 'projects' => { 'calls' => { 'calls' => {} } } } : {}
    Liquid::Template.parse(source, error_mode: :strict).render!(
      'site' => { 'spring' => spring, 'courses_enabled' => courses_enabled, 'baseurl' => '/preview', 'data' => data }
    )
  end

  def test_spring_profile_has_independent_ai_forms_after_gist
    html = render_profile(true)
    document = Nokogiri::HTML.fragment(html)
    assert_equal 1, document.css('#ai-connections').size
    assert_equal 2, document.css('#ai-connections form[data-ai-form]').size
    assert_empty document.css('#profileSettingsForm [data-ai-form]')
    assert_operator html.index('id="github"'), :<, html.index('id="ai-connections"')
    %w[gemini groq].each do |provider|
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

  def test_spring_profile_has_a_hidden_security_card_built_from_ocs_grammar
    html = render_profile(true)
    document = Nokogiri::HTML.fragment(html)
    card = document.at_css('section#security.ocs__card')
    assert card
    assert card.key?('hidden'), 'the starter shows it once Spring answers'
    assert card.at_css('table.ocs__table tbody[data-security-events]')
    assert card.at_css('.ocs__status-pill[data-security-state]')
    assert card.at_css('a[href="/preview/support?topic=reset"]')
    assert_empty document.css('#security style, #security [style]')
    assert_includes html, '/preview/assets/js/projects/profile/profile-security.js'
    assert_includes html, "import { javaURI, fetchOptions } from '/preview/assets/js/api/config.js'"
    refute_includes render_profile(false), 'id="security"'
  end

  # Calls' Sounds and vibration card keeps this browser's own choices, so every site shows it,
  # a Flask-only one too, and it reads no backend's address.
  def test_sounds_and_vibration_card_shows_on_every_site
    [true, false, nil].each do |spring|
      html = render_profile(spring)
      assert Nokogiri::HTML.fragment(html).at_css('#callsSoundsCard[data-call="sounds"]'), "spring: #{spring.inspect}"
      assert_includes html, '/preview/assets/js/projects/calls/sound-and-vibration.js'
    end
    card = File.read(File.expand_path('../_projects/systems/calls/_includes/sound-and-vibration.html', __dir__))
    refute_includes card, 'config.js'
  end

  # A site without the Calls system still builds Profile, with no Sounds and vibration card.
  def test_profile_without_the_calls_system_leaves_the_sounds_card_out
    [true, false].each do |spring|
      html = render_profile(spring, calls_system: false)
      assert_includes html, 'profileSettingsForm'
      refute Nokogiri::HTML.fragment(html).at_css('#callsSoundsCard'), "spring: #{spring.inspect}"
      refute_includes html, 'sound-and-vibration'
    end
  end

  def test_spring_profile_has_a_hidden_locked_accounts_card_built_from_ocs_grammar
    html = render_profile(true)
    document = Nokogiri::HTML.fragment(html)
    card = document.at_css('section#login-locks.ocs__card')
    assert card
    assert card.key?('hidden'), 'shown only when Spring lists the locks, which it does for staff'
    assert card.at_css('table.ocs__table tbody[data-locks-list]')
    assert card.at_css('button.ocs__btn[data-locks-refresh]')
    assert_empty document.css('#login-locks style, #login-locks [style]')
    assert_includes html, '/preview/assets/js/projects/profile/profile-login-locks.js'
    refute_includes render_profile(false), 'id="login-locks"'
  end

  def test_missing_spring_setting_keeps_education_defaults
    assert_includes render_profile(nil), 'id="ai-connections"'
  end

  def test_profile_without_courses_omits_school_and_classes
    html = render_profile(true, courses_enabled: false)
    document = Nokogiri::HTML.fragment(html)
    %w[profileSchool schoolChangeInput sidChangeInput classesContainer profileCourses].each do |id|
      assert_nil document.at_css("##{id}"), id
    end
    assert_includes html, 'coursesEnabled: false'
    assert document.at_css('#nameChangeInput')
    assert document.at_css('#ai-connections')

    school = Nokogiri::HTML.fragment(render_profile(true))
    %w[profileSchool schoolChangeInput sidChangeInput classesContainer profileCourses].each do |id|
      assert school.at_css("##{id}"), id
    end
  end

  def test_shared_controls_and_direct_key_links
    document = Nokogiri::HTML.fragment(render_profile(true))
    assert document.at_css('#ai-connections.ocs__card')
    assert_equal 2, document.css('#ai-connections .ocs__status-pill[data-ai-state]').size
    assert_equal 2, document.css('#ai-connections .hidden[data-ai-disconnect]').size
    assert document.at_css('a[href="https://aistudio.google.com/api-keys"]')
    assert document.at_css('a[href="https://console.groq.com/keys"]')
    assert_empty document.css('#ai-connections style, #ai-connections [style]')
  end

  def test_existing_distribution_publishes_ai_sources_without_parent_imports
    manifest = JSON.parse(File.read(File.join(PROFILE, 'distribution.json')))
    assert_equal true, manifest.fetch('standard')
    assert_includes manifest.fetch('files'), { 'source' => 'js', 'destination' => 'assets/js/profile' }
    source = File.read(File.join(PROFILE, 'js/ai-connections.js'))
    refute_match(/import .*['"]\.\.\//, source)
  end
end
