require "minitest/autorun"
require "open3"
require "tmpdir"
require "fileutils"

class UbuntuSetupTest < Minitest::Test
  ROOT = File.expand_path("..", __dir__)

  def with_environment
    Dir.mktmpdir("ubuntu-setup-") do |dir|
      bin = File.join(dir, "bin")
      home = File.join(dir, "home")
      FileUtils.mkdir_p([bin, home])
      log = File.join(dir, "commands")
      env = { "HOME" => home, "PATH" => "#{bin}:#{ENV.fetch("PATH")}", "COMMAND_LOG" => log }
      yield dir, bin, log, env
    end
  end

  def stub(bin, name, body)
    path = File.join(bin, name)
    File.write(path, "#!/bin/bash\n#{body}\n")
    File.chmod(0o755, path)
  end

  def test_ubuntu_setup_installs_openssl_build_dependencies_before_gems
    skip "Ubuntu setup intentionally refuses to run as root" if Process.euid.zero?
    with_environment do |dir, bin, log, env|
      File.write(File.join(env.fetch("HOME"), ".bashrc"), "")
      stub(bin, "sudo", 'echo "$*" >> "$COMMAND_LOG"')
      stub(bin, "sed", "exit 0")
      stub(bin, "gem", 'echo "gem $*" >> "$COMMAND_LOG"')
      %w[python pip ruby bundle].each { |name| stub(bin, name, "exit 0") }

      _, error, status = Open3.capture3(env, "bash", "#{ROOT}/scripts/activate_ubuntu.sh", chdir: dir)
      assert status.success?, error
      commands = File.readlines(log, chomp: true)
      assert_equal "apt update", commands.first
      install = commands.find { |line| line.start_with?("apt install ") }
      refute_nil install
      assert_includes install.split, "libssl-dev"
      assert_includes install.split, "pkg-config"
      assert_operator commands.index(install), :<, commands.index { |line| line.start_with?("gem install ") }
    end
  end

  def test_venv_stops_before_bundler_if_python_dependencies_fail
    with_environment do |dir, bin, log, env|
      FileUtils.mkdir_p(File.join(dir, "venv/bin"))
      File.write(File.join(dir, "venv/bin/activate"), "")
      File.write(File.join(dir, "requirements.txt"), "")
      stub(bin, "python", "exit 0")
      stub(bin, "pip", 'echo "pip $*" >> "$COMMAND_LOG"; exit 7')
      stub(bin, "bundle", 'echo "bundle $*" >> "$COMMAND_LOG"')

      _, _, status = Open3.capture3(env, "bash", "#{ROOT}/scripts/venv.sh", chdir: dir)
      refute status.success?
      assert_equal ["bundle --version", "pip install -r requirements.txt"], File.readlines(log, chomp: true)
    end
  end

  def test_venv_stops_if_bundle_configuration_fails
    with_environment do |dir, bin, log, env|
      FileUtils.mkdir_p(File.join(dir, "venv/bin"))
      File.write(File.join(dir, "venv/bin/activate"), "")
      File.write(File.join(dir, "requirements.txt"), "")
      stub(bin, "python", "exit 0")
      stub(bin, "pip", "exit 0")
      stub(bin, "bundle", 'echo "bundle $*" >> "$COMMAND_LOG"; if [ "$1" = config ]; then exit 8; fi')

      _, _, status = Open3.capture3(env, "bash", "#{ROOT}/scripts/venv.sh", chdir: dir)
      refute status.success?
      assert_equal ["bundle --version", "bundle config set --local path ./.bundle"], File.readlines(log, chomp: true)
    end
  end

  def test_make_retries_failed_bundle_install_without_writing_a_marker
    with_environment do |dir, bin, log, env|
      File.write(File.join(dir, "Gemfile"), "")
      stub(bin, "bundle", 'echo "bundle $*" >> "$COMMAND_LOG"; exit "${BUNDLE_STATUS:-0}"')
      env["GEM_HOME"] = dir
      command = ["make", "--no-print-directory", "-f", "#{ROOT}/Makefile", "bundle-install"]

      _, _, status = Open3.capture3(env.merge("BUNDLE_STATUS" => "7"), *command, chdir: dir)
      refute status.success?
      refute File.exist?(File.join(dir, ".bundle/install_marker"))

      _, error, status = Open3.capture3(env, *command, chdir: dir)
      assert status.success?, error
      assert File.exist?(File.join(dir, ".bundle/install_marker"))
      assert_equal ["bundle install", "bundle install"], File.readlines(log, chomp: true)
    end
  end
end
