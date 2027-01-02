require "jekyll"
require "tmpdir"
require_relative "../../../../scripts/publish_project"

module RunnerSite
  def self.with_includes
    Dir.mktmpdir("runner-includes-") do |source|
      ProjectPublisher.run("publish", File.expand_path("..", __dir__), source)
      yield Jekyll::Site.new(Jekyll.configuration(
        "source" => source, "destination" => File.join(source, "_site"),
        "includes_dir" => File.join(source, "_includes"), "baseurl" => "/preview",
        "config" => [], "plugins_dir" => [], "quiet" => true
      ))
    end
  end
end
