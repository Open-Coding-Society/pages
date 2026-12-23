# Markdown, imported readings and notebook Markdown cells all reach Jekyll as Markdown.
# Extract the JavaScript before Liquid runs; only validated IDs enter the include tag.
module ApiRunner
  MARKER = /\A<!--\s*API_RUNNER:\s*(.+?)\s*\|\s*id:\s*([a-zA-Z0-9_-]+)\s*-->\z/
  FENCE = /\A {0,3}(`{3,}|~{3,})/
  REQUEST = %r{\A//\s*@request\s+(GET|POST|PUT|PATCH|DELETE)\s+([\w-]+)(\s+\[local\])?:\s*(.+)\z}

  class Generator < Jekyll::Generator
    safe true

    def generate(site)
      (site.posts.docs + site.pages).each do |page|
        next unless %w[.md .markdown].include?(page.extname) && page.content.include?("API_RUNNER:")

        Parser.new(page).expand
      end
    end
  end

  class Parser
    def initialize(page)
      @page = page
      @lines = page.content.lines(chomp: true)
      @index = 0
      @runners = {}
    end

    def expand
      output = []
      fence = nil
      while (line = @lines[@index])
        if fence
          fence = nil if closes?(line, fence)
        elsif (opening = FENCE.match(line))
          fence = opening[1]
        elsif line.match?(/\A<!--\s*API_RUNNER:/)
          line = runner(line)
        end
        output << line
        @index += 1
      end
      return if @runners.empty?

      @page.data["codemirror"] = true
      @page.data["api_runners"] = @runners
      @page.content = output.join("\n") + "\n"
    end

    private

    def runner(line)
      marker = MARKER.match(line.rstrip)
      fail_at("expected <!-- API_RUNNER: description | id: name -->") unless marker
      title, id = marker.captures
      fail_at("duplicate runner id #{id}") if @runners.key?(id)

      @index += 1
      @index += 1 while @lines[@index]&.strip == ""
      opening = /\A(`{3,}|~{3,})(?:javascript|js)\s*\z/.match(@lines[@index])
      fail_at("expected a JavaScript fence after #{id}") unless opening

      requests = []
      @index += 1
      while (source = @lines[@index]) && !closes?(source, opening[1])
        if source.match?(%r{\A//\s*@request\b})
          header = REQUEST.match(source.rstrip)
          fail_at("expected // @request GET name: Label (use PUT or PATCH for updates)") unless header
          method, key, local, label = header.captures
          fail_at("duplicate request id #{key}") if requests.any? { |item| item["id"] == key }
          requests << { "id" => key, "method" => method, "local" => !local.nil?, "label" => label, "code" => +"" }
        elsif requests.empty?
          fail_at("start each example with // @request GET name: Label") unless source.strip.empty?
        else
          # RepoDocs escapes Liquid delimiters even inside fences. The editor gets literal text.
          requests.last["code"] << source.gsub(/\{% raw %\}(\{\{|\{%){% endraw %}/, '\1') << "\n"
        end
        @index += 1
      end
      fail_at("unclosed JavaScript fence for #{id}") unless source
      fail_at("no requests in #{id}") if requests.empty?
      requests.each do |request|
        request["code"].rstrip!
        fail_at("no JavaScript for #{request['id']}") if request["code"].empty?
      end
      @runners[id] = { "title" => title, "requests" => requests }
      %({% include runners/api.html runner_id="#{id}" %})
    end

    def closes?(line, fence)
      stripped = line.strip
      stripped.start_with?(fence) && stripped.count(fence[0]) == stripped.size
    end

    def fail_at(message)
      raise Jekyll::Errors::FatalException, "#{@page.relative_path}:#{@index + 1}: API_RUNNER: #{message}"
    end
  end
end
