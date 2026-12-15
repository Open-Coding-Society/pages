# Open Coding Society Landing and Pathway Games

## Landing page

The site homepage introduces Open Coding Society, followed by a hub of links to
the site's main destinations and a playable course syllabus explorer. The root
`index.md` is a thin entry point for `navigation/ocs-home.html` in this project.
Edit `landing.cards` in the root `_config.yml` for the hub cards, independently
of `minima.nav_pages`. Each card has a `title`, `page`, `icon`, `description`, and
`action`. The `page` is its distributed Jekyll path (not its `_projects` source
or permalink). Only destinations present in `site.pages` or `site.posts`
produce cards; the link uses the destination's URL and respects `baseurl`.
Application cards use their project's published `navigation/projects/` page,
not a dated post.
Kit installations can remove or reorder entries without editing this project,
and undistributed destinations are omitted automatically. The introductory
Onboard link also disappears when its page is absent.
All layout uses the shared OCS Sass grammar, with no landing-page stylesheet.

The explorer uses the shared GameRunner and existing course character sprites.
`js/syllabus-game.js` opens syllabus dialogs through `js/syllabus-dialogs.js`.
Each syllabus reads its mission, learning journey, and sprint roadmap from the
Courses project's course YAML, not a second curriculum copy. Syllabus buttons
also work without starting the game. Syllabuses are kept in inert templates and
shown only in the dialog, not as a second set of expandable sections.
The game starts only when Play is pressed and pauses while its syllabus is open.
Closing the native dialog restores focus and resumes a game it paused.

The existing Onboarding system remains at `/onboarding/`, with its top-menu
entry before Courses. The old `/cs-pathway` notebook now redirects to the
homepage's course explorer, retaining the notebook's output path so existing
checkouts overwrite the old generated page. The shared levels used by
Onboarding remain in this project.

Publish using `make -C _projects/games/cs-pathway build`. The project remains
part of the existing default dev set. Tests:

```sh
bundle exec ruby _projects/games/cs-pathway/tests/test_landing.rb
node --import ./assets/js/GameEnginev1.1/test/register-assets.mjs --test _projects/games/cs-pathway/tests/syllabus*.test.mjs
```

## Overview

The CS Pathway Game is an **immersive educational experience** designed to onboard students into Computer Science through **exploratory gameplay** rather than traditional instruction. Students progress through a gamified journey that introduces core concepts naturally through interaction and discovery.

The separate [Onboarding system](../../../systems/onboarding/README.md) provides
the card-based entry point to the hands-on challenges described below.

## Design Philosophy

### Player Movement and Animation

Every player definition, including the syllabus explorer, Code Hub,
and Empathy Epic, uses `ANIMATION_FPS: 8` with GameEngine v1.1. Sprite timing is
elapsed-time-based and independent of movement and display refresh rate.
Single-frame avatar directions remain single-frame; this setting does not invent
additional walking frames.

Keyboard players inherit equal horizontal and vertical speeds from the shared
`Player`; existing `STEP_FACTOR` values still control movement pace. The compact
preview no longer makes vertical input slower. Toolchain's `CsPathwayPlayer`
retains its input re-evaluation, deceleration, and collision handling. Empathy
Epic retains its equal-axis mouse-following movement. NPC animation rates and
avatar-selection behavior are unchanged.

Movement remains update-count-based; fixed-timestep movement is a separate
engine improvement. Edit project sources, then use
`make -C _projects/games/cs-pathway build`, which also converts its notebooks.
The former course-picker notebook is now a compatibility redirect. Do not
hand-edit distributed JavaScript or generated posts.

### Learn by Playing, Not Reading

Traditional CS education often begins with walls of text, documentation, and abstract concepts. The CS Pathway Game inverts this by:

- **Minimizing instructions**: Students discover features through exploration
- **Interactive tutorials**: Concepts are introduced through game mechanics
- **Immediate feedback**: Actions produce visual and interactive results
- **Progressive disclosure**: Complexity is revealed gradually as students advance

### Project-Based Learning (PBL) Preparation

The game serves as a **bridge to real-world development**:

- Students experience the tools (GitHub, VSCode, Terminal) within a game context first
- Each level models a phase of the Software Development Life Cycle (SDLC)
- Success in the game translates directly to confidence with professional workflows
- The playful environment reduces anxiety around "breaking things"

### Identity-First Approach

Computer Science can feel impersonal and abstract. The CS Pathway Game starts with **identity**:

- Students create their own profile and customize their avatar
- Personal data becomes a teaching tool (PII awareness through your own information)
- Progress is tracked and visualized as a personal journey
- Social connection is built before technical complexity

## Level Progression

### Level 0: Identity Forge

**Theme**: Who am I in this digital world?

**Educational Goals**:

- Understanding Personal Identifiable Information (PII)
- Creating secure accounts and authentication
- Customization and ownership of digital identity
- Introduction to data storage concepts (localStorage vs. backend)

**Game Mechanics**:

- Built-in signup/login flow (no redirect friction)
- Avatar and theme customization
- Profile viewing and editing
- Visual feedback for data persistence

**Real-World Skill**: Account creation, password security, understanding user profiles

---

### Level 1: Wayfinding World

**Theme**: Finding my place in the classroom community

**Educational Goals**:

- Social networking and collaboration fundamentals
- Introduction to blogging and self-expression through code
- Understanding "About Me" pages as a coding foundation
- Self-evaluation and reflection

**Game Mechanics**:

- Classroom registration and connection
- Simple blogging interface
- Profile sharing with peers
- Checkpoint evaluation (passport to next level)

**Real-World Skill**: Creating personal websites, GitHub Pages basics, social coding

---

### Level 2: Mission Tooling

**Theme**: Equipping myself for the developer journey

**Educational Goals**:

- Local development environment setup
- Transition from online-only to local SDLC
- Understanding the developer toolchain
- Git, GitHub, VSCode, Browser, Terminal, Make

**Game Mechanics**:

- Tool installation quests
- Local file system exploration
- Command-line challenges
- Build system introduction (Make)

**Real-World Skill**: Professional development setup, local-first workflow, version control

---

## Pedagogical Principles

### 1. **Scaffolding Through Gamification**

Each level builds on the previous, ensuring students never feel lost or overwhelmed. Game progression gates ensure mastery before advancement.

### 2. **Authentic Assessment**

Students demonstrate learning by **doing**, not by answering multiple-choice questions. The game tracks real actions: profile creation, code commits, tool usage.

### 3. **Low Floor, High Ceiling**

- **Low Floor**: Anyone can start playing without prerequisites
- **High Ceiling**: Advanced students can explore deeper, customize more, experiment freely

### 4. **Immediate Application**

Skills learned in the game are immediately applicable to course projects. There's zero "theory-practice gap"—the game *is* practice.

### 5. **Safe Experimentation**

The game environment encourages risk-taking:

- Mistakes don't have consequences (profiles can be reset)
- Exploration is rewarded, not punished
- Trial-and-error is part of the design

## Integration with Course Curriculum

The CS Pathway Game is not a standalone experience—it's the **entry point** to the entire Computer Science curriculum:

1. **Week 0-1**: Students play through Identity Forge and Wayfinding World
2. **Week 2**: Mission Tooling prepares students for local development
3. **Week 3+**: Students transition to PBL projects using skills from the game

The game serves as:

- **Orientation** for new students
- **Assessment** for instructor dashboards (backend analytics)
- **Reference** as students revisit concepts throughout the course

## Technical Foundation Supports Learning Goals

The architecture itself teaches:

- **MVC Pattern**: Students see separation of concerns in action
- **API Integration**: localStorage + Flask demonstrates frontend/backend split
- **Async Operations**: Non-blocking backend sync models real-world web apps
- **Progressive Enhancement**: Game works offline (localStorage) and syncs when online

## Success Metrics

Students successfully complete the CS Pathway when they can:

1. ✅ Create and manage their digital identity securely
2. ✅ Connect with peers and share work publicly
3. ✅ Set up a complete local development environment
4. ✅ Navigate Git, GitHub, VSCode, Terminal, and Make
5. ✅ Feel **confident and excited** about Computer Science

The final metric—**confidence and excitement**—is the most important. The game succeeds when students *want* to keep coding.

## Future Directions

Potential expansions:

- **Additional Levels**: Data structures, algorithms, web APIs as game worlds
- **Multiplayer Modes**: Collaborative coding challenges
- **Leaderboards**: Friendly competition for engagement
- **Customizable Paths**: Different tracks for web dev, game dev, data science
- **Teacher Dashboard**: Real-time analytics on student progress and engagement

---

The CS Pathway Game represents a fundamental shift: **CS education as exploration, not instruction**. By meeting students where they are—curious, playful, and eager to create—we build a foundation for lifelong learning in Computer Science.
