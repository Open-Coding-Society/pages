# frozen_string_literal: true

require "liquid"
require "minitest/autorun"
require "nokogiri"
require "yaml"

# What /login, /signup and /profile hold on this site and on each kit, rendered from the real pages
# with the real settings: _config.yml, then the kit's own _config.preview.yml on top.
class DerivativeAccountsTest < Minitest::Test
  ROOT = File.expand_path("../../../..", __dir__)
  GOOGLE = %w[oauth-verification g_id_onload reverify].freeze
  SCHOOL = %w[signupSid signupSchool].freeze

  # The profile's own includes have their own tests; here only their names matter.
  class IncludeName < Liquid::Tag
    def initialize(tag, markup, tokens)
      super
      @name = markup.strip
    end

    def render(_context)
      %(<i data-include="#{@name}"></i>)
    end
  end
  Liquid::Template.register_tag("include", IncludeName)

  def settings(kit)
    config = YAML.safe_load_file(File.join(ROOT, "_config.yml"))
    return config unless kit

    config.merge(YAML.safe_load_file(File.join(ROOT, "_projects/systems/ocs-in-a-kit/#{kit}/_config.preview.yml")))
  end

  def render(page, kit)
    source = File.read(File.join(ROOT, "_projects/systems", page)).sub(/\A---\s*\n.*?\n---\s*\n/m, "")
    html = Liquid::Template.parse(source, error_mode: :strict).render!("site" => settings(kit).merge("data" => {}))
    [html, Nokogiri::HTML.fragment(html)]
  end

  def assert_ids(document, present: [], absent: [])
    present.each { |id| assert document.at_css("##{id}"), "#{id} is missing" }
    absent.each { |id| assert_nil document.at_css("##{id}"), "#{id} should be left out" }
  end

  def test_this_site_asks_a_student_for_a_school_email_id_and_high_school
    html, document = render("login/pages/login.md", nil)
    assert_ids document, present: GOOGLE + SCHOOL
    assert_includes html, "accounts.google.com/gsi/client"
    assert_includes html, "schoolVerification: true"
    assert_equal "Personal (not school) Email", document.at_css("#signupEmail")["placeholder"]
    assert document.at_css('a[href="/support?topic=reset"]')
    assert_ids render("login/pages/signup.md", nil).last, present: %w[sid]
  end

  def test_no_kit_asks_for_a_poway_school_email
    %w[website business education].each do |kit|
      html, document = render("login/pages/login.md", kit)
      assert_ids document, absent: GOOGLE
      refute_match(/accounts\.google\.com|powayusd/, html, kit)
      assert_includes html, "schoolVerification: false"
      assert_ids document, present: %w[pythonForm signupForm signupRole name signupUid signupEmail signupPassword confirmPassword]
    end
  end

  def test_only_the_kit_with_courses_asks_for_a_student_id_and_high_school
    assert_ids render("login/pages/login.md", "education").last, present: SCHOOL
    %w[website business].each do |kit|
      html, document = render("login/pages/login.md", kit)
      assert_ids document, absent: SCHOOL
      assert_includes html, "coursesEnabled: false"
      assert_equal "Email", document.at_css("#signupEmail")["placeholder"]
      assert_ids render("login/pages/signup.md", kit).last, present: %w[name signupUid email signupPassword], absent: %w[sid]
    end
  end

  def test_website_has_the_smallest_profile
    html, document = render("profile/index.md", "website")
    assert_equal ["Account", "Password"], document.css("h2.ocs__section-title").map { |title| title.text.strip }
    assert_ids document, present: %w[profileName nameChangeInput uidChangeInput emailChangeInput currentPasswordInput newPasswordInput],
                         absent: %w[profileSetup schoolChangeInput sidChangeInput classesContainer personaSelectionContainer skillsCard webcamOverlay]
    assert_empty document.css("[data-include]")
    assert_includes html, "personasEnabled: false"
    # Nothing it links to is a page Website doesn't have.
    assert_empty(document.css("a[href]").map { |link| link["href"] })
  end

  def test_other_profiles_keep_personas_and_reset_the_password_on_support
    [nil, "business", "education"].each do |kit|
      html, document = render("profile/index.md", kit)
      assert_ids document, present: %w[profileSetup personaSelectionContainer skillsCard webcamOverlay], absent: %w[passwordForm]
      assert document.at_css('#profileSettingsForm a[href$="/support?topic=reset"]')
      assert_includes html, "personasEnabled: true"
      refute_includes html, "passwordRules"
    end
  end

  def test_a_flask_only_login_page_does_not_link_to_the_spring_password_reset
    _, document = render("login/pages/login.md", "website")
    assert_empty document.css('a[href*="/support"]')
    assert_includes document.at_css("#pythonForm").text, "Ask the person who runs this site to reset it."
  end
end
