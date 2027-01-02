# Markdown, imported readings and notebook Markdown cells all reach Jekyll as Markdown.
# Extract the JavaScript before Liquid runs; only validated IDs enter the include tag.
# An optional API_UI after a runner pairs one formatting section with each of its requests.
module ApiRunner
  MARKER = /\A<!--\s*API_RUNNER:\s*(.+?)\s*\|\s*id:\s*([a-zA-Z0-9_-]+)\s*-->\z/
  UI_MARKER = /\A<!--\s*API_UI:\s*(.+?)\s*\|\s*for:\s*([a-zA-Z0-9_-]+)\s*-->\z/
  FENCE = /\A {0,3}(`{3,}|~{3,})/
  REQUEST = %r{\A//\s*@request\s+(?<method>GET|POST|PUT|PATCH|DELETE)\s+(?<key>[\w-]+)(?<local>\s+\[local\])?:\s*(?<label>.+)\z}
  UI_SECTION = %r{\A//\s*@request\s+(?<key>[\w-]+)\s*\z}

  class Generator < Jekyll::Generator
    safe true

    def generate(site)
      (site.posts.docs + site.pages).each do |page|
        next unless %w[.md .markdown].include?(page.extname) && page.content.match?(/API_(?:RUNNER|UI):/)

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
        elsif line.match?(/\A<!--\s*API_UI:/)
          line = ui(line)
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
      @kind = "API_RUNNER"
      marker = MARKER.match(line.rstrip)
      fail_at("expected <!-- API_RUNNER: description | id: name -->") unless marker
      title, id = marker.captures
      fail_at("duplicate runner id #{id}") if @runners.key?(id)

      requests = []
      sections(id, REQUEST, "expected // @request GET name: Label (use PUT or PATCH for updates)",
               "start each example with // @request GET name: Label") do |header, code|
        method, key, local, label = header.captures
        fail_at("duplicate request id #{key}") if requests.any? { |item| item["id"] == key }
        requests << { "id" => key, "method" => method, "local" => !local.nil?, "label" => label, "code" => code }
      end
      @runners[id] = { "title" => title, "requests" => requests }
      %({% include projects/runners/api.html runner_id="#{id}" %})
    end

    # The paired UI must follow its runner and format every request, in the runner's order.
    def ui(line)
      @kind = "API_UI"
      marker = UI_MARKER.match(line.rstrip)
      fail_at("expected <!-- API_UI: description | for: runner id -->") unless marker
      title, id = marker.captures
      runner = @runners[id]
      fail_at("no API_RUNNER with id #{id} above this API_UI") unless runner
      fail_at("duplicate API_UI for #{id}") if runner.key?("ui")

      codes = {}
      sections(id, UI_SECTION, "expected // @request name (a request id from #{id})",
               "start each section with // @request name") do |header, code|
        key = header[:key]
        fail_at("duplicate section #{key}") if codes.key?(key)
        fail_at("#{id} has no request #{key}") unless runner["requests"].any? { |request| request["id"] == key }
        codes[key] = code
      end
      missing = runner["requests"].map { |request| request["id"] } - codes.keys
      fail_at("no section for #{missing.join(', ')}") unless missing.empty?
      runner["ui"] = {
        "title" => title,
        "sections" => runner["requests"].map do |request|
          request.slice("id", "method", "label").merge("code" => codes.fetch(request["id"]))
        end
      }
      %({% include projects/runners/api-ui.html runner_id="#{id}" %})
    end

    # Reads the JavaScript fence after a marker, yielding each // @request header match and its code.
    def sections(id, header, usage, start)
      @index += 1
      @index += 1 while @lines[@index]&.strip == ""
      opening = /\A(`{3,}|~{3,})(?:javascript|js)\s*\z/.match(@lines[@index])
      fail_at("expected a JavaScript fence after #{id}") unless opening

      found = []
      @index += 1
      while (source = @lines[@index]) && !closes?(source, opening[1])
        if source.match?(%r{\A//\s*@request\b})
          match = header.match(source.rstrip)
          fail_at(usage) unless match
          found << [match, +"", @index]
        elsif found.empty?
          fail_at(start) unless source.strip.empty?
        else
          # RepoDocs escapes Liquid delimiters even inside fences. The editor gets literal text.
          found.last[1] << source.gsub(/\{% raw %\}(\{\{|\{%){% endraw %}/, '\1') << "\n"
        end
        @index += 1
      end
      fail_at("unclosed JavaScript fence for #{id}") unless source
      fail_at("no requests in #{id}") if found.empty?
      close = @index
      found.each do |match, code, line|
        @index = line
        code.rstrip!
        fail_at("no JavaScript for #{match[:key]}") if code.empty?
        yield match, code
      end
      @index = close
    end

    def closes?(line, fence)
      stripped = line.strip
      stripped.start_with?(fence) && stripped.count(fence[0]) == stripped.size
    end

    def fail_at(message)
      raise Jekyll::Errors::FatalException, "#{@page.relative_path}:#{@index + 1}: #{@kind}: #{message}"
    end
  end
end
