require "yaml"

module RepoDocs
  # The block at the top of an imported document. It reads as a title, a paragraph and a list on
  # GitHub, and becomes the page's front matter here: `# Title`, the description, then
  # `- key: value` lines, up to the first blank line.
  class Header
    BULLET = /\A- ([a-z][a-z_]*): (.+)\z/
    ALLOWED = %w[permalink courses].freeze
    PERMALINK = %r{\A/(?:[A-Za-z0-9_-]+/?)+\z}

    attr_reader :title, :description, :permalink, :courses, :body_start

    # lines are the document's lines without line endings; path names the file in error messages.
    def self.parse(lines, path:)
      new(lines, path).tap(&:parse)
    end

    # Titles and descriptions are plain text on the site, so Markdown markup is dropped.
    def self.plain_text(markdown)
      markdown.gsub(/!?\[([^\]]*)\]\([^)]*\)/, '\1').gsub(/(\*\*|__)(.+?)\1/, '\2').delete("`").squeeze(" ").strip
    end

    def initialize(lines, path)
      @lines = lines
      @path = path
      @courses = nil
    end

    def parse
      read_title
      description = []
      fields = {}
      index = 1
      while index < @lines.length && !@lines[index].strip.empty?
        line = @lines[index].rstrip
        number = index + 1
        if line.match?(/\A[-*+] /)
          key, value = bullet(line, number)
          fail_at(number, "`#{key}` is listed twice") if fields.key?(key)
          fields[key] = read_value(key, value, number)
        elsif line.match?(/\A(#|```|~~~)/)
          fail_at(number, "end the header with a blank line before this line")
        elsif !fields.empty?
          fail_at(number, "write the description before the `- key: value` lines")
        else
          description << line.strip
        end
        index += 1
      end

      @description = plain_text(description.join(" "))
      fail_at(2, "add a one-line description under the title") if @description.empty?
      reject_liquid(@description, 2, "description")
      @permalink = fields["permalink"]
      fail_at(1, "add `- permalink: /prefix/name/` to the header") if @permalink.nil?
      @courses = fields["courses"]
      index += 1 while index < @lines.length && @lines[index].strip.empty?
      @body_start = index
    end

    private

    def read_title
      first = @lines.first.to_s
      if first.strip == "---"
        fail_at(1, "this file has front matter; imported documents start with `# Title` instead, and the header supplies the front matter")
      end
      fail_at(1, "start the document with `# Title` (found #{first.inspect})") unless first.match?(/\A# \S/)

      @title = plain_text(first.delete_prefix("# "))
      reject_liquid(@title, 1, "title")
    end

    def bullet(line, number)
      match = line.match(BULLET)
      fail_at(number, "header lines are `- key: value` (found #{line.inspect})") unless match

      key, value = match.captures
      unless ALLOWED.include?(key)
        hint = key == "course" ? " (`courses` takes the course and its week, such as {csa: {week: 4}})" : ""
        fail_at(number, "unknown header key `#{key}`; the keys are #{ALLOWED.map { |allowed| "`#{allowed}`" }.join(" and ")}#{hint}")
      end
      [key, value]
    end

    def read_value(key, raw, number)
      value = begin
        YAML.safe_load(raw)
      rescue Psych::Exception => e
        fail_at(number, "`#{key}` is not valid YAML: #{e.message}")
      end
      key == "permalink" ? check_permalink(value, number) : check_courses(value, number)
    end

    def check_permalink(value, number)
      return value if value.is_a?(String) && value.match?(PERMALINK)

      fail_at(number, "`permalink` must be a path such as /spring/ai/name/ (found #{value.inspect})")
    end

    def check_courses(value, number)
      valid = value.is_a?(Hash) && !value.empty? && value.all? do |course, placement|
        course.is_a?(String) && placement.is_a?(Hash) && placement.keys == ["week"] &&
          placement["week"].is_a?(Integer) && placement["week"] >= 0
      end
      return value if valid

      fail_at(number, "`courses` must look like {csa: {week: 4}} (found #{value.inspect})")
    end

    def reject_liquid(text, number, what)
      return unless text.match?(/\{\{|\{%/)

      fail_at(number, "the #{what} must not contain {{ or {%: Liquid would run it when the site is built")
    end

    # Titles and descriptions are plain text on the site, so Markdown markup is dropped.
    def plain_text(markdown)
      self.class.plain_text(markdown)
    end

    def fail_at(number, message)
      raise Error, "#{@path}:#{number}: #{message}"
    end
  end
end
