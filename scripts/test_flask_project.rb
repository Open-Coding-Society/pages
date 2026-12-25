require "json"
require "yaml"
require "date"
require "tmpdir"
require "jekyll"
require "nokogiri"
require_relative "publish_project"
require_relative "test_support/repo_docs_helper"
require_relative "../_projects/systems/blogs/plugins/api_runner"

include RepoDocsHelper

ROOT = File.expand_path("..", __dir__)
PROJECT = File.join(ROOT, "_projects/lessons/flask")

def assert(condition, message)
  abort("FAIL: #{message}") unless condition
end

def frontmatter(text)
  YAML.safe_load(text.split(/^---\s*$/, 3)[1], permitted_classes: [Date], aliases: true)
end

documents = Dir[File.join(PROJECT, "docs/**/*.md")].map do |path|
  [path, frontmatter(File.read(path))]
end
documents.concat(Dir[File.join(PROJECT, "notebooks/*.ipynb")].map do |path|
  notebook = JSON.parse(File.read(path))
  [path, frontmatter(notebook.fetch("cells").first.fetch("source").join)]
end)
primary_topics = YAML.safe_load_file(File.join(ROOT, "_projects/systems/topics/data/topics_primary.yml")).map(&:downcase)
documents.each do |path, data|
  assert(data["permalink"], "Stable permalink: #{path}")
  categories = Array(data["categories"]).map(&:downcase)
  assert((primary_topics & categories).first == "flask", "Listed under Flask by default in Topics: #{path}")
  source = if path.end_with?(".ipynb")
             JSON.parse(File.read(path)).fetch("cells").map { |cell| cell.fetch("source").join }.join("\n")
           else
             File.read(path)
           end
  assert(!source.match?(/postman/i), "Flask lessons consistently teach REST Client: #{path}")
  assert(!source.include?("/python/flask"), "Flask lesson uses canonical links: #{path}")
end
routes = documents.map { |_, data| data.fetch("permalink").sub(%r{/$}, "") }
assert(routes.uniq.size == routes.size, "No duplicate Flask permalinks")
map_lessons = %w[/flask/crash-course /flask/anatomy /flask/api /flask/jinja_ui]
(map_lessons + %w[/flask /flask/crash-course-build /flask/server-anatomy /flask/overview /flask/deploy]).each do |route|
  assert(routes.include?(route), "Flask lesson exists: #{route}")
end
api_lessons = %w[/flask/api/easy /flask/api/users /flask/api/microblog]
{ 9 => %w[/flask /flask/anatomy], 10 => %w[/flask/api] }.each do |week, scheduled_routes|
  scheduled = documents.select { |_, data| data.dig("courses", "csp", "week") == week }
  assert(scheduled.map { |_, data| data["permalink"] }.sort == scheduled_routes.sort,
    "Week #{week} has exactly its intended Flask pages")
end
api_routes = routes.grep(%r{\A/flask/api(?:/|\z)})
assert(api_routes.sort == (["/flask/api"] + api_lessons).sort,
  "The API collection contains only its hub and three lessons")
curated_routes = %w[/flask /flask/anatomy /flask/api] + api_lessons
documents.select { |_, data| curated_routes.include?(data["permalink"]) }.each do |path, data|
  body = File.read(path).split(/^---\s*$/, 3).last
  visible = [data["title"], data["description"], body].join("\n")
  assert(!visible.match?(/\bweeks?\b/i), "Teaching-week labels stay in metadata, not lesson content: #{path}")
end
assert(!File.exist?(File.join(ROOT, "hacks/api-usage/jokes_flask.md")),
  "The retired standalone jokes demo cannot duplicate the Jokes permalink")
assert(File.readlines(File.join(ROOT, "_projects/.makeprojects")).map(&:strip).include?("lessons/flask:education"),
       "Flask belongs to Education and stays opt-in for normal development")
assert(Dir[File.join(ROOT, "_notebooks/CSP/flask/**/*.ipynb")].empty?, "No old notebook sources remain")
structure_path, = documents.find { |_, data| data["permalink"] == "/flask/anatomy" }
structure_source = File.read(structure_path)
structure_body = structure_source.split(/^---\s*$/, 3).last
structure_liquid = Liquid::Template.parse(structure_body).render!("site" => { "baseurl" => "/preview" })
markdown = Jekyll::Converters::Markdown.new(Jekyll.configuration("config" => [], "quiet" => true))
flask_map_path, map_data = documents.find { |_, data| data["permalink"] == "/flask" }
assert(map_data.dig("courses", "csa", "week") == 2, "The Flask map remains shared with CSA week 2")
flask_map_source = File.read(flask_map_path)
flask_map_body = flask_map_source.split(/^---\s*$/, 3).last
flask_map = Nokogiri::HTML.fragment(markdown.convert(flask_map_body))
assert(flask_map.at_css("h2#create-performance-task-priorities"), "The top-level Flask guide includes Create task priorities")
cpt_priorities = ["Program with Purpose", "Input", "Output", "List or Other Collection",
        "Student-Developed Procedure", "Sequencing", "Selection", "Iteration",
        "Calling Procedures", "Testing and Errors"]
assert(flask_map.css("tbody tr td:first-child").map(&:text) == cpt_priorities,
  "Create priorities cover purpose, input/output, abstraction, algorithm, calls, and testing")
assert(flask_map.text.include?("parameters must matter") && flask_map.text.include?("sequencing, selection, and iteration together"),
  "Create guidance distinguishes a qualifying procedure and its algorithm from scattered framework code")
assert(flask_map.text.include?("Personalized Project Reference") && flask_map.text.include?("completed on the AP exam"),
  "Submission guidance distinguishes the PPR from exam-day written responses")
%w[https://apcentral.collegeboard.org/courses/ap-computer-science-principles/exam
   https://apcentral.collegeboard.org/media/pdf/ap-csp-student-task-directions.pdf
   https://apcentral.collegeboard.org/media/pdf/ap-csp-personalized-project-reference-tip-sheet.pdf].each do |url|
  assert(flask_map.at_css("a[href='#{url}']"), "Create guidance links its official source: #{url}")
end
structure = Nokogiri::HTML.fragment(markdown.convert(structure_liquid))
assert(structure.css("style, script, html, head, body, [style], [onclick]").empty?,
  "Structure guide uses shared styling and native navigation, not a nested page or inline code")
assert(structure.at_css("nav .ocs__tree .ocs__tree") && structure.at_css(".ocs__table-wrap > .ocs__table"),
  "Structure guide uses OCS tree and responsive table grammar")
structure.css('nav a[href^="#"]').each do |link|
  assert(structure.at_css(link["href"]), "Structure tree destination exists: #{link['href']}")
end
assert(structure.css("[id]").map { |element| element["id"] }.uniq.size == structure.css("[id]").size,
  "Structure guide anchor IDs are unique")
assert(structure.at_css("#db-init-py .ocs__callout").text.include?("drop and recreate"),
  "Database initialization is explicitly identified as destructive")
assert(structure.at_css("#demo-app").text.include?("5001") && structure.at_css("#init-py").text.include?("8587"),
  "The standalone demo and full backend are distinguished")
assert(structure.at_css('a[href="/preview/flask/api"]'),
  "The retained structure guide links to the central API hub with the site base URL")
assert(structure.at_css("#main-py").text.include?("from __init__ import app, db, login_manager"),
  "Startup example imports the existing shared app")
%w[api/user.py model/user.py hacks/joke_api.py hacks/jokes.py api/microblog_api.py model/microblog.py].each do |path|
  assert(structure.at_css("[data-flask-path='#{path}']"), "Structure guide includes the teaching source: #{path}")
end
# Safe mode skips plugins and the remote theme, so includes render from _includes without a full build.
include_site = Jekyll::Site.new(Jekyll.configuration("source" => ROOT, "config" => [], "quiet" => true, "safe" => true))
lesson_documents = api_lessons.map do |route|
  path, = documents.find { |_, data| data["permalink"] == route }
  body = File.read(path).split(/^---\s*$/, 3).last
  liquid = Liquid::Template.parse(body).render!({ "site" => { "baseurl" => "/preview" }, "page" => { "permalink" => route } },
    registers: { site: include_site })
  rendered = Nokogiri::HTML.fragment(markdown.convert(liquid))
  assert(rendered.at_css('a[href="/preview/flask/api"]'), "Each API lesson links back to its hub: #{route}")
  assert(rendered.text.include?("manual checks"), "API checks are not presented as automated tests: #{route}")
  rendered
end
requests = lesson_documents.flat_map { |document| document.css("pre code").map(&:text) }.join("\n")
[
  "GET {{baseUrl}}/api/{{survey}}/count",
  "GET {{baseUrl}}/api/id",
  "GET {{baseUrl}}/api/microblog?limit=5",
  "POST {{baseUrl}}/api/microblog"
].each do |request|
  assert(requests.lines.map(&:strip).include?(request), "REST Client request survives Liquid: #{request}")
end
assert(!requests.include?("@baseUrl"), "Examples inherit the selected backend REST Client environment")
assert(JSON.parse(requests.split("\n\n").last.strip) == { "content" => "" },
       "Authenticated negative microblog example validates empty content without creating a post")
assert(lesson_documents[1].text.include?("kasm_server_needed"), "User lesson warns about provisioning side effects")
assert(lesson_documents[0].text.include?("hacks/joke.http") && !requests.include?("/api/jokes"),
  "Jokes uses the Flask starter instead of maintaining a second copy of the requests")
assert(lesson_documents[0].css(".file-runner-container").map { |runner| [runner["data-file-name"], runner["data-file-source"]] } ==
       %w[data_functions.py routes.py manual_checks.http].map { |name| [name, "github"] },
  "The Jokes homework submits each pushed file, read from its GitHub link, under its own name")
assert(lesson_documents[1].text.include?("model/user.py") && lesson_documents[2].text.include?("model/microblog.py"),
  "User and microblog lessons identify the corresponding model calls")
assert(lesson_documents[2].text.include?("/api/microblog/page/flask_api_microblog"),
  "The UI Builder exercise reads the topic created by posting on the Microblog lesson")
retired_routes = %w[/flask--api /flask-debug-walk /python/flask/api/contracts-testing /flask-api
          /flask-code-login /flask-code-sign-up /microblog /python/flask/api/microblog/reference
          /api-basics/lesson/intro-extended /api-basics/lesson/async /api-basics/lesson/hacks
          /api-basics/lesson/handling-data /python/flask/api/basics/error-handling /digital-famine/microblog/api]
assert((routes & retired_routes).empty?, "Superseded API routes are no longer published sources")
flask_checkout = File.expand_path("../flask", ROOT)
if File.directory?(flask_checkout)
  structure.css("[data-flask-path]").each do |entry|
    assert(File.exist?(File.join(flask_checkout, entry["data-flask-path"])),
      "Documented path exists in sibling Flask checkout: #{entry['data-flask-path']}")
  end
end
Dir.mktmpdir("flask-publication-") do |directory|
  # Exercise a clean checkout without requiring Flask, network access or a previous import.
  destination = File.realpath(directory)
  config = RepoDocs::Config.load(File.join(ROOT, "_config.yml")).find { |entry| entry.name == "flask" }
  assert(config, "Flask publishes backend readings through doc_imports")
  project = File.join(destination, "_projects/lessons/flask")
  FileUtils.mkdir_p(project)
  FileUtils.cp_r(%w[docs data _includes images plugins distribution.json].map { |name| File.join(PROJECT, name) }, project)
  jokes_api = "/flask/api/easy/jokes-api/"
  jokes_data = "/flask/api/easy/jokes-data"
  backend = write_files(File.join(destination, "backend"),
    "docs/hacks/jokes-api.md" => document("Jokes API", jokes_api, "[Data](jokes-data.md)"),
    "docs/hacks/jokes-data.md" => document("Jokes data", jokes_data),
    "docs/users/user-api.md" => document("User API", "/flask/users/api/", "[Model](user-model.md)"),
    "docs/users/user-model.md" => document("User model", "/flask/users/model/", "[Source](../../model/user.py)"),
    "model/user.py" => "")
  run_import(destination, backend, config: config)
  FileUtils.mkdir_p(File.join(destination, "scripts"))
  FileUtils.cp(File.join(__dir__, "publish_project.rb"), File.join(destination, "scripts"))
  output, status = Open3.capture2e("make", "-C", project, "-f", File.join(ROOT, "_projects/_template/Makefile"),
                                  "assets", "WORKSPACE_ROOT=#{destination}")
  assert(status.success?, "The Flask project publishes its maps, lessons and images: #{output}")
  readings = Dir[File.join(destination, "_posts/projects/flask/imported-docs/**/*.md")].to_h do |path|
    data = frontmatter(File.read(path))
    route = data.fetch("permalink")
    assert(data["categories"] == ["Flask"], "Backend reading belongs to Flask: #{route}")
    assert(!routes.include?(route.chomp("/")), "Backend reading must not replace an authored lesson: #{route}")
    [route, data["topic_group"]]
  end
  {
    "Hacks" => [lesson_documents[0], [jokes_api, jokes_data]],
    "Users" => [lesson_documents[1], %w[/flask/users/api/ /flask/users/model/]]
  }.each do |group, (lesson, links)|
    links.each do |route|
      assert(readings[route] == group, "#{route} appears on the #{group} card")
      assert(lesson.at_css("a[href='/preview#{route}']"), "#{group} lesson links to #{route}")
    end
  end
  if File.directory?(File.join(flask_checkout, "docs"))
    run_import(destination, flask_checkout, config: config)
    guides = Dir[File.join(config.staging_dir(destination), "**/*.md")].to_h do |path|
      [frontmatter(File.read(path)).fetch("permalink"), path]
    end
    preview = write_files(File.join(destination, "preview"),
      "_layouts/post.html" => "{{ content }}", "guide.md" => File.read(guides.fetch(jokes_api)))
    FileUtils.mkdir_p(File.join(preview, "_includes"))
    FileUtils.cp_r(File.join(ROOT, "_includes/runners"), File.join(preview, "_includes"))
    site = Jekyll::Site.new(Jekyll.configuration(
      "source" => preview, "destination" => File.join(preview, "_site"), "quiet" => true,
      "layouts_dir" => File.join(preview, "_layouts"), "includes_dir" => File.join(preview, "_includes"),
      "config" => [], "plugins_dir" => File.join(ROOT, "_projects/systems/blogs/plugins"), "incremental" => false
    ))
    site.process
    api = Nokogiri::HTML.fragment(File.read(File.join(preview, "_site", jokes_api, "index.html")))
    runners = api.css(".api-runner-container")
    assert(runners.size == 1, "The imported Jokes reading uses one API Runner")
    examples = JSON.parse(runners.first["data-requests"])
    assert(examples.map { |item| item.fetch("method") } == %w[GET GET GET GET PUT PUT] && examples.none? { |item| item["local"] },
      "Jokes offers four reads and both signed-in votes on local and deployed Pages")
    starter = File.readlines(File.join(flask_checkout, "hacks/joke.http")).grep(/^(GET|PUT) /).map(&:strip)
    assert(starter.size == examples.size, "The browser and REST Client offer the same requests")
    assert(starter.first(2) == ["GET {{baseUrl}}/api/jokes/count", "GET {{baseUrl}}/api/jokes"], "Count and list are the first reads")
    starter.zip(examples).each do |line, example|
      method, url = line.split
      address = url.sub("{{baseUrl}}", '${pythonURI}')
      code = example.fetch("code")
      # The runner stops when the example finishes, so an unreturned .then chain never shows a response.
      waits = code.include?("return fetch(`#{address}`") || code.include?("await fetch(`#{address}`")
      assert(example["method"] == method && waits &&
        code.include?("...fetchOptions") && code.include?("method: '#{method}'"),
        "The browser example waits for its request, uses the site's request options and matches the REST Client starter: #{line}")
    end
    assert(api.at_css("a[href='#{jokes_data}']"), "The API guide links to the imported data guide")
    data = File.read(guides.fetch(jokes_data))
    assert(data.include?("hacks/jokes.py") && data.include?("jokes.json"), "Data guide traces the JSON file to its source")
  end
  Dir[File.join(PROJECT, "docs/**/*.md")].each do |source|
    relative = Pathname.new(source).relative_path_from(Pathname.new(File.join(PROJECT, "docs"))).to_s
    output = File.join(destination, "_posts/projects/flask/docs", relative)
    assert(File.exist?(output) && File.read(output) == File.read(source),
           "Markdown is published before course splitting without duplicate output names: #{source}")
  end
  assert(!Dir.exist?(File.join(destination, "_posts/flask")),
         "Flask documentation stays inside the standard project output root")

  ProjectPublisher.run("publish", File.join(ROOT, "_projects/systems/topics"), destination)
  # A previous full build may have left this generated redirect in a dev checkout.
  old_map = {
    "layout" => "projects/courses/reader-redirect", "permalink" => "/python/flask/csp/",
    "reader_redirect_url" => "/python/flask", "reader_redirect_course" => "csp",
    "search_exclude" => true, "sitemap" => false
  }
  write_files(destination,
    "_posts/projects/flask/docs/2026-10-16-flask-infograph_csp.md" => "#{old_map.to_yaml}---\n",
    "_layouts/post.html" => "{{ content }}",
    "_layouts/projects/courses/reader-redirect.html" => File.read(File.join(ROOT, "_projects/systems/courses/reader/redirect.html")),
    "_includes/tailwind/infograph.html" => File.read(File.join(ROOT, "_includes/tailwind/infograph.html")),
    "_data/example.yml" => "Topics: [{link: /original}]",
    "example.md" => "---\ninfoGraph: example\n---\n{% include tailwind/infograph.html %}")
  FileUtils.cp_r(File.join(ROOT, "_includes/runners"), File.join(destination, "_includes"))
  output_dir = File.join(destination, "_site")
  site = Dir.chdir(destination) do
    Jekyll::Site.new(Jekyll.configuration(
      "source" => destination, "destination" => output_dir, "config" => [], "quiet" => true,
      "future" => true, "strict_front_matter" => true, "baseurl" => "/education",
      "exclude" => %w[backend navigation preview scripts]
    )).tap(&:process)
  end
  html = ->(file) { Nokogiri::HTML(File.read(File.join(output_dir, file))) }
  assignment = html.call("flask/api/easy.html")
  provider = assignment.at_css("#runner-survey-config")
  assert(provider, "The survey assignment has an editable JavaScript configuration cell")
  assert(provider.at_css('[data-hook="save"]') && !provider.at_css('[data-hook="run"], .output-container'),
    "The SurveyConfig cell is edit-and-save only, with no Run or output")
  assert(assignment.at_css("#runner-survey-check [data-hook='run']"),
    "The SurveyConfig check cell still runs")
  assert(assignment.at_css("#api-runner-votes + script").text.include?("teamBackend: true"),
    "Only the survey assignment opts its votes runner into team backends")
  examples = JSON.parse(assignment.at_css("#api-runner-votes")["data-requests"])
  sections = JSON.parse(assignment.at_css("#api-ui-votes")["data-sections"])
  request_ids = examples.map { |item| item.fetch("id") }
  assert(request_ids == %w[count list one up down] && examples.none? { |item| item["local"] } &&
    request_ids == sections.map { |item| item.fetch("id") },
    "Each deployed survey request retains its paired drawing section")
  verify_survey = <<~'JS'
    import assert from 'node:assert/strict';
    import { readFileSync } from 'node:fs';
    import { updateDependencies } from './assets/js/pages/runners/core/DependencyBlocks.js';
    const { config, check, examples } = JSON.parse(readFileSync(0, 'utf8'));
    function withSettings(code, subdomain, survey) {
      const source = config
        .replace("const subdomain = 'flask';", `const subdomain = '${subdomain}';`)
        .replace("const survey = 'jokes';", `const survey = '${survey}';`);
      return updateDependencies(code, 'javascript', [{ source, language: 'javascript' }], ['SurveyConfig']).code;
    }
    function request(example, subdomain, survey) {
      return new Function('fetch', 'fetchOptions', withSettings(example.code, subdomain, survey));
    }
    function checked(subdomain, survey) {
      const lines = [];
      new Function('console', withSettings(check, subdomain, survey))({ log: (...parts) => lines.push(parts.join(' ')) });
      return lines.join('\n');
    }
    const starter = [];
    await request(examples[0], 'flask', 'jokes')(async (url) => {
      starter.push(url);
      return Response.json({ count: 18 });
    }, { method: 'GET' });
    assert.deepEqual(starter, ['https://flask.opencodingsociety.com/api/jokes/count']);
    assert.match(checked('flask', 'jokes'), /SurveyConfig is correct: true/);
    assert.match(checked('team.example', 'cars'), /Subdomain .*: false/);
    assert.match(checked('team-5', 'cars/list'), /Survey .*: false/);
    for (const survey of ['candy', 'cars']) {
      const calls = [];
      const send = async (url, options) => {
        calls.push([options.method, url]);
        return Response.json({ count: 5 });
      };
      for (const example of examples) {
        await request(example, 'team-5', survey)(send, { method: 'GET' });
      }
      const base = `https://team-5.opencodingsociety.com/api/${survey}`;
      assert.deepEqual(calls, [
        ['GET', `${base}/count`], ['GET', base], ['GET', `${base}/0`],
        ['PUT', `${base}/up/0`], ['PUT', `${base}/down/0`],
      ]);
    }
  JS
  input = {
    config: JSON.parse(provider["data-default-code"]),
    check: JSON.parse(assignment.at_css("#runner-survey-check")["data-default-code"]),
    examples: examples,
  }
  _, error, result = Open3.capture3("node", "--input-type=module", "-e", verify_survey, stdin_data: input.to_json, chdir: ROOT)
  assert(result.success?, "Changing just the saved team and survey retargets the five requests: #{error}")
  assert(html.call("example.html").at_css('#rows a[href="/education/original"]'), "Root-data infographics still work")
  { "flask" => map_lessons, "flask/api" => api_lessons }.each do |path, links|
    map = html.call("#{path}.html")
    assert(map.css("#rows a").map { |a| a["href"] } == links.map { |link| "/education#{link}" },
      "#{path} renders the project map in lesson order under the site's base URL")
    map.css("#rows a").each do |link|
      image = link.at_css("img")["src"]
      assert(image.start_with?("/education/images/projects/flask/") && File.file?(File.join(output_dir, image.delete_prefix("/education/"))),
        "Published Flask map illustration: #{image}")
    end
  end
  assert(!html.call("flask/api.html").text.match?(/\bweeks?\b/i), "API map content does not repeat the course schedule")
  assert(html.call("flask.html").at_css("#create-performance-task-priorities"), "The Create task link still has a target")
  %w[flask flask/api flask/api/microblog flask/anatomy flask/jinja_ui flask/crash-course-build].each do |path|
    target = html.call("python/#{path}.html").at_css("#reader-destination")
    assert(target["href"] == "/education/#{path}?context=topics", "Old classroom bookmark opens #{path}")
  end
  %w[csp csa].each do |course|
    assert((site.posts.docs + site.pages).count { |doc| doc.url == "/python/flask/#{course}/" } == 1,
      "Only one redirect owns the old #{course} map URL, even after a previous course split")
    target = html.call("python/flask/#{course}/index.html").at_css("#reader-destination")
    assert(target["href"] == "/education/flask?context=course&course=#{course}", "Keep the #{course} map context")
  end
  catalog = JSON.parse(File.read(File.join(output_dir, "assets/js/projects/topics/data.json")))
  assert(catalog.none? { |doc| doc["url"].start_with?("/python/flask") }, "No redirect appears in Topics")
  curated_routes.each do |route|
    assert(catalog.count { |doc| doc["url"] == route && doc["categories"].include?("flask") } == 1,
      "Topics contains one Flask entry for #{route}")
  end
end
puts "PASS: #{documents.size} Flask sources, API hub, three API lessons, and retained non-API references"
