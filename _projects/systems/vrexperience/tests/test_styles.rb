require "minitest/autorun"
require "sass"

# The hub's styling: its own Sass compiles and stays inside the hub, and it keeps what somebody once found wrong in a
# browser, whether the hub's own rules see to that or the shared grammar does.
class VrExperienceStylesTest < Minitest::Test
  ROOT = File.expand_path("../../../..", __dir__)
  PROJECT = File.expand_path("..", __dir__)
  WIDE = "@media (min-width: 1200px)".freeze
  TABLET = "@media (min-width: 768px) and (max-width: 1199.98px)".freeze
  PHONE = "@media (max-width: 767.98px)".freeze

  # [[media or container query or nil, [selectors], {property => value}]] of some Sass.
  def rules(sass)
    css = Sass::Engine.new(sass, syntax: :scss, load_paths: [File.join(PROJECT, "sass"), File.join(ROOT, "_sass")], style: :expanded).render
    read = lambda do |text, query|
      text.scan(/\s*([^{};]+)\{((?:[^{}]|\{[^{}]*\})*)\}/).flat_map do |head, body|
        head = head.strip.gsub(/\s+/, " ")
        next read.(body, head) if head.start_with?("@") && body.include?("{")

        [[query, head.split(/,\s*(?![^()]*\))/), body.scan(/([\w-]+):\s*([^;]+);/).to_h]]
      end
    end
    read.(css.gsub(%r{/\*.*?\*/}m, ""), nil)
  end

  def ours
    @ours ||= rules(File.read(File.join(PROJECT, "sass/main.scss")))
  end

  # The elements of the shared grammar that these checks read, compiled as the site does, with their mixins before them.
  def shared
    @shared ||= rules(%w[mixins/variables mixins/panel mixins/motion mixins/screen mixins/container mixins/buttons mixins/grid mixins/forms
                         elements/typography/truncate elements/containers/common elements/buttons/api elements/buttons/link elements/grids/main
                         elements/images/main elements/tables/main elements/modals/main elements/capstone/main elements/folds/main elements/tabs/main
                         elements/progress/main elements/banners/main elements/capstone/status-pills].map { |name| "@import \"open-coding/#{name}\";" }.join("\n"))
  end

  # The value that the last rule with exactly this selector gives the property, or nil.
  def value(from, selector, property, query = nil)
    from.select { |at, names, body| at == query && names.include?(selector) && body.key?(property) }.last&.last&.fetch(property)
  end

  def test_the_styles_compile_and_stay_inside_the_hub
    refute_empty ours
    ours.each { |_, names, _| names.each { |name| assert_includes name, ".vr-hub", name } }
    refute_match(/#\h{3,8}\b|\brgba?\(|\bhsla?\(/, ours.map { |_, _, body| body.values }.flatten.join(" "), "colours come from the theme")
  end

  # Every class of our own that has a rule is on the page, and one without a rule is a name that a test or a script looks for.
  def test_every_class_of_our_own_is_used
    styled = ours.flat_map { |_, names, _| names.join.scan(/\.(vr-hub__[\w-]+)/).flatten }.uniq
    written = Dir.glob(File.join(PROJECT, "{js/*.js,pages/*.md}")).flat_map { |file| File.read(file).scan(/\bvr-hub__[\w-]+/) }.uniq
    assert_empty styled - written, "these rules reach nothing"
    assert_equal %w[vr-hub__account vr-hub__result-score vr-hub__status vr-hub__view], (written - styled).sort
  end

  # What the pictures of the page showed once, and no other test can see. Rules in the hub's own Sass.
  def test_our_styles_keep_what_the_reviews_asked_for
    assert_equal "none", value(ours, ".page-content:has(.vr-hub) > .wrapper", "max-width"), "wide without another system's styles"
    assert_equal "none !important", value(ours, ".vr-hub [hidden]", "display"), "the cover hides flex and grid parts, with the names in them"
    assert_equal "none", value(ours, ".vr-hub[data-waiting] > .ocs__stack", "display")
    assert_equal "anywhere", value(ours, ".vr-hub__pane--details td", "overflow-wrap"), "a long name never pushes the score away"
    refute_nil value(ours, ".vr-hub .ocs__btn.alert-red", "color"), "the default theme's red is too dark"
    assert_match(/var\(--panel\)\)\z/, value(ours, ".vr-hub .ocs__banner--toast", "background-color").to_s, "a table doesn't show through a message")
    assert_equal "0.6", value(ours, ".vr-hub .ocs__modal-card [inert]", "opacity")
    assert_equal "none", value(ours, ".vr-hub .ocs__modal-card .ocs__menu", "max-width"), "the students to pick from fill their dialog"
    assert_equal "nowrap", value(ours, ".vr-hub td > .ocs__links:has(> .ocs__btn)", "flex-wrap", "@media (min-width: 24rem)"), "Edit and Delete don't make a row taller"
    assert_equal "0", value(ours, ".vr-hub .ocs__tabs-btn", "padding-inline", PHONE), "four tabs fit in one row of a phone"
    assert_equal "none", value(ours, '.vr-hub [tabindex="-1"]:focus-visible', "outline"), "a title doesn't look like a field"
    assert_match(/2px solid/, value(ours, '.vr-hub[data-keys] [tabindex="-1"]:focus-visible', "outline").to_s, "the keyboard has its ring")
    assert_equal "fixed", value(ours, ".vr-hub .vr-hub__table--month .ocs__table", "table-layout")
  end

  # The panes and the month, which the grammar has nothing for.
  def test_the_panes_and_the_month_keep_their_shape
    side = '.vr-hub[data-layout="panes"]'
    beside = "@media (min-width: 768px)"
    assert_equal "0", value(ours, ".vr-hub__pane", "min-width"), "a wide table scrolls by itself, not the page"
    assert_equal "break-word", value(ours, ".vr-hub__pane", "overflow-wrap")
    { [".vr-hub__panes", nil] => 1, ["#{side} .vr-hub__panes", beside] => 2, ["#{side} .vr-hub__panes", WIDE] => 3,
      ["#{side} .vr-hub__panes[data-roomy]:not([data-pane=\"details\"])", WIDE] => 2 }.each do |(name, query), columns|
      assert_equal columns, value(ours, name, "grid-template-columns", query).to_s.scan(/minmax\([^)]*\)|\d+rem/).size, "#{name} #{query}"
    end
    assert_equal "none", value(ours, %(#{side} .vr-hub__panes[data-roomy]:not([data-pane="details"]) > .vr-hub__pane--details), "display", WIDE)
    assert_match(/var\(--panel\)/, value(ours, "#{side} .vr-hub__pane--details::after", "box-shadow", beside).to_s, "the details fade where there is more")
    found = %w[position overflow].map { |property| value(ours, "#{side} .vr-hub__pane--details", property, beside) }
    assert_equal %w[sticky auto], found, "the details stay beside a long table"
    menu = ours.select { |_, names, _| names.any? { |name| name.end_with?(".vr-hub__pane--list") } }.map { |rule| rule.last.keys }.flatten
    assert_equal %w[display], menu.uniq, "the class menu grows with the page, so Edit class isn't cut off"
    assert_equal "0", value(ours, ".vr-hub.ocs__container", "padding"), "a phone has no room for two paddings, and every tab starts at one height"
    assert_equal "vr-hub-tables / inline-size", value(ours, ".vr-hub__tables", "container"), "the month goes by its own pane"
    refute_nil value(ours, ".vr-hub__tables .ocs__bar-row", "border-color"), "what opens details has an edge"
    month = ".vr-hub .vr-hub__table--month"
    assert_equal "var(--panel)", value(ours, "#{month} .ocs__table tbody tr:nth-child(n)", "background"), "a stripe would look like a break"
    refute_nil value(ours, "#{month} td.vr-hub__cell--off", "background")
    assert_match(/inset/, value(ours, %(#{month} td[aria-current="date"]), "box-shadow").to_s, "today has a ring")
    assert_equal "minmax(0, 1fr)", value(ours, "#{month} .ocs__bar-row", "grid-template-columns"), "the status is under the title"
  end

  # A screen reader gets one of the two, and Back shows where the details stand in place of the work.
  def test_one_of_two_shows_at_each_width
    month = "@container vr-hub-tables (min-width: 38rem)"
    assert_equal "none", value(ours, ".vr-hub .vr-hub__table--month", "display")
    assert_equal "block", value(ours, ".vr-hub .vr-hub__table--month", "display", month)
    assert_equal "none", value(ours, ".vr-hub .vr-hub__table--days", "display", month)
    { "wide" => PHONE, "narrow" => "@media (min-width: 768px)", "roomy" => "@media (max-width: 1199.98px)", "tight" => WIDE }.each do |name, query|
      assert_equal "none", value(ours, ".vr-hub .vr-hub__when-#{name}", "display", query), name
    end
    side = '.vr-hub[data-layout="panes"]'
    %w[list work details].each do |pane|
      hidden = %(.vr-hub__panes:not([data-pane="#{pane}"]) > .vr-hub__pane--#{pane})
      assert_equal "none", value(ours, %(.vr-hub:not([data-layout="panes"]) #{hidden}), "display"), pane
      assert_equal "none", value(ours, "#{side} #{hidden}", "display", PHONE), pane
    end
    assert_equal "none", value(ours, %(#{side} .vr-hub__panes[data-pane="details"] > .vr-hub__pane--work), "display", TABLET)
    assert_equal "none", value(ours, "#{side} .vr-hub__back", "display", WIDE)
    assert_equal 1, ours.count { |_, names, _| names.join.include?("vr-hub__back") }, "a student has one column, and needs Back at every width"
  end

  # The Light and Midnight themes have a 14px root, where these would be smaller than 13px.
  def test_no_text_is_smaller_than_13px
    ["small", ".ocs__status-pill", ".ocs__table.ocs__table--list thead th", ".ocs__section-title:not(.ocs__section-title--page)", ".ocs__field > small", ".ocs__label",
     ".ocs__bar-meta", ".ocs__menu-hint", ".ocs__readout-item > dt", ".ocs__callout"].each do |name|
      assert_match(/\Amax\(13px, /, value(ours, ".vr-hub #{name}", "font-size").to_s, name)
    end
    sizes = ours.map { |_, _, body| body["font-size"] }.compact
    assert_empty sizes.grep_v(/\Amax\(13px, /), "every size of our own has the floor"
  end

  # What the hub leaves to the shared grammar. A change there that takes one of these away brings the bug back.
  def test_the_shared_grammar_keeps_what_the_hub_needs
    phone = "@media (max-width: 768px)"
    assert_equal "block", value(shared, "h1.ocs__section-title--page", "display"), "the calendar's sass hides every h1"
    assert_equal "0", value(shared, ".ocs__image-frame--cover", "padding", phone), "no edge inside a picture's corners"
    assert_equal "start", value(shared, ".ocs__grid--fit:has(details[open])", "align-items"), "no long empty box beside an open list"
    assert_match(/auto-fill/, value(shared, ".ocs__grid--fit", "grid-template-columns").to_s, "columns by the room, not the window")
    assert_equal "transparent", value(shared, ".ocs__table.ocs__table--list tbody tr:nth-child(even):hover", "background"), "links read on every row"
    assert_equal "24rem", value(shared, ".ocs__bar-list--scroll", "max-height"), "overdue work doesn't push the month off the screen"
    assert_equal "normal", value(shared, ".ocs__status-pill--wrap", "white-space")
    refute_nil value(shared, '.ocs__tabs-btn[aria-current="page"]', "border-color"), "the open tab shows"
    assert_equal "8px", value(shared, ".ocs__fold.ocs__band", "padding-block"), "a closed fold is one line, not a tall empty card"
    pinned = ".ocs__modal-card.ocs__modal-card--pinned"
    refute_nil value(shared, pinned, "scroll-padding-block"), "a focused field isn't under the header or the foot"
    assert_equal "0", value(shared, "#{pinned} .ocs__field", "min-width"), "a list box isn't wider than a phone"
    assert_equal "30dvh", value(shared, '.ocs__modal-foot > [role="alert"]', "max-height"), "a long refusal leaves the form in sight"
    refute_match(/-/, value(shared, ".ocs__btn.ocs__btn--link", "margin").to_s, "a name on two lines would lie over the date under it")
    refute_match(/sticky|fixed/, shared.select { |_, names, _| (names & %w[.ocs__banner .ocs__banner--warn]).any? }.map { |rule| rule.last["position"] }.join, "the sample's banner covers nothing")
  end
end
