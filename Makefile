HOST ?= localhost
PORT ?= 4500
LOG_FILE = /tmp/jekyll$(PORT).log
PYTHON := venv/bin/python3
CONVERT_JOBS ?= 4
CONVERT_FLAGS ?=
DOCX_FLAGS ?=
DOCX_VERBOSE = $(if $(filter convert convert-docx,$(MAKECMDGOALS)),--verbose,)

SHELL = /bin/bash -c
.SHELLFLAGS = -e

# Ensure ruby user gems are in PATH and GEM_HOME, and locale is UTF-8
ifeq ($(GEM_HOME),)
  ifneq ($(wildcard $(HOME)/.local/gems),)
    export GEM_HOME := $(HOME)/.local/gems
  else
    export GEM_HOME := $(shell ruby -e 'puts Gem.user_dir' 2>/dev/null)
  endif
endif
ifneq ($(GEM_HOME),)
  export PATH := $(GEM_HOME)/bin:$(PATH)
endif
export LC_ALL ?= C.UTF-8


DESTINATION_DIRECTORY = _posts

###########################################
# Project Selection Logic
###########################################

PROJECT_FILE := _projects/.makeprojects

# All registered projects (strip comments/blank lines, ignore metadata)
ALL_PROJECTS := $(shell awk -F: '/^[[:space:]]*(\043|$$)/ { next } { print $$1 }' $(PROJECT_FILE))

# Match complete comma-separated tags, independent of their order.
projects_with_tag = $(shell awk -F: -v tag='$(1)' '/^[[:space:]]*(\043|$$)/ { next } { n = split($$2, tags, ","); for (i = 1; i <= n; i++) if (tags[i] == tag) { print $$1; break } }' $(PROJECT_FILE))
DEV_PROJECTS := $(call projects_with_tag,dev)
WEBSITE_PROJECTS := $(call projects_with_tag,website)
BUSINESS_PROJECTS := $(call projects_with_tag,business)
EDUCATION_PROJECTS := $(call projects_with_tag,education)
VR_PROJECTS := $(call projects_with_tag,vr)
SYSTEM_DOC_PROJECTS := $(foreach proj,$(filter systems/%,$(ALL_PROJECTS)),$(if $(wildcard _projects/$(proj)/docs/ARCHITECTURE.md),$(proj)))

# Known top-level targets (add to this if needed)
KNOWN_TARGETS := \
	default dev website business education vr serve build clean stop reload refresh help \
	serve-minima serve-cayman serve-yat serve-so-simple serve-hydejack \
	build-minima build-cayman build-yat build-so-simple \
	convert convert-docx convert-docx-config convert-single convert-registered-notebooks \
	watch-notebooks watch-projects watch-files bundle-install jekyll-serve \
	generate-makefiles build-project-includes build-registered-projects build-registered-docs build-system-docs build-dev-projects import-repo-docs \
	watch-registered-projects clean-registered-projects clean-removed-projects watch-dev-projects \
	list-projects split-courses clean-courses clean-generated-makefiles use-minima use-cayman use-yat \
	use-so-simple use-hydejack watch-rebuild

###########################################
# Capture ORIGINAL CLI Goals
###########################################

ifeq ($(MAKELEVEL),0)
  ORIGINAL_GOALS := $(MAKECMDGOALS)
else
  ORIGINAL_GOALS :=
endif

# Extract extra project names from ORIGINAL goals
EXTRA_PROJECTS_RAW = $(filter-out $(KNOWN_TARGETS),$(ORIGINAL_GOALS))

# Validate extras (LAZY evaluation so order works)
VALID_EXTRA_PROJECTS = $(filter $(ALL_PROJECTS),$(EXTRA_PROJECTS_RAW))
INVALID_EXTRA_PROJECTS = $(filter-out $(ALL_PROJECTS),$(EXTRA_PROJECTS_RAW))

# Warn only at top-level make
ifeq ($(MAKELEVEL),0)
ifneq ($(INVALID_EXTRA_PROJECTS),)
$(warning ⚠ Unknown project(s): $(INVALID_EXTRA_PROJECTS))
endif
endif

# Final dev project set
ACTIVE_DEV_PROJECTS = $(sort $(DEV_PROJECTS) $(VALID_EXTRA_PROJECTS))

###########################################
# Project Runner
###########################################

define run_projects
	@for proj in $(1); do \
		if [ -d "_projects/$$proj" ]; then \
			if [ ! -f "_projects/$$proj/Makefile" ] || \
				{ ! git ls-files --error-unmatch "_projects/$$proj/Makefile" >/dev/null 2>&1 && \
				  ! cmp -s _projects/_template/Makefile "_projects/$$proj/Makefile"; }; then \
				echo "📋 Generating Makefile for $$proj (from template)"; \
				cp "_projects/_template/Makefile" "_projects/$$proj/Makefile"; \
			fi; \
			echo "$(2): $$proj"; \
			$(MAKE) -C "_projects/$$proj" $(3) || exit 1; \
		else \
			echo "Project directory not found: $$proj" >&2; exit 1; \
		fi; \
	done
endef

default: serve-current
	@touch /tmp/.notebook_watch_marker
	@make watch-rebuild &
	@make watch-notebooks &
	@make watch-projects &
	@make watch-files &
	@echo "Server running in background on http://localhost:$(PORT)"
	@echo "  View logs: tail -f $(LOG_FILE)"
	@echo "  Stop: make stop"

# File watcher - monitors log for file changes and triggers conversion
watch-files:
	@echo "Watching for file changes (auto-convert on save)..."
	@(tail -f $(LOG_FILE) | while read line; do \
		if echo "$$line" | grep -q "Regenerating:"; then \
			echo "$$line"; \
			echo $$(date +%s) > /tmp/.jekyll_regenerating; \
		elif echo "$$line" | grep -q "\.\.\.done in"; then \
			rm -f /tmp/.jekyll_regenerating; \
			echo "  ✓ $$line"; \
		elif echo "$$line" | grep -q "_notebooks/.*\.ipynb"; then \
			echo "$$line"; \
			notebook=$$(echo "$$line" | grep -o '_notebooks/[^[:space:]]*\.ipynb'); \
			make convert-single NOTEBOOK_FILE="$$notebook" & \
		elif echo "$$line" | grep -q "_docx/.*\.docx"; then \
			echo "$$line"; \
			docx=$$(echo "$$line" | grep -o '_docx/[^[:space:]]*\.docx'); \
			make convert-docx-single DOCX_FILE="$$docx" & \
		fi; \
	done) 2>/dev/null & \
	sleep 2; \
	while true; do \
		if [ -f /tmp/.jekyll_regenerating ]; then \
			START=$$(cat /tmp/.jekyll_regenerating); \
			NOW=$$(date +%s); \
			ELAPSED=$$((NOW - START)); \
			if [ $$((ELAPSED % 10)) -eq 0 ] && [ $$ELAPSED -gt 0 ]; then \
				echo "  Still regenerating... ($$ELAPSED seconds elapsed)"; \
			fi; \
		fi; \
		sleep 1; \
	done

use-minima:
	@echo "Switching to Minima theme..."
	@cp _themes/minima/_config.yml _config.yml
	@cp _themes/minima/Gemfile Gemfile
	@cp _themes/minima/opencs.html _layouts/opencs.html
	@cp _themes/minima/page.html _layouts/page.html
	@cp _themes/minima/post.html _layouts/post.html
	@$(PYTHON) scripts/update_color_map.py minima || echo "⚠ Color map update failed, continuing..."
	@echo "✓ Minima theme activated"

use-cayman:
	@echo "Switching to Cayman theme..."
	@cp _themes/cayman/_config.yml _config.yml
	@cp _themes/cayman/Gemfile Gemfile
	@cp _themes/cayman/opencs.html _layouts/opencs.html
	@cp _themes/cayman/page.html _layouts/page.html
	@cp _themes/cayman/post.html _layouts/post.html
	@$(PYTHON) scripts/update_color_map.py cayman || echo "⚠ Color map update failed, continuing..."
	@echo "✓ Cayman theme activated"

use-hydejack:
	@echo "Switching to Hydejack theme..."
	@cp _themes/hydejack/_config.yml _config.yml
	@cp _themes/hydejack/Gemfile Gemfile
	@cp _themes/hydejack/opencs.html _layouts/opencs.html
	@cp _themes/hydejack/page.html _layouts/page.html
	@cp _themes/hydejack/post.html _layouts/post.html
	@$(PYTHON) scripts/update_color_map.py hydejack || echo "⚠ Color map update failed, continuing..."
	@echo "✓ Hydejack theme activated"

use-so-simple:
	@cp _themes/so-simple/_config.yml _config.yml
	@cp _themes/so-simple/Gemfile Gemfile
	@cp _themes/so-simple/opencs.html _layouts/opencs.html
	@cp _themes/so-simple/page.html _layouts/page.html
	@cp _themes/so-simple/post.html _layouts/post.html
	@cp _themes/so-simple/navigation.yml _data/navigation.yml

use-yat:
	@cp _themes/yat/_config.yml _config.yml
	@cp _themes/yat/Gemfile Gemfile
	@cp _themes/yat/opencs.html _layouts/opencs.html
	@cp _themes/yat/page.html _layouts/page.html
	@cp _themes/yat/post.html _layouts/post.html

serve-hydejack: use-hydejack clean
	@make serve-current

build-tactile: use-tactile build-current

# Serve with selected theme
serve-minima: use-minima clean
	@make serve-current

serve-text: use-text clean
	@make serve-current

serve-cayman: use-cayman clean
	@make serve-current

serve-so-simple: use-so-simple clean
	@make serve-current

serve-yat: use-yat clean
	@make serve-current

###########################################
# Project Targets
###########################################

# Generate Makefiles for all registered projects
generate-makefiles:
	@echo "Generating Makefiles for registered projects..."
	@for proj in $(ALL_PROJECTS); do \
		if [ -d "_projects/$$proj" ]; then \
			if [ ! -f "_projects/$$proj/Makefile" ] || \
				{ ! git ls-files --error-unmatch "_projects/$$proj/Makefile" >/dev/null 2>&1 && \
				  ! cmp -s _projects/_template/Makefile "_projects/$$proj/Makefile"; }; then \
				echo "📋 Generating Makefile for $$proj"; \
				cp "_projects/_template/Makefile" "_projects/$$proj/Makefile"; \
			else \
				echo "✓ Makefile exists for $$proj"; \
			fi; \
		else \
			echo "⚠️  Project directory not found: $$proj"; \
		fi; \
	done

# Build all registered projects (game assets, not docs)
build-registered-projects: clean-removed-projects build-project-includes
	@$(MAKE) import-repo-docs IMPORT_PROJECTS="$(ALL_PROJECTS)"
	$(call run_projects,$(ALL_PROJECTS),Building,build)
	@echo "Generating dynamic SASS imports..."
	@$(PYTHON) scripts/generate_sass_imports.py

# Stage documentation that lives in other repositories (doc_imports in _config.yml) in the
# projects that publish it. The project builds run this first; run it by hand to refresh the
# documents while a watcher is running. IMPORT_PROJECTS limits it to those projects.
IMPORT_PROJECTS ?= $(ALL_PROJECTS)
import-repo-docs:
	@ruby scripts/import_repo_docs.rb --projects "$(IMPORT_PROJECTS)"

# Publish includes shared by every project in a category.
build-project-includes:
	@for source_dir in _projects/*/_includes; do \
		[ -d "$$source_dir" ] || continue; \
		category=$$(basename "$$(dirname "$$source_dir")"); \
		mkdir -p "_includes/projects/$$category"; \
		cp -R "$$source_dir"/. "_includes/projects/$$category/"; \
	done

build-dev-projects: clean-removed-projects build-project-includes
	@echo "Active DEV Projects: $(ACTIVE_DEV_PROJECTS)"
	@$(MAKE) import-repo-docs IMPORT_PROJECTS="$(ACTIVE_DEV_PROJECTS)"
	$(call run_projects,$(ACTIVE_DEV_PROJECTS),Building,build)
	@$(MAKE) build-system-docs
	@echo "Generating dynamic SASS imports..."
	@$(PYTHON) scripts/generate_sass_imports.py

# Compatibility target for explicitly converting active projects (build already does this).
convert-registered-notebooks:
	$(call run_projects,$(ACTIVE_DEV_PROJECTS),Converting,convert)

# Build documentation for all registered projects (serve mode only)
build-registered-docs:
	$(call run_projects,$(ALL_PROJECTS),Docs,docs)

# Publish registered system architecture documents even when their projects are not built in dev.
build-system-docs:
	$(call run_projects,$(SYSTEM_DOC_PROJECTS),System docs,docs)

# Watch all registered projects for changes (dev mode)
watch-registered-projects:
	$(call run_projects,$(ALL_PROJECTS),Watching,watch)

watch-dev-projects:
	$(call run_projects,$(ACTIVE_DEV_PROJECTS),Watching,watch)

# Clean all registered project distributions
clean-registered-projects:
	$(call run_projects,$(ALL_PROJECTS),Cleaning,clean)
	$(call run_projects,$(ALL_PROJECTS),Cleaning docs,docs-clean)

# Remove what deleted projects built: clean-registered-projects only reaches projects still in .makeprojects
clean-removed-projects:
	@ruby scripts/clean_removed_projects.rb "$(CURDIR)"

# General serve target (uses whatever is in _config.yml/Gemfile)
serve-current: stop build-registered-projects convert split-courses build-registered-docs jekyll-serve

# Build with selected theme
build-minima: use-minima build-current
build-text: use-text build-current
build-cayman: use-cayman build-current
build-so-simple: use-so-simple build-current
build-yat: use-yat build-current

build-current: clean build-registered-projects convert split-courses build-registered-docs
	@bundle install
	@echo "Generating dynamic SASS imports..."
	@$(PYTHON) scripts/generate_sass_imports.py 2>&1 || echo "⚠️  SASS import generation failed"
	@bundle exec jekyll clean
	@bundle exec jekyll build

# General serve/build for whatever is current
serve: serve-current
build: build-current

# Multi-course file splitting
split-courses:
	@echo " ------ Splitting multi-course files... -------"
	@$(PYTHON) scripts/split_multi_course_files.py

clean-courses:
	@echo "🧹Cleaning course-specific files..."
	@$(PYTHON) scripts/split_multi_course_files.py clean

# Notebook and DOCX conversion
convert: convert-docx
	@$(PYTHON) scripts/convert_notebooks.py --jobs "$(CONVERT_JOBS)" $(CONVERT_FLAGS)

$(DESTINATION_DIRECTORY)/%_IPYNB_2_.md: _notebooks/%.ipynb scripts/convert_notebooks.py
	@mkdir -p $(@D)
	@$(PYTHON) scripts/convert_notebooks.py "$<" --jobs 1 $(CONVERT_FLAGS)

# Single notebook conversion (faster for development)
convert-single:
	@if [ -z "$(NOTEBOOK_FILE)" ]; then \
		echo "Error: NOTEBOOK_FILE variable not set"; \
		exit 1; \
	fi
	@echo "Converting: $(NOTEBOOK_FILE)"
	@$(PYTHON) scripts/convert_notebooks.py "$(NOTEBOOK_FILE)" --jobs 1 $(CONVERT_FLAGS)

# DOCX conversion
convert-docx:
	@if [ -d "_docx" ] && [ "$(shell ls -A _docx 2>/dev/null)" ]; then \
		$(PYTHON) scripts/convert_docx.py $(DOCX_VERBOSE) $(DOCX_FLAGS); \
	else \
		echo "No DOCX files found in _docx directory"; \
	fi

# DOCX conversion for specific config change
convert-docx-config:
	@if [ -d "_docx" ] && [ "$(shell ls -A _docx 2>/dev/null)" ]; then \
		if [ -n "$(CONFIG_FILE)" ]; then \
			echo "🔧 Config file changed: $(CONFIG_FILE)"; \
			$(PYTHON) scripts/convert_docx.py $(DOCX_VERBOSE) $(DOCX_FLAGS) --config-changed "$(CONFIG_FILE)"; \
		else \
			$(PYTHON) scripts/convert_docx.py $(DOCX_VERBOSE) $(DOCX_FLAGS); \
		fi; \
	else \
		echo "No DOCX files found in _docx directory"; \
	fi

# Clean only DOCX-converted files (safe)
clean-docx:
	@echo "Cleaning DOCX-converted files..."
	@find _posts -type f -name '*_DOCX_.md' -exec rm {} + 2>/dev/null || true
	@echo "Cleaning extracted DOCX images..."
	@rm -rf images/docx/*.png images/docx/*.jpg images/docx/*.jpeg images/docx/*.gif 2>/dev/null || true
	@echo "Cleaning DOCX index page..."
	@rm -f docx-index.md 2>/dev/null || true
	@echo "DOCX cleanup complete"

clean: stop
	@echo "Cleaning converted IPYNB files..."
	@find _posts -type f -name '*_IPYNB_2_.md' -exec rm {} +
	@echo "Cleaning Github Issue files..."
	@find _posts -type f -name '*_GithubIssue_.md' -exec rm {} +
	@echo "Cleaning converted DOCX files..."
	@find _posts -type f -name '*_DOCX_.md' -exec rm {} + 2>/dev/null || true
	@echo "Cleaning course-specific files..."
	@make clean-courses || true
	@echo "Cleaning project distributions..."
	@make clean-registered-projects
	@make clean-removed-projects
	@rm -rf _includes/projects
	@echo "Cleaning extracted DOCX images..."
	@rm -rf images/docx/*.png images/docx/*.jpg images/docx/*.jpeg images/docx/*.gif 2>/dev/null || true
	@echo "Cleaning DOCX index page..."
	@rm -f docx-index.md 2>/dev/null || true
	@echo "Removing empty directories in _posts..."
	@while [ $$(find _posts -type d -empty | wc -l) -gt 0 ]; do \
		find _posts -type d -empty -exec rmdir {} +; \
	done
	@echo "Removing _site directory..."
	@rm -rf _site
	@$(MAKE) clean-generated-makefiles

# Remove generated project Makefiles while preserving any versioned overrides.
clean-generated-makefiles:
	@echo "Cleaning auto-generated Makefiles..."
	@find _projects -name "Makefile" ! -path "*/_template/*" -type f -print0 | \
		while IFS= read -r -d '' makefile; do \
			if ! git ls-files --error-unmatch "$$makefile" >/dev/null 2>&1; then \
				rm -f "$$makefile"; \
			fi; \
		done

stop:
	@echo "Stopping server..."
	@@lsof -ti :$(PORT) | xargs kill >/dev/null 2>&1 || true
	@echo "Stopping logging process..."
	@@ps aux | awk -v log_file=$(LOG_FILE) '$$0 ~ "tail -f " log_file { print $$2 }' | xargs kill >/dev/null 2>&1 || true
	@echo "Stopping notebook watcher..."
	@@ps aux | grep "watch-rebuild" | grep -v grep | awk '{print $$2}' | xargs kill >/dev/null 2>&1 || true
	@@ps aux | grep "watch-notebooks" | grep -v grep | awk '{print $$2}' | xargs kill >/dev/null 2>&1 || true
	@@ps aux | grep "watch-projects" | grep -v grep | awk '{print $$2}' | xargs kill >/dev/null 2>&1 || true
	@@ps aux | grep "find _notebooks" | grep -v grep | awk '{print $$2}' | xargs kill >/dev/null 2>&1 || true
	@echo "Stopping project watchers..."
	@@ps aux | grep "make -C _projects" | grep -v grep | awk '{print $$2}' | xargs kill >/dev/null 2>&1 || true
	@rm -f $(LOG_FILE) /tmp/.notebook_watch_marker /tmp/.project_watch_marker /tmp/.jekyll_regenerating /tmp/.jekyll_rebuild_trigger /tmp/.jekyll_rebuild_done /tmp/.jekyll_rebuild_log
	@rm -f /tmp/.project_*_marker 2>/dev/null || true

reload:
	@make stop
	@make

refresh:
	@make stop
	@make clean
	@make

# Debounced Jekyll rebuild - waits for changes to settle, then rebuilds once
watch-rebuild:
	@echo "Watching for rebuild triggers (debounced)..."
	@LAST_TRIGGER=0; \
	while true; do \
		if [ -f /tmp/.jekyll_rebuild_trigger ]; then \
			TRIGGER_TIME=$$(stat -f %m /tmp/.jekyll_rebuild_trigger 2>/dev/null || stat -c %Y /tmp/.jekyll_rebuild_trigger); \
			if [ $$TRIGGER_TIME -gt $$LAST_TRIGGER ]; then \
				echo "Changes detected, waiting for more changes to settle..."; \
				sleep 3; \
				NEW_TRIGGER=$$(stat -f %m /tmp/.jekyll_rebuild_trigger 2>/dev/null || stat -c %Y /tmp/.jekyll_rebuild_trigger); \
				if [ $$NEW_TRIGGER -eq $$TRIGGER_TIME ]; then \
					echo "🔨Rebuilding Jekyll site..."; \
					START=$$(date +%s); \
					rm -f /tmp/.jekyll_rebuild_done; \
					(bundle exec jekyll build --incremental $(if $(JEKYLL_CONFIG),--config "$(JEKYLL_CONFIG)") > /tmp/.jekyll_rebuild_log 2>&1; touch /tmp/.jekyll_rebuild_done) & \
					REBUILD_PID=$$!; \
					COUNTER=0; \
					while [ ! -f /tmp/.jekyll_rebuild_done ]; do \
						sleep 1; \
						COUNTER=$$((COUNTER + 1)); \
						if [ $$((COUNTER % 10)) -eq 0 ] && [ $$COUNTER -gt 0 ]; then \
							echo "  Still rebuilding... ($$COUNTER seconds elapsed)"; \
						fi; \
					done; \
					END=$$(date +%s); \
					DURATION=$$((END - START)); \
					tail -1 /tmp/.jekyll_rebuild_log; \
					echo "✓ Rebuild complete in $${DURATION}s"; \
					LAST_TRIGGER=$$NEW_TRIGGER; \
				fi; \
			fi; \
		fi; \
		sleep 1; \
	done

# Development mode: incremental project build, then converts files on save.
# Runs in background - use 'make stop' to stop, 'tail -f /tmp/jekyll4500.log' to view logs
WEBSITE_PREVIEW_HELPER := $(filter systems/ocs-in-a-kit,$(ALL_PROJECTS))
WEBSITE_PREVIEW_PROJECTS := $(sort $(WEBSITE_PROJECTS) $(WEBSITE_PREVIEW_HELPER))
ifneq ($(WEBSITE_PREVIEW_HELPER),)
WEBSITE_CONFIG := _config.yml,_projects/systems/ocs-in-a-kit/website/_config.preview.yml
else
WEBSITE_CONFIG := _config.yml
endif

website:
	@$(MAKE) dev $(WEBSITE_PREVIEW_PROJECTS) ORIGINAL_GOALS="dev $(WEBSITE_PREVIEW_PROJECTS)" JEKYLL_CONFIG="$(WEBSITE_CONFIG)"

BUSINESS_PREVIEW_PROJECTS := $(sort $(BUSINESS_PROJECTS) $(WEBSITE_PREVIEW_HELPER))
ifneq ($(WEBSITE_PREVIEW_HELPER),)
BUSINESS_CONFIG := _config.yml,_projects/systems/ocs-in-a-kit/business/_config.preview.yml
else
BUSINESS_CONFIG := _config.yml
endif

business:
	@$(MAKE) dev $(BUSINESS_PREVIEW_PROJECTS) ORIGINAL_GOALS="dev $(BUSINESS_PREVIEW_PROJECTS)" JEKYLL_CONFIG="$(BUSINESS_CONFIG)"

EDUCATION_PREVIEW_PROJECTS := $(sort $(EDUCATION_PROJECTS) $(WEBSITE_PREVIEW_HELPER))
ifneq ($(WEBSITE_PREVIEW_HELPER),)
EDUCATION_CONFIG := _config.yml,_projects/systems/ocs-in-a-kit/education/_config.preview.yml
else
EDUCATION_CONFIG := _config.yml
endif

education:
	@$(MAKE) dev $(EDUCATION_PREVIEW_PROJECTS) ORIGINAL_GOALS="dev $(EDUCATION_PREVIEW_PROJECTS)" JEKYLL_CONFIG="$(EDUCATION_CONFIG)"

VR_PREVIEW_PROJECTS := $(sort $(VR_PROJECTS) $(WEBSITE_PREVIEW_HELPER))
ifneq ($(WEBSITE_PREVIEW_HELPER),)
VR_CONFIG := _config.yml,_projects/systems/ocs-in-a-kit/vr/_config.preview.yml
else
VR_CONFIG := _config.yml
endif

vr:
	@$(MAKE) dev $(VR_PREVIEW_PROJECTS) ORIGINAL_GOALS="dev $(VR_PREVIEW_PROJECTS)" JEKYLL_CONFIG="$(VR_CONFIG)"

dev: stop
	@echo "DEV Projects: $(ACTIVE_DEV_PROJECTS)"
	@$(MAKE) generate-makefiles
	@$(MAKE) build-dev-projects ORIGINAL_GOALS="$(ORIGINAL_GOALS)"
	@$(MAKE) jekyll-serve ORIGINAL_GOALS="$(ORIGINAL_GOALS)"
	@echo "Initializing watch markers..."
	@touch /tmp/.notebook_watch_marker /tmp/.project_watch_marker
	@sleep 1
	@$(MAKE) watch-rebuild ORIGINAL_GOALS="$(ORIGINAL_GOALS)" &
	@$(MAKE) watch-notebooks ORIGINAL_GOALS="$(ORIGINAL_GOALS)" &
	@$(MAKE) watch-projects ORIGINAL_GOALS="$(ORIGINAL_GOALS)" &
	@$(MAKE) watch-files ORIGINAL_GOALS="$(ORIGINAL_GOALS)" &
	@echo "Dev server running in background on http://localhost:$(PORT)"
	@echo "  View logs: tail -f $(LOG_FILE)"
	@echo "  Stop: make stop"

# Watch notebooks directory for changes (since Jekyll excludes _notebooks)
# Converts immediately (async), Jekyll serve handles regeneration batching
# Excludes _notebooks/projects/* (handled by project-specific watchers)
watch-notebooks:
	@echo "Watching _notebooks for changes..."
	@SCAN_MARKER=$$(mktemp); trap 'rm -f "$$SCAN_MARKER"' EXIT; \
	while true; do \
		touch "$$SCAN_MARKER"; \
		find _notebooks -name '*.ipynb' -newer /tmp/.notebook_watch_marker -print 2>/dev/null | \
			grep -v "_notebooks/projects/" | while read notebook; do \
			echo "Notebook changed: $$notebook"; \
			$(MAKE) convert-single NOTEBOOK_FILE="$$notebook" || exit 1; \
			touch /tmp/.jekyll_rebuild_trigger; \
		done; \
		touch -r "$$SCAN_MARKER" /tmp/.notebook_watch_marker; \
		sleep 2; \
	done

watch-projects:
	@echo "Watching _projects for changes..."
	@SCAN_MARKER=$$(mktemp); trap 'rm -f "$$SCAN_MARKER"' EXIT; \
	while true; do \
		touch "$$SCAN_MARKER"; \
		find _projects -type f -newer /tmp/.project_watch_marker 2>/dev/null | \
			grep -v "/Makefile$$" | while read file; do \
			case "$$file" in */.ipynb_checkpoints/*) continue ;; esac; \
			echo "Project file changed: $$file"; \
			if [[ "$$file" == _projects/*/_includes/* ]]; then \
				$(MAKE) build-project-includes; \
				touch /tmp/.jekyll_rebuild_trigger; \
				continue; \
			fi; \
			proj=$$(echo "$$file" | cut -d/ -f2,3); \
			if ! grep -v '^\#' $(PROJECT_FILE) | cut -d: -f1 | grep -Fxq "$$proj"; then \
				proj=$$(echo "$$file" | cut -d/ -f2); \
			fi; \
			if grep -v '^\#' $(PROJECT_FILE) | cut -d: -f1 | grep -Fxq "$$proj"; then \
				if [ ! -f "_projects/$$proj/Makefile" ] || \
					{ ! git ls-files --error-unmatch "_projects/$$proj/Makefile" >/dev/null 2>&1 && \
					  ! cmp -s _projects/_template/Makefile "_projects/$$proj/Makefile"; }; then \
					cp "_projects/_template/Makefile" "_projects/$$proj/Makefile"; \
				fi; \
				case "$$file" in \
					*.ipynb) \
						case "$$(dirname "$$file")" in \
							"_projects/$$proj"|"_projects/$$proj/notebooks"|"_projects/$$proj/navigation") \
								$(MAKE) -C "_projects/$$proj" convert-single NOTEBOOK_FILE="$(CURDIR)/$$file" || exit 1 ;; \
							*) continue ;; \
						esac ;; \
					*/docs/*) $(MAKE) -C "_projects/$$proj" docs || exit 1 ;; \
					*) $(MAKE) -C "_projects/$$proj" build || exit 1 ;; \
				esac; \
				touch /tmp/.jekyll_rebuild_trigger; \
			fi; \
		done; \
		touch -r "$$SCAN_MARKER" /tmp/.project_watch_marker; \
		sleep 2; \
	done

# Bundle install (dependency for jekyll-serve)
bundle-install:
	@if [ ! -f .bundle/install_marker ] || [ Gemfile -nt .bundle/install_marker ] || [ Gemfile.lock -nt .bundle/install_marker ]; then \
		bundle install || exit $$?; \
		mkdir -p .bundle && touch .bundle/install_marker; \
	fi

# Start Jekyll server (no auto-watch, we control rebuilds manually)
# Supports optional _config.local.yml override for local settings (e.g. baseurl)
jekyll-serve: bundle-install
	@touch /tmp/.notebook_watch_marker
	@rm -f /tmp/.jekyll_rebuild_trigger
	bundle exec jekyll serve -H $(HOST) -P $(PORT) --no-watch $(if $(JEKYLL_CONFIG),--config "$(JEKYLL_CONFIG)") > $(LOG_FILE) 2>&1 &
	@make wait-for-server

# Common server wait logic
wait-for-server:
	@until [ -f $(LOG_FILE) ]; do sleep 1; done
	@for ((COUNTER = 0; ; COUNTER++)); do \
		if grep -q "Server address:" $(LOG_FILE); then \
			echo "Server started in $$COUNTER seconds"; \
			grep "Server address:" $(LOG_FILE); \
			break; \
		fi; \
		if [ $$COUNTER -eq 300 ]; then \
			echo "Server timed out after $$COUNTER seconds."; \
			echo "Review errors from $(LOG_FILE)."; \
			cat $(LOG_FILE); \
			exit 1; \
		fi; \
		if [ $$COUNTER -gt 5 ] && grep -E -qi "\bfatal\b|\bexception\b" $(LOG_FILE); then \
			echo "Fatal error detected during startup!"; \
			cat $(LOG_FILE); \
			exit 1; \
		fi; \
		if [ $$((COUNTER % 10)) -eq 0 ] && [ $$COUNTER -gt 0 ]; then \
			echo "Still starting... ($$COUNTER seconds elapsed)"; \
		fi; \
		sleep 1; \
	done

# Single DOCX file conversion (for dev mode)
convert-docx-single:
	@if [ -z "$(DOCX_FILE)" ]; then \
		echo "Error: DOCX_FILE variable not set"; \
		exit 1; \
	fi
	@echo "Converting: $(DOCX_FILE)"
	@$(PYTHON) scripts/convert_docx.py --single "$(DOCX_FILE)" 2>/dev/null || $(PYTHON) scripts/convert_docx.py

docx-only: convert-docx
	@echo "DOCX conversion complete - ready for preview"

preview-docx: clean-docx convert-docx
	@echo "Converting DOCX and starting preview server..."
	@make serve-current

help:
	@echo "Available Makefile commands:"
	@echo ""
	@echo "Theme Serve Commands:"
	@echo "  make serve-minima   - Switch to Minima and serve"
	@echo "  make serve-text     - Switch to TeXt and serve"
	@echo "  make serve-cayman   - Switch to Cayman and serve"
	@echo "  make serve-so-simple   - Switch to So Simple and serve"
	@echo "  make serve-yat      - Switch to Yat and serve"
	@echo "  make serve-hydejack - Switch to HydeJack and serve"
	@echo ""
	@echo "Theme Build Commands:"
	@echo "  make build-minima   - Switch to Minima and build"
	@echo "  make build-text     - Switch to TeXt and build"
	@echo "  make build-cayman   - Switch to Cayman and build"
	@echo "  make build-so-simple   - Switch to So Simple and build"
	@echo "  make build-yat      - Switch to Yat and build"
	@echo ""
	@echo ""
	@echo "Core Commands:"
	@echo "  make              - Full conversion, serve, and watch for file changes (auto-convert on save)"
	@echo "  make dev          - Fast dev mode (auto-detect :dev projects)"
	@echo "  make website      - Dev preview with Website home, About, Gamify and builders"
	@echo "  make business     - Dev preview with the Business hub and selected systems"
	@echo "  make education    - Dev preview with the Education hub and classroom systems"
	@echo "  make vr           - Dev preview with the draft VR classroom home"
	@echo "  make dev <proj>   - Dev mode + include additional project(s), replace <proj> with project: make dev gamify"
	@echo "  make dev p1 p2    - Include multiple projects"
	@echo "  make serve        - Convert and serve (no auto-convert watching)"
	@echo "  make build        - Convert and build _site/ for deployment (no server)"
	@echo "  make stop         - Stop server and logging"
	@echo "  make reload       - Stop and restart server"
	@echo "  make refresh      - Stop, clean, and restart server"
	@echo ""
	@echo "Conversion Commands:"
	@echo "  make import-repo-docs - Stage documentation imported from other repositories (doc_imports in _config.yml)"
	@echo "  make convert        - Convert notebooks and DOCX files"
	@echo "  make convert-docx   - Convert DOCX files only"
	@echo "  make split-courses  - Split multi-course files automatically"
	@echo "  make docx-only      - Convert DOCX and prepare for preview"
	@echo "  make preview-docx   - Clean, convert DOCX, and serve"
	@echo ""
	@echo "Cleanup Commands:"
	@echo "  make clean          - Remove all generated files"
	@echo "  make clean-docx     - Remove DOCX-generated files only"
	@echo "  make clean-courses  - Remove course-specific split files only"
	@echo ""
	@echo "Diagnostic Commands:"
	@echo "  make convert-check  - Check notebooks for conversion warnings"
	@echo "  make convert-fix    - Fix identified notebook conversion issues"

# Notebook diagnostic and fix targets
convert-check:
	@echo "Running conversion diagnostics..."
	@echo "Checking for notebook conversion warnings or errors..."
	@$(PYTHON) scripts/check_conversion_warnings.py

convert-fix:
	@echo "Running conversion fixes..."
	@echo "️Fixing notebooks with known warnings or errors..."
	@$(PYTHON) scripts/check_conversion_warnings.py --fix

###########################################
# Project Auto-Registration
###########################################

# Projects are registered in _projects/.makeprojects (one per line)
# Each project must have: _projects/<name>/Makefile with generic targets: build, clean, docs, watch
# Main Makefile calls projects via: make -C _projects/<name> <target>

# List all registered projects
list-projects:
	@echo "Registered Projects:"
	@if [ -f _projects/.makeprojects ]; then \
		printf '%s\n' $(ALL_PROJECTS) | while read proj; do \
			if [ -f "_projects/$$proj/Makefile" ]; then \
				echo "  ✅ $$proj (active)"; \
			else \
				echo "  ⚠️  $$proj (missing Makefile)"; \
			fi; \
		done; \
	else \
		echo "  No _projects/.makeprojects file found"; \
	fi
	@echo ""
	@echo "Available projects (in _projects/ directory):"
	@ls -d _projects/*/ 2>/dev/null | sed 's|_projects/||' | sed 's|/||' | while read proj; do \
		if printf '%s\n' $(ALL_PROJECTS) | grep -Fxq "$$proj"; then \
			echo "  • $$proj (registered)"; \
		else \
			echo "  • $$proj (not registered)"; \
		fi; \
	done || echo "  None found"

.PHONY: website business education vr generate-makefiles build-project-includes list-projects build-registered-projects import-repo-docs convert-registered-notebooks build-registered-docs build-system-docs watch-registered-projects clean-registered-projects clean-removed-projects clean-generated-makefiles

###########################################
# Allow unknown targets (project selectors)
###########################################

%:
	@: