# frozen_string_literal: true

module DerivativePreview
  class Generator < Jekyll::Generator
    priority :low

    def generate(site)
      website = site.config["website_preview"] == true
      business = site.config["business_preview"] == true
      raise "Only one derivative preview may be enabled" if website && business
      return unless website || business

      home = site.pages.find { |page| page.relative_path == "index.md" }
      raise "Derivative preview: root index.md not found" unless home
      raise "Website preview: another page already uses /about/" if website && site.pages.any? { |page| page.url == "/about/" }

      sources = [["_projects/systems/ocs-in-a-kit/#{website ? 'website' : 'business'}", "index.md"]]
      sources << ["_projects/lessons/newbies/examples", "about.md"] if website
      pages = sources.map do |directory, name|
        page = Jekyll::Page.new(site, site.source, directory, name)
        page.data["regenerate"] = true
        page
      end

      site.pages.delete(home)
      site.pages.concat(pages)
    end
  end
end
