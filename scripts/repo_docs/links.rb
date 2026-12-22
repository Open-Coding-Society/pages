module RepoDocs
  # Turns a document body that reads correctly on GitHub into one that reads correctly on the
  # Pages site. Liquid in the text is shown as text, and every relative link is resolved:
  #
  # * another imported document becomes a link to its page (the heading anchors are the same);
  # * any other file or folder in the repository becomes a GitHub link at the imported commit;
  # * a link to something that is not there is an error, so a rename upstream fails the build
  #   instead of publishing a dead link.
  class Links
    EXTERNAL = %r{\A(?:[A-Za-z][A-Za-z0-9+.-]*:|//)}
    FENCE = /\A\s*(?:(`{3,})[^`]*|(~{3,}).*)\z/
    # A code span or an inline link, whichever starts first, so link-like text inside code is left alone.
    TOKEN = /
      (?<code>(?<!`)(?<ticks>`+)(?!`).+?(?<!`)\k<ticks>(?!`))
      |
      (?<bang>!?)\[(?<label>(?:[^\[\]\\]|\\.|\[[^\]]*\])*)\]
      \(\s*(?<target><[^>\n]*>|(?:[^\s()\\]|\\.|\([^\s()]*\))*)(?<title>(?:\s+(?:"[^"]*"|'[^']*'))?)\s*\)
    /x
    CODE_SPAN = /(?<!`)(`+)(?!`).+?(?<!`)\1(?!`)/
    REFERENCE = /\A( {0,3}\[(?!\^)[^\]]+\]:\s*)(<[^>]*>|\S+)(.*)\z/
    HTML_ATTRIBUTE = /\b(?:href|src)\s*=\s*(["'])(.*?)\1/i

    # path is the document's absolute path, root the repository's, and permalinks maps the
    # absolute path of every imported document to its permalink. tree says which repository paths
    # exist (see tree.rb) and ref is the commit (or branch) repository links point at. Problems
    # are appended to errors as "file:line: message".
    def initialize(path:, root:, permalinks:, tree:, repo:, ref:, errors:)
      @path = path
      @root = root
      @permalinks = permalinks
      @tree = tree
      @repo = repo
      @ref = ref
      @errors = errors
    end

    # lines is the body; first_number is the file line number of its first line.
    def rewrite(lines, first_number)
      fence = nil
      lines.each_with_index.map do |line, offset|
        if fence
          fence = nil if closes_fence?(line, fence)
          escape_liquid(line)
        elsif (match = line.match(FENCE))
          fence = match[1] || match[2]
          escape_liquid(line)
        else
          rewrite_line(escape_liquid(line), first_number + offset)
        end
      end
    end

    private

    # Jekyll runs Liquid over the whole file, code blocks included.
    def escape_liquid(line)
      line.gsub(/\{\{|\{%/) { |opener| "{% raw %}#{opener}{% endraw %}" }
    end

    def closes_fence?(line, opening)
      line.match?(/\A\s*#{Regexp.escape(opening[0])}{#{opening.length},}\s*\z/)
    end

    def rewrite_line(line, number)
      if (definition = line.match(REFERENCE))
        return "#{definition[1]}#{retarget(definition[2], number)}#{definition[3]}"
      end

      reject_relative_html(line, number)
      rewrite_inline(line, number)
    end

    def rewrite_inline(text, number)
      text.gsub(TOKEN) do
        match = Regexp.last_match
        next match[0] if match[:code]

        image = match[:bang]
        target = image.empty? ? retarget(match[:target], number) : reject_relative_image(match[:target], number)
        "#{image}[#{rewrite_inline(match[:label], number)}](#{target}#{match[:title]})"
      end
    end

    def reject_relative_html(line, number)
      line.gsub(CODE_SPAN) { |span| " " * span.length }.scan(HTML_ATTRIBUTE) do |_quote, target|
        error(number, "the relative link `#{target}` in HTML would not work on the site; use a Markdown link") unless external?(target)
      end
    end

    def retarget(target, number)
      inner = target.start_with?("<") && target.end_with?(">") ? target[1..-2] : target
      return target if inner.empty? || inner.start_with?("#") || inner.match?(EXTERNAL)

      path, fragment = inner.split("#", 2)
      absolute = resolve(path, number)
      return target if absolute.nil?

      suffix = fragment ? "##{fragment}" : ""
      if (permalink = @permalinks[absolute])
        return "{{ site.baseurl }}#{permalink}#{suffix}"
      end

      repo_path = absolute.delete_prefix(@root).delete_prefix("/")
      kind = @tree.kind(repo_path)
      if kind.nil?
        error(number, "`#{path}` resolves to `#{repo_path}`, which is not in the repository (check the spelling, the letter case and the number of `../`)")
        return target
      end
      relative = repo_path.split("/").map { |part| percent_encode(part) }.join("/")
      "https://github.com/#{@repo}/#{kind}/#{@ref}#{"/" unless relative.empty?}#{relative}#{suffix}"
    end

    def reject_relative_image(target, number)
      inner = target.delete_prefix("<").delete_suffix(">")
      error(number, "the relative image `#{inner}` would not be published; link to an https URL instead") unless external?(inner)
      target
    end

    def external?(target)
      target.empty? || target.start_with?("#") || target.match?(EXTERNAL)
    end

    # GitHub reads a leading / as the repository root.
    def resolve(path, number)
      decoded = percent_decode(path)
      if decoded.include?("\0")
        error(number, "`#{path}` is not a valid file name")
        return nil
      end

      absolute = File.expand_path(decoded.start_with?("/") ? File.join(@root, decoded) : File.join(File.dirname(@path), decoded))
      return absolute if absolute == @root || absolute.start_with?("#{@root}/")

      error(number, "`#{path}` points outside the repository")
      nil
    end

    def percent_decode(text)
      text.gsub(/(?:%\h\h)+/) { |run| [run.delete("%")].pack("H*").force_encoding(Encoding::UTF_8).scrub }
    end

    def percent_encode(segment)
      segment.gsub(/[^A-Za-z0-9\-._~]/) { |char| char.bytes.map { |byte| format("%%%02X", byte) }.join }
    end

    def error(number, message)
      @errors << "#{@path.delete_prefix("#{@root}/")}:#{number}: #{message}"
    end
  end
end
