# Works out the tour this site has, from _data/projects/tour/tour.yml, and leaves it in
# site.data["tour_route"] for the map page, the route file the scripts read and the small pieces of
# the header, home page, Login and Profile that mention the tour. A site with no stops gets no
# tour_route, so none of those show.
module OcsTour
  # Builds the route from the tour's data and the pages a site publishes.
  class Route
    STOP_KEYS = %w[id title page icon targets why text].freeze

    # @param data [Hash] The parsed tour.yml.
    # @param urls [Hash{String => String}] Published source path => address.
    # @param config [Hash] The site configuration.
    def initialize(data, urls:, config:)
      @data = data
      @urls = urls
      @config = config
    end

    # @return [Hash, nil] texts, quiet, parts with their stops, and first_steps; nil with no stops.
    def to_h
      parts = @data.fetch("parts").map { |part| build_part(part) }.reject { |part| part["stops"].empty? }
      return if parts.empty?

      { "texts" => texts, "quiet" => @data.fetch("quiet"), "parts" => parts,
        "first_steps" => links(@data["first_steps"]), "tips" => links(@data["tips"]) }
    end

    private

    # The sentences with the site's own name in them.
    def texts
      title = @config["title"].to_s.strip
      name = @data.fetch("short_names", {}).fetch(title, title)
      @data.fetch("texts").transform_values { |text| text.gsub("{site}", name) }
    end

    def build_part(part)
      part.merge("stops" => part.fetch("stops").select { |stop| offered?(stop) }.map { |stop| build_stop(stop) })
    end

    def build_stop(stop)
      missing = STOP_KEYS.reject { |key| stop[key] && !stop[key].empty? }
      raise Jekyll::Errors::FatalException, "tour.yml: stop #{stop["id"].inspect} needs #{missing.join(", ")}" if missing.any?

      extras = (stop["extras"] || []).select { |extra| offered?(extra) }.map { |extra| extra.fetch("text") }
      stop.slice("id", "title", "icon", "targets", "why", "try", "link", "path")
          .merge("url" => address(stop), "text" => [stop["text"], *extras].join(" "), "find" => find(stop))
          .compact
    end

    # A page counts when the site publishes it and has what it needs turned on.
    def offered?(item)
      return false if item["page"] && !@urls.key?(item["page"])
      return false if item["spring"] && @config["spring"] == false
      return false if item["unless_off"] && @config[item["unless_off"]] == false
      return false if item["when_set"] && !@config[item["when_set"]]

      item["setting"].nil? || (@config[item["setting"]] || {})["enabled"] == true
    end

    def address(item)
      course = @config["default_course"] || "csse"
      return unless item["url"] || item["page"]

      (item["url"] || @urls.fetch(item["page"])).sub(":default_course", course) + item["hash"].to_s
    end

    def find(stop)
      return stop["find"] if stop["find"]
      return @data["texts"]["find_menu"] if Array(@config.dig("minima", "nav_pages")).include?(stop["page"])

      cards = @config.dig("landing", "cards") || []
      @data["texts"]["find_home"] if cards.any? { |card| card["page"] == stop["page"] }
    end

    # The first steps and the tips. `courses: true` is for a site with courses, `false` for one without.
    def links(items)
      courses = @config["courses_enabled"] != false
      (items || []).select { |item| offered?(item) && (item["courses"].nil? || item["courses"] == courses) }
                   .map { |item| item.slice("title", "icon", "text", "link").merge("url" => address(item)).compact }
    end
  end

  # Runs last, so pages other plugins generate or change are already there.
  class Generator < Jekyll::Generator
    priority :lowest

    def generate(site)
      data = site.data.dig("projects", "tour", "tour")
      return unless data

      urls = {}
      site.pages.each { |page| urls[page.path] = page.url }
      site.posts.docs.each { |post| urls[post.relative_path] = post.url }
      route = Route.new(data, urls: urls, config: site.config).to_h
      route ? site.data["tour_route"] = route : site.data.delete("tour_route")
    end
  end
end
