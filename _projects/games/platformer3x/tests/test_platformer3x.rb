require "minitest/autorun"
require "date"
require "json"
require "open3"
require "yaml"

# The older platformer engine, its game page and the lessons that teach it. The project is part of the
# education kit and the full build only, and its public addresses are the ones it had before it moved.
class Platformer3xProjectTest < Minitest::Test
  ROOT = File.expand_path("../../../..", __dir__)
  PROJECT = File.expand_path("..", __dir__)
  PUBLISHED = "assets/js/projects/platformer3x/".freeze

  def frontmatter(content)
    YAML.safe_load(content.split(/^---\s*$/, 3).fetch(1), permitted_classes: [Date], aliases: true)
  end

  def cells(path)
    JSON.parse(File.read(path)).fetch("cells").map { |cell| cell.fetch("source").join }
  end

  def notebooks
    Dir[File.join(PROJECT, "notebooks/*.ipynb")].sort
  end

  def test_is_registered_for_the_full_build_and_the_education_kit_only
    registry = File.readlines(File.join(ROOT, "_projects/.makeprojects"), chomp: true)
    assert_equal ["games/platformer3x:education"], registry.grep(%r{\Agames/platformer3x(?::|\z)})
  end

  # `make` copies js/ as it is, so every file must be able to find the others without the project around it.
  def test_engine_files_import_each_other_by_relative_path
    engine = File.join(PROJECT, "js")
    sources = Dir[File.join(engine, "*.js")]
    assert_operator sources.size, :>, 50
    sources.each do |path|
      code = File.read(path).gsub(%r{/\*.*?\*/}m, "").gsub(%r{^\s*//.*$}, "")
      code.scan(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"]+)['"]/).flatten.each do |specifier|
        next if specifier.start_with?("https://")

        assert specifier.start_with?("./"), "#{File.basename(path)} imports #{specifier}"
        assert File.file?(File.join(engine, specifier)), "#{File.basename(path)} imports missing #{specifier}"
      end
    end
  end

  def test_game_page_keeps_its_address_and_imports_engine_files_that_exist
    page = File.read(File.join(PROJECT, "pages/game.md"))
    assert_equal "/navigation/game.html", frontmatter(page).fetch("permalink")

    imported = page.scan(%r{#{Regexp.escape(PUBLISHED)}([\w./-]+\.js)}).flatten
    assert_includes imported, "GameSetup.js"
    imported.each { |name| assert File.file?(File.join(PROJECT, "js", name)), "game.md imports missing #{name}" }
  end

  def test_lessons_keep_the_addresses_other_pages_link_to
    assert_operator notebooks.size, :>, 0
    permalinks = notebooks.filter_map { |path| frontmatter(cells(path).first)["permalink"] }
    %w[/platformer/intro /game/fsp /game/object].each { |permalink| assert_includes permalinks, permalink }
  end

  def test_nothing_points_at_the_old_locations
    output, status = Open3.capture2("git", "-C", ROOT, "grep", "-n", "-F", "-e", "assets/js/platformer3x",
                                    "-e", "navigation/game.md", "-e", "CSSE/PlatformerGame", "--", ".",
                                    ":(exclude)_projects/games/platformer3x/tests")
    assert_includes [0, 1], status.exitstatus, "git grep failed"
    assert_empty output, "Old paths are still referenced:\n#{output}"
  end
end
