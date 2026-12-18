require "set"

# Builds the Capstone catalog from document front matter during the Jekyll build.
#
# This module validates which documents can appear in the catalog and prepares
# data for the Liquid browser include. It does not handle button clicks or live
# search: js/browser.js and js/model.js apply course, year, and search selections
# in the visitor's browser after the page loads.
#
# Methods declared with `self.` belong to the module (like Java static methods).
# String-keyed Ruby hashes below represent named fields consumed by Liquid.
module Capstone
  # Keep existing image URLs when the project's images are published under
  # images/projects/capstone. The first directory is the legacy image group.
  class LegacyImage < Jekyll::StaticFile
    def destination_rel_dir
      @dir.sub(%r{\A/?images/projects/capstone}, "images")
    end

    def url
      "/#{File.join(destination_rel_dir, name)}"
    end
  end

  class LegacyVideo < LegacyImage
    def destination_rel_dir
      "assets"
    end
  end

  class LegacyImagesGenerator < Jekyll::Generator
    safe true

    def generate(site)
      images = site.static_files.select do |file|
        file.relative_path.match?(%r{\A/images/projects/capstone/(capstone|jarvis|presence-system)/})
      end
      urls = site.static_files.map(&:url).to_set
      images.each do |file|
        directory = File.dirname(file.relative_path).sub(%r{\A/}, "")
        aliases = [LegacyImage.new(site, site.source, directory, file.name)]
        if file.relative_path == "/images/projects/capstone/capstone/capstoneguide.mp4"
          aliases << LegacyVideo.new(site, site.source, directory, file.name)
        end
        aliases.each do |asset|
          if urls.include?(asset.url)
            raise Jekyll::Errors::FatalException, "Capstone legacy asset conflicts with #{asset.url}"
          end
          urls.add(asset.url)
          site.static_files << asset
        end
      end
    end
  end

  # Allowed course codes. %w[...] creates an array of strings; freeze prevents edits.
  COURSES = %w[CSA CSP CSH CSSE].freeze

  # Supported front-matter link keys and their user-facing labels.
  LINKS = {
    "frontend" => "Frontend repository",
    "backend" => "Backend repository",
    "repository" => "Project repository",
    "demo" => "Live demo"
  }.freeze

  # A team's GitHub repository, offered on its team room's Repo tab: exactly
  # https://github.com/<owner>/<name> (a trailing slash or .git allowed). A deeper
  # address (a branch, a file) is not offered, so the team picks the repository itself.
  GITHUB_REPO = %r{\Ahttps://github\.com/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))/([A-Za-z0-9._-]{1,100}?)(?:\.git)?/?\z}
  # A team's board: a github.com page (a project, an issue list), with no query or fragment.
  GITHUB_BOARD = %r{\Ahttps://github\.com(?:/[A-Za-z0-9._-]+){1,6}/?\z}
  # The capstone data a page reads ({% assign data = site.data.projects.capstone.<key> %}).
  DATA_REFERENCE = /site\.data\.projects\.capstone\.([A-Za-z0-9_]+)/
  # The front matter links that can name the team's repository, the most specific first.
  REPO_LINKS = %w[repository frontend backend].freeze

  # Collects explicitly opted-in posts/pages, validates their metadata, and sorts
  # them by school year (newest first), then title (case-insensitive).
  #
  # Hidden, draft, and search-excluded documents are omitted. Each included
  # document must declare a capstone_project mapping with a supported course.
  # Its title, description, image, and team may fall back to document metadata.
  #
  # @param site [Jekyll::Site] Site whose posts and pages have already been read.
  # @return [Array<Hash{String => Object}>] One hash per project, with title,
  #   description, course, school_year, image, team, links, url, and source path.
  #   Team is an array of names; links is an array of label/url hashes. Missing
  #   description/year become empty strings; missing image remains nil.
  # @raise [Jekyll::Errors::FatalException] If project metadata is invalid or
  #   two included documents share a URL. Metadata errors identify the source.
  def self.catalog(site)
    # filter_map collects each block's result, omitting nil returned by `next`.
    documents = (site.posts.docs + site.pages).filter_map do |document|
      next if document.data["hide"] == true || document.data["lesson_status"] == "draft" ||
              document.data["search_exclude"] == true

      project = document.data["capstone_project"]
      next if project.nil? || project == false
      unless project.is_a?(Hash)
        raise Jekyll::Errors::FatalException, "#{document.relative_path}: capstone_project must be a mapping"
      end

      course = project["course"].to_s.upcase
      unless COURSES.include?(course)
        raise Jekyll::Errors::FatalException,
              "#{document.relative_path}: capstone_project.course must be one of #{COURSES.join(', ')}"
      end

      year = project["school_year"].to_s
      unless year.empty? || year.match?(/\A\d{4}-\d{4}\z/)
        raise Jekyll::Errors::FatalException,
              "#{document.relative_path}: capstone_project.school_year must use YYYY-YYYY"
      end

      title = project["title"] || document.data["title"]
      unless title.is_a?(String) && !title.strip.empty?
        raise Jekyll::Errors::FatalException, "#{document.relative_path}: capstone project requires a title"
      end
      description = project["description"] || document.data["description"]
      unless description.nil? || description.is_a?(String)
        raise Jekyll::Errors::FatalException, "#{document.relative_path}: capstone project description must be text"
      end
      %w[product_owner scrum_master].each do |field|
        value = project[field]
        unless value.nil? || (value.is_a?(String) && !value.strip.empty?)
          raise Jekyll::Errors::FatalException, "#{document.relative_path}: capstone_project.#{field} must be non-empty text"
        end
      end
      image = project["image"] || document.data["image"]
      image_path = image.is_a?(String) && image.start_with?("/") && !image.start_with?("//")
      image_url = image.is_a?(String) && image.match?(%r{\Ahttps?://}i)
      unless image.nil? || image_path || image_url
        raise Jekyll::Errors::FatalException, "#{document.relative_path}: capstone project image must be a site path or HTTP(S) URL"
      end
      # The team chat include looks the group up by this exact name (capstone-team-chat.html). A class
      # group (named for a course) is the whole class, and Spring never lets a mentor into one.
      team_group = project["team_group"]
      unless team_group.nil? || (team_group.is_a?(String) && !team_group.strip.empty?)
        raise Jekyll::Errors::FatalException,
              "#{document.relative_path}: capstone_project.team_group must be the team group's name in Messages"
      end
      if team_group.is_a?(String) && COURSES.include?(team_group.strip.upcase)
        raise Jekyll::Errors::FatalException,
              "#{document.relative_path}: capstone_project.team_group must be the team's own group, not the class group #{team_group.strip}"
      end

      {
        "title" => title.to_s.strip,
        "description" => description.to_s.strip,
        "course" => course,
        "school_year" => year,
        "image" => image,
        "team" => team(project["team"] || document.data["team"] || document.data["author"], document),
        "links" => links(project["links"], document),
        "url" => document.url,
        "path" => document.relative_path
      }.merge(github(project["links"], document, site))
    end

    urls = documents.map { |project| project["url"] }
    duplicates = urls.tally.select { |_url, count| count > 1 }.keys
    unless duplicates.empty?
      raise Jekyll::Errors::FatalException, "Capstone projects must have unique URLs: #{duplicates.join(', ')}"
    end

    # to_i reads the starting year; an unspecified year becomes 0 and sorts last.
    documents.sort_by { |project| [-project["school_year"].to_i, project["title"].downcase] }
  end

  # Normalizes optional team metadata into trimmed, non-empty member names.
  #
  # @param value [Array<String>, String, nil] Names as a list, comma-separated
  #   text, or no value. A list entry is kept as one name, even if it has commas.
  # @param document [Jekyll::Document, Jekyll::Page] Source used in error messages.
  # @return [Array<String>] Member names in their original order, or an empty
  #   array when no names were provided.
  # @raise [Jekyll::Errors::FatalException] If value is neither text nor a list
  #   of strings.
  def self.team(value, document)
    return [] if value.nil?
    if value.is_a?(Array)
      unless value.all? { |member| member.is_a?(String) }
        raise Jekyll::Errors::FatalException, "#{document.relative_path}: capstone_project.team entries must be text"
      end
      return value.map(&:strip).reject(&:empty?)
    end
    return value.split(",").map(&:strip).reject(&:empty?) if value.is_a?(String)

    raise Jekyll::Errors::FatalException, "#{document.relative_path}: capstone_project.team must be a list or string"
  end

  # Converts optional repository/demo metadata into labeled links for the cards.
  #
  # @param value [Hash{String => String}, nil] Supported LINKS keys mapped to
  #   HTTP(S) URLs, or no value.
  # @param document [Jekyll::Document, Jekyll::Page] Source used in error messages.
  # @return [Array<Hash{String => String}>] Hashes with "label" and "url" keys,
  #   in mapping order; an empty array when no mapping was provided.
  # @raise [Jekyll::Errors::FatalException] If value is not a mapping, a key is
  #   unsupported, or a URL is not HTTP(S) text.
  def self.links(value, document)
    return [] if value.nil?
    unless value.is_a?(Hash)
      raise Jekyll::Errors::FatalException, "#{document.relative_path}: capstone_project.links must be a mapping"
    end

    value.filter_map do |key, url|
      label = LINKS[key.to_s]
      unless label && url.is_a?(String) && url.match?(%r{\Ahttps?://}i)
        raise Jekyll::Errors::FatalException,
              "#{document.relative_path}: capstone_project.links supports frontend, backend, repository, or demo HTTP(S) URLs"
      end
      { "label" => label, "url" => url.strip }
    end
  end

  # A team's repository (owner/name) and board (a github.com URL) for /capstone/teams.json,
  # from its front matter links (repository, then frontend, then backend) and the capstone data
  # its page reads (Repo, Repository.url and Board.url). Only GitHub addresses are kept.
  #
  # @param value [Hash, nil] capstone_project.links, already checked by Capstone.links
  # @param document [Jekyll::Document, Jekyll::Page] the project's page, whose source names its data
  # @param site [Jekyll::Site] the site whose data holds projects.capstone
  # @return [Hash{String => String}] "repo" and "board" when found; empty when neither is
  def self.github(value, document, site)
    data = referenced_data(document, site)
    links = value.is_a?(Hash) ? value : {}
    repo_urls = REPO_LINKS.map { |key| links[key] } +
                data.flat_map { |item| [item["Repo"], item["Repository"].is_a?(Hash) ? item["Repository"]["url"] : nil] }
    repo = repo_urls.lazy.filter_map { |url| repo_name(url) }.first
    board = data.lazy.map { |item| item["Board"].is_a?(Hash) ? item["Board"]["url"] : nil }
                .find { |url| board_url?(url) }
    { "repo" => repo, "board" => board&.strip }.compact
  end

  # The capstone data mappings a page's source reads, in the order it names them.
  def self.referenced_data(document, site)
    capstone = site.data.is_a?(Hash) && site.data["projects"].is_a?(Hash) ? site.data["projects"]["capstone"] : nil
    return [] unless capstone.is_a?(Hash)

    document.content.to_s.scan(DATA_REFERENCE).flatten.uniq.filter_map do |key|
      item = capstone[key]
      item if item.is_a?(Hash)
    end
  end

  # owner/name from a repository address, or nil when it isn't exactly one.
  def self.repo_name(url)
    match = GITHUB_REPO.match(url.to_s.strip)
    return nil unless match && !match[2].match?(/\A\.+\z/)

    "#{match[1]}/#{match[2]}"
  end

  def self.board_url?(url)
    text = url.to_s.strip
    GITHUB_BOARD.match?(text) && text.split("/").none? { |part| part.match?(/\A\.+\z/) }
  end

  # Jekyll integration: publishes catalog data and the available year choices.
  #
  # Jekyll instantiates and calls this generator during its build lifecycle.
  # Inheriting from Jekyll::Generator registers that integration.
  class Generator < Jekyll::Generator
    # Eligible to run in safe mode; run late, after higher-priority generators.
    safe true
    priority :lowest
    VIEWER = {
      "label" => "Capstone",
      "item" => "project",
      "home" => "/capstone/",
      "activation_param" => "capstone_view",
      "script" => "/assets/js/projects/capstone/viewer.js"
    }.freeze

    # Populates the data read by the Capstone browser's Liquid template.
    #
    # Project cards come from Capstone.catalog. Game cards are rendered by the
    # shared capstone-games.html include; this method only adds their declared
    # years to the selector. Games without a year do not add a selector option.
    #
    # @param site [Jekyll::Site] Site being generated.
    # @return [Array<String>] Assigned year choices; Jekyll ignores this return.
    # @note Mutates site.data["capstone_catalog"] with the project hashes and
    #   site.data["capstone_years"] with unique, non-empty years, newest first.
    # @raise [Jekyll::Errors::FatalException] If catalog validation fails.
    def generate(site)
      projects = Capstone.catalog(site)
      site.data["capstone_catalog"] = projects
      games = site.posts.docs.select do |document|
        document.data["game_directory"] == true && document.data["exclude_from_games"] != true
      end
      game_years = games.filter_map do |document|
        year = document.data["school_year"].to_s
        year unless year.empty?
      end
      site.data["capstone_years"] = (projects.map { |project| project["school_year"] } + game_years)
        .reject(&:empty?).uniq.sort.reverse
      roots = (projects.map { |project| project["url"] } + games.map(&:url))
        .map { |url| url.sub(%r{/+\z}, "") }.reject(&:empty?).uniq
      (site.posts.docs + site.pages).each do |document|
        path = document.url.sub(%r{/+\z}, "")
        next unless roots.any? { |root| path == root || path.start_with?("#{root}/") }
        existing = document.data["page_viewer"]
        if existing && existing != VIEWER
          raise Jekyll::Errors::FatalException, "#{document.relative_path}: page_viewer is already assigned"
        end
        document.data["page_viewer"] = VIEWER.dup
      end
    end
  end
end
