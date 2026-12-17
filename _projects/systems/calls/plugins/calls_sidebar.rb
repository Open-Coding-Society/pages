# frozen_string_literal: true

# The staff sidebar on calls tool pages (sidebar_project: calls, sidebar: calls_sidebar): one group
# listing every system's Calls home cards marked tool: true, in their order. A tool lane adds its page
# to the sidebar by adding its card (data/calls_home/<id>.yml), never by editing a sidebar file.
module CallsSidebar
  # A video camera, drawn like the sidebar's other icons (24 x 24, stroked).
  ICON = '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" ' \
         'd="M15 10l4.55-2.28A1 1 0 0121 8.62v6.76a1 1 0 01-1.45.9L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"/>'

  def self.items(projects)
    cards = projects.flat_map do |system, data|
      next [] unless data.is_a?(Hash) && data["calls_home"].is_a?(Hash)

      data["calls_home"].values.select { |card| card.is_a?(Hash) && card["tool"] == true && card["url"].to_s.start_with?("/") }
                        .map { |card| [card, system] }
    end
    cards.sort_by { |card, system| [card["order"].is_a?(Numeric) ? card["order"] : 100, system, card["id"].to_s] }
         .map do |card, _system|
      { "id" => "calls-#{card['id']}", "title" => card.dig("text", "title").to_s, "url" => card["url"], "icon" => ICON }
    end
  end

  def self.sidebar(projects)
    [{ "id" => "calls", "section" => "Calls", "items" => items(projects) }]
  end

  # Runs before any page renders, so _includes/aesthetihawk/sidebar.html finds the list.
  class Generator < Jekyll::Generator
    safe true
    priority :high

    def generate(site)
      projects = site.data["projects"]
      return unless projects.is_a?(Hash) && projects["calls"].is_a?(Hash)

      projects["calls"]["calls_sidebar"] = CallsSidebar.sidebar(projects)
    end
  end
end
