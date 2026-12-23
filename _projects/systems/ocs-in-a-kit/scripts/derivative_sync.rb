# frozen_string_literal: true

require "fileutils"
require "json"

module DerivativeSync
  MANIFESTS = {
    "website" => ".website-managed-files.json",
    "business" => ".business-managed-files.json",
    "education" => ".education-managed-files.json"
  }.freeze

  def self.paths(root, manifest:, required:)
    file = File.join(root, manifest)
    raise "Managed-file list is a symlink: #{file}" if File.symlink?(file)
    return [] if !required && !File.exist?(file)

    entries = JSON.parse(File.read(file))
    unless entries.is_a?(Array) && entries.all? { |path| path.is_a?(String) } && entries.uniq == entries
      raise "Invalid managed-file list in #{file}"
    end
    entries.each do |path|
      parts = path.split("/", -1)
      if path.start_with?("/") || parts.any? { |part| part.empty? || %w[. .. .git].include?(part) }
        raise "Unsafe managed path: #{path.inspect}"
      end
      current = root
      parts.each do |part|
        current = File.join(current, part)
        raise "Managed path crosses a symlink: #{path}" if File.symlink?(current)
      end
    end
    entries
  end

  def self.run(source, target, kit:)
    manifest = MANIFESTS.fetch(kit) { raise "Unknown derivative: #{kit}" }
    source = File.realpath(source)
    target = File.realpath(target)
    raise "Derivative target must be a Git checkout" unless File.directory?(File.join(target, ".git"))
    raise "Source and target must be separate" if source == target || source.start_with?("#{target}/") || target.start_with?("#{source}/")

    incoming = paths(source, manifest: manifest, required: true)
    raise "Managed-file list must include itself" unless incoming.include?(manifest)
    previous = paths(target, manifest: manifest, required: false)
    incoming.each do |path|
      raise "Missing staged file: #{path}" unless File.file?(File.join(source, path))
    end
    # Validate incoming paths against the target, including existing parent symlinks.
    (incoming + previous).uniq.each do |path|
      parts = path.split("/")
      current = target
      parts.each do |part|
        current = File.join(current, part)
        raise "Managed path crosses a symlink: #{path}" if File.symlink?(current)
      end
      raise "Managed path is a directory: #{path}" if File.directory?(current)
    end
    (previous - incoming).each do |path|
      file = File.join(target, path)
      File.delete(file) if File.file?(file)
    end
    incoming.each do |path|
      output = File.join(target, path)
      FileUtils.mkdir_p(File.dirname(output))
      FileUtils.copy_file(File.join(source, path), output)
      File.chmod(File.stat(File.join(source, path)).mode & 0o777, output)
    end
    puts "Transferred #{incoming.length} managed files; removed #{(previous - incoming).length} previously managed paths."
  end
end

if $PROGRAM_NAME == __FILE__
  abort "Usage: ruby #{__FILE__} #{DerivativeSync::MANIFESTS.keys.join('|')} STAGED_DIRECTORY TARGET_CHECKOUT" unless ARGV.length == 3
  kit, source, target = ARGV
  DerivativeSync.run(source, target, kit: kit)
end
