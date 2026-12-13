# frozen_string_literal: true

module WebsitePreview
  class Generator < Jekyll::Generator
    priority :low

    def generate(site)
      return unless site.config["website_preview"] == true

      home = site.pages.find { |page| page.relative_path == "index.md" }
      raise "Website preview: root index.md not found" unless home
      raise "Website preview: another page already uses /about/" if site.pages.any? { |page| page.url == "/about/" }

      pages = [
        ["_projects/systems/ocs-in-a-kit/website", "index.md"],
        ["_projects/lessons/about/examples", "about.md"]
      ].map do |directory, name|
        page = Jekyll::Page.new(site, site.source, directory, name)
        page.data["regenerate"] = true
        page
      end

      site.pages.delete(home)
      site.pages.concat(pages)
    end
  end
end
