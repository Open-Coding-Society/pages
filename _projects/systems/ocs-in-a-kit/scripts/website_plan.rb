#!/usr/bin/env ruby
# frozen_string_literal: true

unless ARGV.empty?
  warn "Usage: ruby _projects/systems/ocs-in-a-kit/scripts/website_plan.rb"
  warn "This is a read-only plan; construction and build options are not implemented."
  exit 1
end

puts <<~PLAN
  Website derivative: proposed construction plan
  READ ONLY: no files are copied, built, changed, or published.
  These are candidates for review, not an approved manifest or a working build.

  1. Review shared Jekyll sources
     _data/ _includes/ _layouts/ _plugins/ _sass/ assets/
     Select needed files and dependencies; do not copy these directories wholesale.
     Review navigation/, _posts/, images/, and other content separately.

  2. Review project sources and registration
     _projects/.makeprojects and _projects/systems/{ui-builder,gamebuilder}/
     Trace the local builders, runners, GameEngine assets, and their dependencies.
     Exclude classroom, communication, and backend features from Website.
     Project selection alone does not remove shared pages or network calls.

  3. Prepare Website-specific defaults
     _config.yml: branding, production origin, baseurl, SEO, and exclusions
     index.md: editable homepage and crawlable navigation
     README.md, Makefile, and deployment workflow: setup, build, and launch
     These replacement files and their source locations have not been designed.

  4. Before implementing construction
     Define an explicit file and project manifest and resolve dependencies.
     Stage a source tree; use the project build and Jekyll to check that tree.
     Verify local features without Flask, Spring, a database, or Docker.
     Check published content, network calls, metadata, and sitemap behavior.

  Organization setup and updates happen separately from derivative construction.
  Nothing in this plan modifies an organization-owned repository.
PLAN
