---
microblog: true
toc: false
layout: post
title: OCS-in-a-Kit Capstone
description: Developing reusable website, business, and education platforms from Open Coding Society's classroom experience.
permalink: /capstone/ocs-in-a-kit/
sticky_rank: 1
year: "2026-2027"
capstone_project:
  course: CSA
  school_year: "2026-2027"
  title: "OCS-in-a-Kit"
  image: "/images/OCS-Kit-Capstone.png"
  description: "OCS-in-a-Kit develops Website and Business derivatives from Pages, with Education planned. Each derivative selects and tests the capabilities and services it needs."
  team: "Shayan, Dhyan, Darshan, Jim"
  product_owner: "Dhyan"
  scrum_master: "Darshan"
  team_group: "OCS-in-a-Kit and Topics"
---

<!-- markdownlint-capture -->
<!-- markdownlint-disable MD033 -->

{% assign data = site.data.projects.capstone.ocs_in_a_kit_infograph %}
{% include projects/capstone/internal-project.html board_url="https://github.com/orgs/CSA-Admin-OCS/projects/17" board_title="OCS in a Kit Kanban Board" %}
<div class="ocs__container ocskit-capstone">

<header class="ocskit-hero" id="top">
<span class="ocskit-badge">Design-Based Research Capstone</span>
<span class="ocskit-label">OCS-in-a-Kit · v0.2.0 · CSA 2026-2027</span>
<h1>{{ data.Title }}</h1>
<p class="ocskit-lede">A shared platform for websites, organizational applications, and instructional tools.</p>
<p class="ocskit-text">Website and Business have manual derivative transfers; Education, organization setup, and SEO work remain planned. Explore the <a href="{{ '/systems/ocs-in-a-kit/architecture/' | relative_url }}">architecture</a>, <a href="{{ '/capstone/ocs-in-a-kit/construction/' | relative_url }}">detailed construction guide</a>, and <a href="https://github.com/Open-Coding-Society/pages/blob/main/_projects/systems/ocs-in-a-kit/README.md">transfer runbook</a>. The application deployment diagram and release history below describe the earlier kit.</p>
<div class="ocskit-stats">
<div class="ocskit-stat"><b>3</b><span>directions: Website, Business, Education</span></div>
<div class="ocskit-stat"><b>16</b><span>features in the existing application-kit catalog</span></div>
<div class="ocskit-stat"><b>4</b><span>existing kit repos: website, Flask, Spring, installer</span></div>
<div class="ocskit-stat"><b>1</b><span>primary Pages development platform</span></div>
</div>
<nav class="ocskit-jump" aria-label="Sections">
<a class="ocs__btn small" href="#stages">Six Stages</a>
<a class="ocs__btn small" href="#problem">The Problem</a>
<a class="ocs__btn small" href="#who">Who It's For</a>
<a class="ocs__btn small" href="#features">What You Get</a>
<a class="ocs__btn small" href="#compare">Compare Kits</a>
<a class="ocs__btn small" href="#walkthrough">Example</a>
<a class="ocs__btn small" href="#future">Future</a>
<a class="ocs__btn small" href="#considerations">Considerations</a>
<a class="ocs__btn small" href="#how-its-built">How It's Built</a>
<a class="ocs__btn small" href="#versioning">Versioning</a>
<a class="ocs__btn small" href="#install">Organization Setup</a>
<a class="ocs__btn small" href="#default-ui">Default UIs</a>
<a class="ocs__btn small" href="#progress">Progress</a>
<a class="ocs__btn small" href="#timeline">Timeline</a>
<a class="ocs__btn small" href="#business-comparison">Business Roadmap</a>
<a class="ocs__btn small" href="#customer-journey">Customer Journey</a>
</nav>
</header>

<div class="ocs__card ocskit-sec--blue" id="stages">
  <div class="ocskit-head"><span class="ocskit-num">01</span><div><span class="ocskit-label">Roadmap</span><h3 class="ocs__section-title">Start With an Idea. Build a Solution. Grow As You Need.</h3></div></div>
  <p class="ocskit-text">Start with a website, then choose applications and services as needed. Education and Business are different directions, not required upgrades.</p>
  <ol class="ocskit-flow">
    <li><em>Publish your first site</em><b>Website</b><span>Brand the Website derivative for a personal portfolio, nonprofit, or organization. GitHub Pages hosts the site; its selected account features use Flask, not Spring.</span><span><b>Next:</b> Review the trial and develop an SEO launch checklist, page titles and descriptions, social images, canonical URLs, sitemap, and an opt-in launch check.</span><span><b>Domain:</b> Start with a GitHub Pages address; optionally purchase a domain and configure DNS, HTTPS, and GitHub's <a href="https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site">custom domain</a> feature. Check GitHub Pages plan eligibility and usage policies.</span><span class="ocskit-pill ocskit-pill--part">Derivative trial</span></li>
    <li><em>Explore and learn</em><b>Prototype</b><span>GitHub Pages and Jekyll, OCS GameEngine, Flask for data, grammar-based UI, login and signup, profiles and roles, AI services</span><span><b>Next:</b> Events (in progress), scheduled before and after posts, doc converter, topics and tags for posts</span><span class="ocskit-pill ocskit-pill--done">Mostly built</span></li>
    <li><em>Go live with confidence</em><b>Production</b><span>AWS RDS and S3, backup and recovery, email (SES), Spring Boot services</span><span><b>Next:</b> Spring and Docker hosting exist; RDS, S3, backups, restore and SES email are next</span><span class="ocskit-pill ocskit-pill--part">Partly built</span></li>
    <li><em>Add what you need</em><b>Extended Services</b><span>Posts, messaging, calendar, and email</span><span><b>Next:</b> Verify service dependencies; current Messages and Calendar use Spring, and OCS Email is planned</span><span class="ocskit-pill ocskit-pill--part">In progress</span></li>
    <li><em>Teach and inspire</em><b>Education</b><span>Student and teacher tools, coursework and grading, learning analytics</span><span><b>Next:</b> A default UI for the Education kit, for the customer waiting on it</span><span class="ocskit-pill ocskit-pill--need">Needs UI</span></li>
    <li><em>Go further together</em><b>Business</b><span>Custom features, business workflows, niche integrations</span><span><b>Next:</b> Review the Business home, selected services, and organization-specific needs.</span><span class="ocskit-pill ocskit-pill--part">Derivative trial</span></li>
  </ol>
  <h4 class="ocskit-sub">A Win-Win Partnership</h4>
  <p class="ocskit-text">OCS-in-a-Kit connects student learning with the real technology needs of organizations in our community.</p>
  <div class="ocskit-grid ocskit-grid--2">
    <div class="ocskit-card ocskit-card--accent"><b class="ocskit-h">Students gain</b><p>Authentic development experience, real-world challenges, skills for the future.</p></div>
    <div class="ocskit-card ocskit-card--accent"><b class="ocskit-h">Organizations gain</b><p>Access to emerging technology, fresh perspectives, development capacity.</p></div>
  </div>
</div>


<div class="ocs__card ocskit-sec--rose" id="problem">
  <div class="ocskit-head"><span class="ocskit-num">02</span><div><span class="ocskit-label">Why it exists</span><h3 class="ocs__section-title">The Problem</h3></div></div>
  <p class="ocskit-text">Open Coding Society built a full classroom platform: lessons, a code runner, grading, chat, hall passes. It's wired to one school, with names, logins, and settings hard-coded in. Other schools had no easy way to use it.</p>
  <div class="ocskit-compare">
    <div class="ocskit-option">
      <header><span class="ocskit-label">Before</span><b class="ocskit-h">One school's platform</b></header>
      <div class="ocskit-stack">
        <div class="ocskit-rule ocskit-rule--no"><div>Names, logins, and settings are hard-coded in.</div></div>
        <div class="ocskit-rule ocskit-rule--no"><div>The code holds school data, student information and API keys, so another school can't safely copy it.</div></div>
        <div class="ocskit-rule ocskit-rule--no"><div>Other schools had no easy way to use it.</div></div>
      </div>
    </div>
    <div class="ocskit-option ocskit-option--chosen">
      <header><span class="ocskit-label">After</span><b class="ocskit-h">OCS-in-a-Kit</b></header>
      <p><strong>OCS-in-a-Kit</strong> turns that work into reusable products. The earlier installer addresses application setup; separate Website and Business construction selects source from Pages.</p>
      <div class="ocskit-stack">
        <div class="ocskit-rule"><div>Projects are selected by derivative; shared content still needs review for school-specific material.</div></div>
        <div class="ocskit-rule"><div>Website uses Flask without Spring; Business uses both. Education remains to be designed.</div></div>
        <div class="ocskit-rule"><div>Application feature switches and source-level derivative selection solve different problems and must be reconciled.</div></div>
      </div>
    </div>
  </div>
</div>

<div class="ocs__card ocskit-sec--violet" id="who">
  <div class="ocskit-head"><span class="ocskit-num">03</span><div><span class="ocskit-label">Three products, shared development</span><h3 class="ocs__section-title">Who It's For</h3></div></div>
  <div class="ocskit-grid ocskit-grid--3">
    <div class="ocskit-kit ocskit-kit--vanilla">
      <span class="ocskit-label">Website platform</span><b class="ocskit-h">Website</b>
      <p>A customizable GitHub Pages site for a person, nonprofit, or organization, with OCS styling, browser games, and local builders. Brand it for a portfolio or organization. Selected account features use Flask; Spring is disabled.</p>
    </div>
    <div class="ocskit-kit ocskit-kit--education">
      <span class="ocskit-label">Instructional platform</span><b class="ocskit-h">Education</b>
      <p>A teacher or school running a CS classroom: lessons, code runner, assignments, grading, AI tutor, hall pass.</p>
      <div class="ocskit-roles"><span>Admin</span><span>Teacher</span><span>Student</span></div>
    </div>
    <div class="ocskit-kit ocskit-kit--business">
      <span class="ocskit-label">Organizational application platform</span><b class="ocskit-h">Business</b>
      <p>An organization adds accounts and services to a website. Business uses Flask and Spring, including Spring for Messages and Calendar.</p>
      <div class="ocskit-roles"><span>Admin</span><span>Manager</span><span>Member</span></div>
    </div>
  </div>
  <p class="ocskit-note">Pages remains the shared development platform. Website and Business have separate manual transfers and need continued testing; Education is deferred.</p>
</div>

<div class="ocs__card ocskit-sec--cyan" id="features">
  <div class="ocskit-head"><span class="ocskit-num">04</span><div><span class="ocskit-label">Features</span><h3 class="ocs__section-title">What You Get</h3></div></div>
  <p class="ocskit-text">The products share a website foundation. Website and Business select different services; Education is intended to add instructional tools.</p>
  <div class="ocskit-grid ocskit-grid--3">
    <div class="ocskit-card"><span class="ocskit-ico">&lt;/&gt;</span><b class="ocskit-h">Lessons &amp; code runner</b><p>Students run Python/JS/Java in the browser.</p></div>
    <div class="ocskit-card"><span class="ocskit-ico">A+</span><b class="ocskit-h">Assignments &amp; grading</b><p>Submissions, grades, quizzes, AI feedback.</p></div>
    <div class="ocskit-card"><span class="ocskit-ico">AI</span><b class="ocskit-h">AI chatbot &amp; tutor</b><p>Keys stay on the server.</p></div>
    <div class="ocskit-card"><span class="ocskit-ico">&#9654;</span><b class="ocskit-h">Games</b><p>A built-in game engine, leaderboards, multiplayer.</p></div>
    <div class="ocskit-card"><span class="ocskit-ico">#</span><b class="ocskit-h">Chat, calendar, hall pass</b><p>The day-to-day classroom tools.</p></div>
    <div class="ocskit-card"><span class="ocskit-ico">+</span><b class="ocskit-h">Extras</b><p>Finance simulation, resumes, face login, more.</p></div>
  </div>

  <h4 class="ocskit-sub">Existing application-kit feature switches</h4>
  <p class="ocskit-text">The application kit's <code>kits/catalog.json</code> and Admin dashboard describe runtime feature switches for backend-backed installations. The diagram below documents that earlier design, not the current Website derivative. Selecting files at construction time is separate from changing features at runtime. Hiding links is not authorization.</p>
  <figure class="ocskit-diagram"><div class="ocskit-canvas"><svg viewBox="0 0 1000 340" role="img" aria-label="catalog.json defines features and kit presets. Each backend starts from the kit an Admin stored in the database, or otherwise from KIT and FEATURES in its .env file, then applies the Admin's per-feature overrides. The result decides which routes answer 404, and the website reads it from /api/kit on both backends to hide links.">
<defs>
<marker id="a3" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="tip" d="M0 0 L10 5 L0 10 z"/></marker>
<marker id="a3a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="tip-a" d="M0 0 L10 5 L0 10 z"/></marker>
</defs>
<rect class="c-vi" x="20" y="160" width="170" height="90" rx="6"/>
<text class="m vi-t" x="36" y="186">kits/catalog.json</text>
<text class="s" x="36" y="208">16 features</text>
<text class="s" x="36" y="226">3 presets, role names</text>
<line class="ln" x1="190" y1="185" x2="248" y2="140" marker-end="url(#a3)"/>
<line class="ln" x1="190" y1="225" x2="248" y2="270" marker-end="url(#a3)"/>
<text class="lbl" x="200" y="210">preset</text>
<rect class="box" x="250" y="90" width="210" height="80" rx="6"/>
<text class="t" x="266" y="114">Server .env</text>
<text class="m" x="266" y="136">KIT=education</text>
<text class="m" x="266" y="156">FEATURES=+finance-sim</text>
<rect class="box" x="250" y="240" width="210" height="80" rx="6"/>
<text class="t" x="266" y="264">Kit picked by Admin</text>
<text class="s" x="266" y="284">stored in backend DB</text>
<text class="s" x="266" y="302">.env ignored while set</text>
<line class="ln" x1="460" y1="140" x2="528" y2="190" marker-end="url(#a3)"/>
<text class="lbl" x="478" y="148">otherwise</text>
<line class="ln-a" x1="460" y1="270" x2="528" y2="220" marker-end="url(#a3a)"/>
<text class="lbl" x="482" y="272">if set</text>
<rect class="key" x="530" y="160" width="190" height="90" rx="6"/>
<text class="t key-t" x="546" y="186">Admin overrides</text>
<text class="s" x="546" y="208">per feature, on or off</text>
<text class="s" x="546" y="226">no restart needed</text>
<line class="ln-a" x1="720" y1="205" x2="788" y2="205" marker-end="url(#a3a)"/>
<rect class="c-gr" x="790" y="160" width="190" height="90" rx="6"/>
<text class="t gr-t" x="806" y="186">Effective features</text>
<text class="s" x="806" y="208">one set per backend</text>
<text class="s" x="806" y="226">off feature: routes 404</text>
<line class="ln" x1="885" y1="160" x2="885" y2="102" marker-end="url(#a3)"/>
<text class="lbl" x="893" y="136">GET /api/kit</text>
<rect class="c-cy" x="790" y="20" width="190" height="80" rx="6"/>
<text class="t cy-t" x="806" y="44">Website</text>
<text class="s" x="806" y="64">asks both backends</text>
<text class="s" x="806" y="82">on only if both say on</text>
<rect class="box" x="530" y="20" width="190" height="80" rx="6"/>
<text class="t" x="546" y="44">Site build</text>
<text class="m" x="546" y="64">_config.yml kit:</text>
<text class="s" x="546" y="82">used before any answer</text>
<line class="ln" x1="720" y1="60" x2="788" y2="60" marker-end="url(#a3)"/>
</svg></div><figcaption>Only the Admin role can change features, and the backends enforce it. If a backend stops answering, the website keeps its last answer, so a feature an Admin turned off stays off.</figcaption></figure>
  <p class="ocskit-note"><b>Four places the application-kit design changes features, from slowest to fastest:</b></p>
  <div class="ocskit-grid ocskit-grid--4" style="margin-top: 0.8rem">
    <div class="ocskit-card"><b class="ocskit-h">Installer</b><p>Pick a kit and tick features while installing.</p></div>
    <div class="ocskit-card"><b class="ocskit-h">Backend <code>.env</code></b><p><code>KIT=education</code>, <code>FEATURES=+finance-sim</code>. Applies on restart.</p></div>
    <div class="ocskit-card"><b class="ocskit-h">Website <code>_config.yml</code></b><p><code>kit: name:</code> and <code>features:</code>. Applies on the next site build.</p></div>
    <div class="ocskit-card"><b class="ocskit-h">Admin dashboard</b><p><b>Admin → Manage features</b>. Applies immediately, no restart.</p></div>
  </div>
</div>

<div class="ocs__card ocskit-sec--green" id="compare">
  <div class="ocskit-head"><span class="ocskit-num">05</span><div><span class="ocskit-label">Feature matrix</span><h3 class="ocs__section-title">Compare the Kits</h3></div></div>
  <p class="ocskit-text">Current Website and Business selections alongside the proposed Education direction. Shared content and application features still need review and their documented services.</p>
  <div class="ocskit-matrix">
    <table>
      <thead><tr><th>Feature</th><th class="dot v">Website</th><th class="dot e">Education</th><th class="dot b">Business</th></tr></thead>
      <tbody>
        <tr><td>Static site, OCS grammar, games and local builders</td><td class="dot v">Target</td><td class="dot e">Target</td><td class="dot b">Target</td></tr>
        <tr><td>Flask and accounts</td><td class="dot v">Selected</td><td class="dot e">Target</td><td class="dot b">Selected</td></tr>
        <tr><td>Profile</td><td class="dot v">Not selected</td><td class="dot e">Target</td><td class="dot b">Selected</td></tr>
        <tr><td>Spring services</td><td class="dot v">Disabled</td><td class="dot e">Target</td><td class="dot b">Enabled</td></tr>
        <tr><td>Posts, messaging and calendar</td><td class="dot v">Microblog selected; no Messages or Calendar</td><td class="dot e">As configured</td><td class="dot b">Selected</td></tr>
        <tr><td>Lessons, code runners and grading</td><td class="dot v">No</td><td class="dot e">Target</td><td class="dot b">No</td></tr>
        <tr><td>Hall pass and classroom management</td><td class="dot v">No</td><td class="dot e">Target</td><td class="dot b">No</td></tr>
        <tr><td><strong>Application roles</strong></td><td class="dot v">Flask accounts</td><td class="dot e roles"><span class="ocskit-role">Admin</span><span class="ocskit-role">Teacher</span><span class="ocskit-role">Student</span></td><td class="dot b">Account roles depend on configured services</td></tr>
      </tbody>
    </table>
  </div>
  <p class="ocskit-note">Messages and Calendar use Spring. Website's UI Builder saves locally or exports; selected features and any backend requests still need testing in the derivative. See the <a href="{{ '/capstone/ocs-in-a-kit/construction/#feature-and-dependency-map' | relative_url }}">feature and dependency map</a>.</p>
</div>

<div class="ocs__card ocskit-sec--amber" id="walkthrough">
  <div class="ocskit-head"><span class="ocskit-num">06</span><div><span class="ocskit-label">A walkthrough</span><h3 class="ocs__section-title">Example: A Teacher Sets Up a Classroom</h3></div></div>
  <p class="ocskit-text">The earlier application-kit design illustrates a teacher setting up a classroom. This is not the current Website or Business transfer flow.</p>
  <ol class="ocskit-flow">
    <li><em>Install</em><b>Runs one script</b><span>A setup page opens in their browser and walks them through the rest.</span></li>
    <li><em>Setup</em><b>Answers a few questions</b><span>Picks the Education kit, types the school name and passwords. Optionally adds an AI key for the tutor and grading. Blank passwords are generated for them.</span></li>
    <li><em>A few minutes</em><b>Waits a few minutes</b><span>The installer checks the computer, downloads release v0.2.0, and sets up and starts the site and both backends.</span></li>
    <li><em>Day one</em><b>Logs in</b><span>A done page shows the site address and the accounts. The teacher logs in as Admin and students sign up as Students. Lessons, code runner, grading, and hall pass are ready.</span></li>
    <li><em>Any time</em><b>Changes their mind later</b><span>Features switch on or off from the dashboard without reinstalling, and nothing is lost.</span></li>
  </ol>
</div>

<div class="ocs__card ocskit-sec--blue" id="future">
  <div class="ocskit-head"><span class="ocskit-num">07</span><div><span class="ocskit-label">What comes next</span><h3 class="ocs__section-title">Future</h3></div></div>
  <div class="ocskit-grid ocskit-grid--3">
    <div class="ocskit-card ocskit-card--accent"><span class="ocskit-pill ocskit-pill--now">In progress</span><b class="ocskit-h">Finish Events</b><p>Admin screen, scrolling ticker, events page, photo gallery, scheduled before and after posts.</p></div>
    <div class="ocskit-card ocskit-card--accent"><span class="ocskit-pill ocskit-pill--now">In progress</span><b class="ocskit-h">A default UI for every kit</b><p>Review the Website and Business homes; Education is deferred.</p></div>
    <div class="ocskit-card ocskit-card--accent"><span class="ocskit-pill">Planned</span><b class="ocskit-h">Production hosting</b><p>Add EC2, RDS, S3, backups, and restore procedures for production.</p></div>
    <div class="ocskit-card ocskit-card--accent"><span class="ocskit-pill">Planned</span><b class="ocskit-h">OCS Email</b><p>Add OCS Email to Extended Services.</p></div>
    <div class="ocskit-card ocskit-card--accent"><span class="ocskit-pill">Planned</span><b class="ocskit-h">OCS becomes one flavor of the kit</b><p>Move the current OCS Pages, Flask, and Spring repos onto the kits.</p></div>
    <div class="ocskit-card ocskit-card--accent"><span class="ocskit-pill">Planned</span><b class="ocskit-h">First customer</b><p>Deliver the Education kit to its first customer.</p></div>
  </div>

  <h4 class="ocskit-sub">Next up: Flask only, or Flask + Spring</h4>
  <p class="ocskit-text">For application features, <code>spring</code> in <code>_config.yml</code> selects Flask-only or Flask-and-Spring behavior in the supported login and profile paths (<a href="https://github.com/Open-Coding-Society/pages/pull/1844">pages #1844</a>). The site selects <code>FlaskSession</code> or <code>SpringSession</code> once. Website sets it to false and Business sets it to true; source selection and feature dependency checks are also needed.</p>
  <div class="ocskit-compare">
    <div class="ocskit-option">
      <header><code>spring: false</code><b class="ocskit-h">Flask only</b></header>
      <p>Single login. Login, navbar and Profile use <code>FlaskSession</code> and <code>FlaskProfile</code> and never call Spring. Spring-only parts like Face ID are left out.</p>
      <div class="ocskit-containers"><span>flask</span><span>socket</span><span>flask_runner</span><span class="off">spring</span><span class="off">spring_runner</span></div>
      <span class="ocskit-label">Flask-only option · Website</span>
    </div>
    <div class="ocskit-option ocskit-option--chosen">
      <header><code>spring: true</code><b class="ocskit-h">Flask + Spring</b></header>
      <p>Dual login. <code>SpringSession</code> extends <code>FlaskSession</code>: it does every Flask step, then adds Spring's. A Spring failure never undoes the Flask account.</p>
      <div class="ocskit-containers"><span>flask</span><span>socket</span><span>flask_runner</span><span>spring</span><span>spring_runner</span></div>
      <span class="ocskit-label">Flask + Spring option · Business</span>
    </div>
  </div>
  <figure class="ocskit-diagram"><div class="ocskit-canvas"><svg viewBox="0 0 1000 290" role="img" aria-label="The kit choice sets spring true or false in _config.yml. config.js turns it into springEnabled. createBackends returns a Flask backend and a Spring backend, or null for Spring. createSession then picks SpringSession, which extends FlaskSession, or FlaskSession alone, once. Layouts also leave out Spring-only parts when spring is false.">
<defs>
<marker id="a5" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="tip" d="M0 0 L10 5 L0 10 z"/></marker>
<marker id="a5a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="tip-a" d="M0 0 L10 5 L0 10 z"/></marker>
</defs>
<rect class="box" x="20" y="105" width="150" height="70" rx="6"/>
<text class="t" x="36" y="131">Kit choice</text>
<text class="s" x="36" y="149">from the backends</text>
<text class="s" x="36" y="165">its features need</text>
<text class="wt" x="36" y="96">to build</text>
<line class="ln" x1="170" y1="140" x2="208" y2="140" marker-end="url(#a5)"/>
<rect class="c-cy" x="210" y="105" width="150" height="70" rx="6"/>
<text class="m" x="226" y="131">_config.yml</text>
<text class="m cy-t" x="226" y="155">spring: false</text>
<line class="ln" x1="360" y1="140" x2="398" y2="140" marker-end="url(#a5)"/>
<rect class="box" x="400" y="105" width="150" height="70" rx="6"/>
<text class="m" x="416" y="131">config.js</text>
<text class="m" x="416" y="155">springEnabled</text>
<line class="ln" x1="550" y1="140" x2="588" y2="140" marker-end="url(#a5)"/>
<rect class="c-vi" x="590" y="105" width="170" height="70" rx="6"/>
<text class="m" x="606" y="131">createBackends()</text>
<text class="m" x="606" y="155">{ flask, spring|null }</text>
<line class="ln-a" x1="760" y1="120" x2="808" y2="80" marker-end="url(#a5a)"/>
<text class="lbl" x="700" y="92">spring set</text>
<line class="ln" x1="760" y1="160" x2="808" y2="205" marker-end="url(#a5)"/>
<text class="lbl" x="730" y="192">null</text>
<rect class="key" x="810" y="30" width="170" height="70" rx="6"/>
<text class="m key-t" x="826" y="56">SpringSession</text>
<text class="s" x="826" y="74">adds Spring's steps,</text>
<text class="s" x="826" y="90">never undoes Flask's</text>
<line class="ln" x1="895" y1="100" x2="895" y2="166"/>
<polygon points="895,180 887,166 903,166" style="fill: var(--panel); stroke: currentColor; stroke-width: 1.4"/>
<text class="lbl" x="903" y="140">extends</text>
<rect class="c-cy" x="810" y="180" width="170" height="70" rx="6"/>
<text class="m cy-t" x="826" y="206">FlaskSession</text>
<text class="s" x="826" y="224">sign up, sign in,</text>
<text class="s" x="826" y="240">logout, current user</text>
<line class="ln" x1="285" y1="175" x2="285" y2="213" marker-end="url(#a5)"/>
<rect class="frame" x="210" y="215" width="340" height="50" rx="6"/>
<text class="m" x="226" y="236">layouts: site.spring != false</text>
<text class="s" x="226" y="254">leave out Face ID, the gist card, the tracker</text>
<text class="s" x="606" y="214">createSession() picks</text>
<text class="s" x="606" y="230">the class once</text>
<text class="m" x="606" y="262">FlaskProfile ← SpringProfile</text>
<text class="s" x="606" y="278">same pattern for Profile</text>
</svg></div><figcaption>Only the page starters read <code>springEnabled</code>. Login, the navbar and Profile get one object and never check for Spring themselves.</figcaption></figure>
  <div class="ocskit-grid ocskit-grid--3">
    <div class="ocskit-step ocskit-step--part"><span class="num">Step 1</span><b class="ocskit-h">Bring in upstream login and profile</b><span class="ocskit-pill ocskit-pill--part">Selected in Pages</span><p>Website and Business select Login; Business also selects Profile. How the earlier application installer adopts those sources remains separate work.</p></div>
    <div class="ocskit-step ocskit-step--todo"><span class="num">Step 2</span><b class="ocskit-h">Tag each feature with its backends</b><span class="ocskit-pill ocskit-pill--need">Not started</span><p>Consider a <code>backends</code> field in the earlier application kit's <code>catalog.json</code>. Business currently enables Spring for selected services including Calendar.</p></div>
    <div class="ocskit-step ocskit-step--todo"><span class="num">Step 3</span><b class="ocskit-h">Write <code>spring</code> from the kit</b><span class="ocskit-pill ocskit-pill--need">Not started</span><p><code>apply_kit.py</code> writes it into the build. <code>config.js</code> is kit-owned, so its <code>springEnabled</code> line is added by hand once.</p></div>
    <div class="ocskit-step ocskit-step--todo"><span class="num">Step 4</span><b class="ocskit-h">Menu and home page follow</b><span class="ocskit-pill ocskit-pill--need">Not started</span><p>Spring-only features count as off, so their menu links hide; home page sections get the same check.</p></div>
    <div class="ocskit-step ocskit-step--todo"><span class="num">Step 5</span><b class="ocskit-h">Install only what's needed</b><span class="ocskit-pill ocskit-pill--need">Not started</span><p>The installer skips the <code>spring</code> and <code>spring_runner</code> containers when <code>spring</code> is false.</p></div>
    <div class="ocskit-step ocskit-step--part"><span class="num">Step 6</span><b class="ocskit-h">Verify selected features</b><span class="ocskit-pill ocskit-pill--part">Review needed</span><p>Test each derivative's selected pages and backend calls. Pages signup and guest login respect the Spring setting; Website does not select Messages or Calendar.</p></div>
  </div>
  <div class="ocskit-step" style="margin-top: 1rem"><span class="num">Step 7</span><b class="ocskit-h">Construct derivative repositories</b><span class="ocskit-pill ocskit-pill--part">Manual transfers</span><p>Choose Website or Business in Pages Actions to stage, build, and prepare a review branch. A person opens and reviews the PR; organizations manage their own separate copies. See the <a href="https://github.com/Open-Coding-Society/pages/blob/main/_projects/systems/ocs-in-a-kit/README.md">transfer runbook</a>.</p></div>
</div>

<div class="ocs__card ocskit-sec--rose" id="considerations">
  <div class="ocskit-head"><span class="ocskit-num">08</span><div><span class="ocskit-label">Watch outs</span><h3 class="ocs__section-title">Considerations</h3></div></div>
  <div class="ocskit-grid ocskit-grid--3">
    <div class="ocskit-rule ocskit-rule--watch"><div><b>Privacy</b><br>Grading, hall pass, and chat handle real student data.</div></div>
    <div class="ocskit-rule ocskit-rule--watch"><div><b>Self hosting</b><br>The earlier application kit uses Docker; Website's Flask-backed features need their own configured service.</div></div>
    <div class="ocskit-rule ocskit-rule--watch"><div><b>Staying in sync</b><br>Manual Pages transfers prepare derivative review branches; organizations separately decide how to adopt updates.</div></div>
  </div>

  <h4 class="ocskit-sub">Manual derivative updates</h4>
  <p class="ocskit-text">A maintainer runs the Website or Business transfer from <a href="https://github.com/Open-Coding-Society/pages">Pages</a> Actions. It checks access, stages selected source, builds it, and prepares a review branch independently of Pages deployment.</p>
  <ol class="ocskit-flow">
    <li><em>Pages ready</em><b>Run</b><span>Choose the derivative and stable Pages branch in its manual workflow.</span></li>
    <li><em>Per derivative</em><b>Construct</b><span>Use the product's selection and dependencies to assemble its source tree, separate from organization repositories.</span></li>
    <li><em>Before review</em><b>Check</b><span>Build the project and Jekyll site, check expected output, and stop if a step fails.</span></li>
    <li><em>Changed output</em><b>Review</b><span>Push a review branch; a person opens and reviews a PR. Unchanged output is reported without a branch.</span></li>
    <li><em>After merge</em><b>Publish</b><span>The derivative's own workflow can build and deploy it, subject to its settings.</span></li>
  </ol>
  <p class="ocskit-note">The organization separately establishes an upstream to its chosen derivative and decides when and how to pull changes. See Organization Setup below.</p>
  <div class="ocskit-grid ocskit-grid--2" style="margin-top: 1rem">
    <div class="ocskit-rule"><div>Organization branding, content, and settings live in the organization's repository, outside the construction workflow.</div></div>
    <div class="ocskit-rule"><div>Each run records the Pages revision and target head; review concurrent branches against the current target.</div></div>
    <div class="ocskit-rule ocskit-rule--watch"><div>Review shared files for sensitive or school-specific content; the build does not guarantee their removal.</div></div>
    <div class="ocskit-rule ocskit-rule--watch"><div>A failure in one derivative must be visible and must not silently prevent the others from updating.</div></div>
  </div>
</div>

<div class="ocs__card ocskit-sec--violet" id="how-its-built">
  <div class="ocskit-head"><span class="ocskit-num">09</span><div><span class="ocskit-label">Architecture</span><h3 class="ocs__section-title">How It's Built</h3></div></div>
  <p class="ocskit-text">The earlier application-kit design uses a Jekyll website and Flask and Spring services. Website and Business now select shared sources from Pages: Website uses Flask without Spring; Business uses both. Education remains a proposal. See the <a href="{{ '/systems/ocs-in-a-kit/architecture/' | relative_url }}">architecture</a> for source selection and transfer diagrams, and the <a href="{{ '/capstone/ocs-in-a-kit/construction/' | relative_url }}">construction guide</a> for details.</p>
  <p class="ocskit-note">Website: <a href="https://github.com/Open-Coding-Society/website">repository</a> · <a href="https://open-coding-society.github.io/website/">published trial</a> · <a href="https://github.com/Open-Coding-Society/pages/actions/workflows/website-transfer.yml">transfer</a>. Business: <a href="https://github.com/Open-Coding-Society/business">repository</a> · <a href="https://open-coding-society.github.io/business/">published trial</a> · <a href="https://github.com/Open-Coding-Society/pages/actions/workflows/business-transfer.yml">transfer</a>.</p>
  <div class="ocskit-grid ocskit-grid--4">
    <div class="ocskit-card ocskit-card--accent"><b class="ocskit-h">Website</b><p>Shared Jekyll foundation; each derivative selects and builds the pages and features it needs.</p></div>
    <div class="ocskit-card ocskit-card--accent"><b class="ocskit-h">Flask backend</b><p>Python API: logins, sections, AI chat proxy, code runner, social. Repo: <code>OCS-Kit-Flask</code>.</p></div>
    <div class="ocskit-card ocskit-card--accent"><b class="ocskit-h">Spring backend</b><p>Java API: people, groups, assignments, calendar, hall pass. Repo: <code>OCS-Kit-Spring</code>.</p></div>
    <div class="ocskit-card ocskit-card--accent"><b class="ocskit-h">Organization setup</b><p>Proposed installer personalizes a chosen template, including branding and SEO settings. Application services are configured only when needed.</p></div>
  </div>

  <h4 class="ocskit-sub">A running kit</h4>
  <p class="ocskit-text">The diagram shows the earlier application-kit deployment, not the current derivative transfer. The website is static files on GitHub Pages; application pages call services running in Docker. In this design, student code is sent to separate runner containers with no internet access and resource limits.</p>
  <figure class="ocskit-diagram"><div class="ocskit-canvas"><svg viewBox="0 0 1000 440" role="img" aria-label="The browser loads static pages from GitHub Pages, then calls the backends through nginx on your server. nginx forwards to flask, socket and spring containers. Flask and Spring send student code to runner containers on an internal network with no internet. Images are pulled from Docker Hub.">
<defs>
<marker id="a2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="tip" d="M0 0 L10 5 L0 10 z"/></marker>
<marker id="a2a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="tip-a" d="M0 0 L10 5 L0 10 z"/></marker>
</defs>
<rect class="box" x="20" y="230" width="150" height="70" rx="6"/>
<text class="t" x="36" y="258">Browser</text>
<text class="s" x="36" y="278">admin · staff · member</text>
<polyline class="ln" points="95,230 95,60 248,60" marker-end="url(#a2)"/>
<text class="lbl" x="172" y="52" text-anchor="middle">loads pages</text>
<rect class="c-cy" x="250" y="30" width="210" height="60" rx="6"/>
<text class="t cy-t" x="266" y="56">Website</text>
<text class="s" x="266" y="75">GitHub Pages, static</text>
<rect class="c-vi" x="740" y="30" width="240" height="60" rx="6"/>
<text class="t vi-t" x="756" y="56">Docker Hub</text>
<text class="m" x="756" y="75">wolfjack20/ocs-in-kit</text>
<line class="ln" x1="860" y1="90" x2="860" y2="128" marker-end="url(#a2)"/>
<text class="lbl" x="868" y="114">compose pull</text>
<rect class="frame" x="210" y="130" width="770" height="290" rx="8"/>
<text class="h" x="226" y="152">YOUR SERVER · DOCKER COMPOSE</text>
<line class="ln-a" x1="170" y1="265" x2="238" y2="265" marker-end="url(#a2a)"/>
<text class="lbl" x="204" y="256" text-anchor="middle">HTTPS</text>
<rect class="key" x="240" y="170" width="130" height="190" rx="6"/>
<text class="t key-t" x="256" y="196">nginx</text>
<text class="s" x="256" y="216">TLS, one</text>
<text class="s" x="256" y="232">subdomain per</text>
<text class="s" x="256" y="248">backend</text>
<text class="s" x="256" y="340">ports bound to</text>
<text class="s" x="256" y="354">127.0.0.1 only</text>
<line class="ln" x1="370" y1="209" x2="438" y2="209" marker-end="url(#a2)"/>
<line class="ln" x1="370" y1="264" x2="438" y2="264" marker-end="url(#a2)"/>
<line class="ln" x1="370" y1="319" x2="438" y2="319" marker-end="url(#a2)"/>
<rect class="c-gr" x="440" y="184" width="190" height="50" rx="5"/>
<text class="m gr-t" x="454" y="204">flask :8587</text>
<text class="s" x="454" y="222">SQLite in data/flask</text>
<rect class="box" x="440" y="246" width="190" height="36" rx="5"/>
<text class="m" x="454" y="269">socket :8500</text>
<rect class="c-vi" x="440" y="294" width="190" height="50" rx="5"/>
<text class="m vi-t" x="454" y="314">spring :8585 · ws :8589</text>
<text class="s" x="454" y="332">data in data/spring</text>
<rect class="frame" x="690" y="164" width="270" height="200" rx="6"/>
<text class="h" x="704" y="352">INTERNAL NET · NO INTERNET</text>
<line class="ln" x1="630" y1="209" x2="718" y2="209" marker-end="url(#a2)"/>
<text class="lbl" x="674" y="200" text-anchor="middle">run code</text>
<line class="ln" x1="630" y1="319" x2="718" y2="319" marker-end="url(#a2)"/>
<text class="lbl" x="674" y="310" text-anchor="middle">run code</text>
<rect class="c-am" x="720" y="184" width="210" height="50" rx="5"/>
<text class="m" x="734" y="204">flask_runner</text>
<text class="s" x="734" y="222">Python, JavaScript · 512 MB</text>
<rect class="c-am" x="720" y="276" width="210" height="50" rx="5"/>
<text class="m" x="734" y="296">spring_runner</text>
<text class="s" x="734" y="314">Java · 768 MB</text>
<text class="s" x="440" y="398">install.sh wrote flask.env, spring.env and the nginx configs</text>
</svg></div><figcaption>Keep the website and both backends on subdomains of one domain, or browsers block the login cookie.</figcaption></figure>

  <h4 class="ocskit-sub">Where derivative code comes from</h4>
  <p class="ocskit-text">Pages is the shared source for Website and Business. Each manual workflow selects shared files and tagged projects, builds and checks the result, and pushes a review branch. A person opens and merges the PR; the rendered <code>_site</code> alone is not a source repository. Education construction is deferred.</p>
  <p class="ocskit-note">The existing application-kit installer and backend repositories have their own release history. How backend changes trigger corresponding updates remains to be designed.</p>
  <p class="ocskit-note">The earlier application installer uses <code>./install.sh</code> and a pinned release of the website and backends. It is separate from derivative construction; Website's selected Flask features still need a configured service.</p>
</div>

<div class="ocs__card ocskit-sec--cyan" id="versioning">
  <div class="ocskit-head"><span class="ocskit-num">10</span><div><span class="ocskit-label">Releases</span><h3 class="ocs__section-title">Versioning and Packaging</h3></div></div>
  <p class="ocskit-text">The manual Website and Business workflows record the Pages revision and target head and prepare checked updates for review. Each derivative has its own repository; Education and backend version coordination remain to be designed.</p>
  <h4 class="ocskit-sub">Change-to-release flow</h4>
  <ol class="ocskit-flow">
    <li><b>Choose</b><span>Run the appropriate transfer for a stable Pages branch.</span></li>
    <li><b>Check</b><span>Construct source, build with Jekyll, and check the derivative.</span></li>
    <li><b>Review</b><span>Open and merge a PR from the generated branch.</span></li>
    <li><b>Publish</b><span>The derivative's own workflow can build and deploy after the merge.</span></li>
  </ol>
</div>

<div class="ocs__card ocskit-sec--green" id="install">
  <div class="ocskit-head"><span class="ocskit-num">11</span><div><span class="ocskit-label">Getting started</span><h3 class="ocs__section-title">Organization Setup and SEO</h3></div></div>
  <p class="ocskit-text">Proposed: an installer personalizes a selected Website, Business, or Education template for its owner. This is separate from manual transfers to shared derivative repositories. The existing <a href="https://github.com/Open-Coding-Society/OCS-Kit-Vanilla">application installer repository</a> has its own history; a replacement or reuse strategy is not yet decided.</p>
  <ol class="ocskit-flow">
    <li><em>11.1</em><b>Choose a template</b><span>Select Website, Business, or Education and prepare the owner's repository from the chosen derivative. For example, the Website template could become <code>github.com/jm1021/website</code> for a portfolio or <code>github.com/abcorp/website</code> for a business site. These are example repository addresses, not published site URLs.</span></li>
    <li><em>11.2</em><b>Develop Config and Venv</b><span>Prepare the selected template's development configuration, Python virtual environment, and required build tools. Complete and exit development setup before running the organization script.</span></li>
    <li><em>11.3</em><b>Run Organization Script</b><span>Enter the name, description, logo, social image, contact details, homepage content, and GitHub Pages address or custom domain. Preview changes to <code>_config.yml</code> and other site files, including SEO and indexing settings, and confirm before replacing existing content.</span></li>
    <li><em>11.4</em><b>Connect upstream</b><span>The owner establishes and manages a way to pull updates from the chosen derivative, outside the construction workflow. Template-created repositories may not share Git history, so a compatible update method must be designed and tested.</span></li>
    <li><em>11.5</em><b>Build and launch</b><span>Build and review the site and SEO warnings. Configure the services used by the selected derivative: Website uses Flask; Business uses Flask and Spring. A custom domain also requires DNS and GitHub Pages setup.</span></li>
  </ol>
  <p class="ocskit-note">The setup flow and SEO checks are planned, not implemented. Credentials for application services must stay out of public site files and repositories. See the <a href="{{ '/capstone/ocs-in-a-kit/construction/#organization-setup-and-seo' | relative_url }}">detailed setup and SEO proposal</a>.</p>
  <h4 class="ocskit-sub">Templates and upstreams</h4>
  <div class="ocskit-grid ocskit-grid--3">
    <div class="ocskit-card ocskit-card--accent"><b class="ocskit-h">Upstream</b><p>The Open Coding Society repos (pages, flask, spring). Pages transfers are run manually for Website or Business.</p></div>
    <div class="ocskit-card ocskit-card--accent"><b class="ocskit-h">Derivatives</b><p>Website and Business source repositories use reviewed selections; Education is deferred.</p></div>
    <div class="ocskit-card ocskit-card--accent"><b class="ocskit-h">Organization copy</b><p>The owner creates a separate repository from a template, customizes it, and manages its upstream connection and updates.</p></div>
  </div>
</div>

<div class="ocs__card ocskit-sec--amber" id="default-ui">
  <div class="ocskit-head"><span class="ocskit-num">12</span><div><span class="ocskit-label">Look and feel</span><h3 class="ocs__section-title">A Default UI for Every Kit</h3></div></div>
  <p class="ocskit-text">Each derivative needs an appropriate starting UI. Website and Business have trial homes; Education is deferred and the trial content still needs review.</p>
  <div class="ocskit-grid ocskit-grid--3">
    <div class="ocskit-kit ocskit-kit--vanilla"><span class="ocskit-label">Website</span><b class="ocskit-h">Personal or organization site</b><span class="ocskit-pill ocskit-pill--part">Trial home and About example</span></div>
    <div class="ocskit-kit ocskit-kit--education"><span class="ocskit-label">Education</span><b class="ocskit-h">A customer-facing Education UI</b><span class="ocskit-pill ocskit-pill--need">Needs UI</span></div>
    <div class="ocskit-kit ocskit-kit--business"><span class="ocskit-label">Business</span><b class="ocskit-h">Organizational application hub</b><span class="ocskit-pill ocskit-pill--part">Trial home and services</span></div>
  </div>
</div>

<div class="ocs__card ocskit-sec--blue" id="progress">
  <div class="ocskit-head"><span class="ocskit-num">13</span><div><span class="ocskit-label">Status</span><h3 class="ocs__section-title">Where the Project Stands</h3></div></div>
  <p class="ocskit-text">Pages is the development platform. Website and Business have trial source construction and manual review transfers; Education remains deferred. The trials still need review before use by an organization.</p>
  <div class="ocskit-grid ocskit-grid--4">
    <div class="ocskit-card ocskit-card--accent"><span class="ocskit-pill ocskit-pill--done">Existing</span><b class="ocskit-h">Shared foundation</b><p>Pages, the hand-built Portfolio site, and the earlier application kit provide starting points.</p></div>
    <div class="ocskit-card ocskit-card--accent"><span class="ocskit-pill ocskit-pill--part">Implemented</span><b class="ocskit-h">Shared construction</b><p>Tagged projects and shared source are staged with derivative-specific defaults and managed-file manifests.</p></div>
    <div class="ocskit-card ocskit-card--accent"><span class="ocskit-pill ocskit-pill--part">Manual review</span><b class="ocskit-h">Website and Business</b><p>Separate workflows build and prepare review branches; maintainers process the PRs in each derivative.</p></div>
    <div class="ocskit-card ocskit-card--accent"><span class="ocskit-pill ocskit-pill--need">Next</span><b class="ocskit-h">Review &amp; Education</b><p>Review shared content and configured services; return to Education and organization setup later.</p></div>
  </div>
  <p class="ocskit-note">The earlier application-kit work is documented in its <a href="https://github.com/Open-Coding-Society/OCS-Kit-Pages/issues/1">original plan</a>; its status is separate from the derivative transfers.</p>
</div>

<div class="ocs__card ocskit-sec--violet" id="timeline">
  <div class="ocskit-head"><span class="ocskit-num">14</span><div><span class="ocskit-label">How we got here</span><h3 class="ocs__section-title">What Has Been Done</h3></div></div>
  <p class="ocskit-text">The earlier application kit established a starting point. The current work extends it toward separate, maintainable products. Scroll sideways on a phone.</p>
  <ol class="ocskit-timeline">
    <li><time>Oct 7</time><span>Plan written</span></li>
    <li><time>Oct 15</time><span>v0.1.0: scrubbed copies of pages, flask, spring</span></li>
    <li><time>Oct 22</time><span>Feature catalog, 3 kits, installer, import tool, admin dashboard</span></li>
    <li><time>Oct 26</time><span>Python and Java lessons, install guide, link fixes</span></li>
    <li><time>Nov 2</time><span>Live kit and feature switching; v0.2.0</span></li>
    <li><time>Nov 3</time><span>Images 0.3.0 on Docker Hub</span></li>
    <li><time>Nov 10</time><span>Repos moved to Open-Coding-Society</span></li>
    <li><time>Nov 17</time><span>Lessons fix-up issue closed</span></li>
    <li><time>Nov 18</time><span>First outside contributor PRs</span></li>
    <li><time>Nov 19</time><span>CSA-Admin-OCS forks; upstream Profile classes merged</span></li>
    <li class="today"><time>Now</time><span>Website and Business staging, manual transfer, and review branches</span></li>
    <li><time>Next</time><span>Review trial content and services; revisit Education and organization setup</span></li>
  </ol>
</div>

<div class="ocs__card ocskit-sec--cyan" id="business-comparison">
  <div class="ocskit-head"><span class="ocskit-num">15</span><div><span class="ocskit-label">Consulting roadmap</span><h3 class="ocs__section-title">From Website to Independent Application</h3></div></div>
  <div class="ocskit-grid ocskit-grid--4">
    <div class="ocskit-card ocskit-card--accent">
      <span class="ocskit-label">01 · Weeks 1–4</span>
      <b class="ocskit-h">Build a Website</b>
      <p>Students and the customer develop a static site.</p>
    </div>
    <div class="ocskit-card ocskit-card--accent">
      <span class="ocskit-label">02 · Decision</span>
      <b class="ocskit-h">Stop or continue</b>
      <p>Finish with Website, or choose Business or Education features.</p>
    </div>
    <div class="ocskit-card ocskit-card--accent">
      <span class="ocskit-label">03 · Weeks 5–12</span>
      <b class="ocskit-h">Design and build</b>
      <p>Students gain full-stack experience; the organization gains custom application features.</p>
    </div>
    <div class="ocskit-card ocskit-card--accent">
      <span class="ocskit-label">04 · Weeks 13–16</span>
      <b class="ocskit-h">Validate and hand off</b>
      <p>Transfer code, accounts, and documentation for independent operation or continued support.</p>
    </div>
  </div>
  <div class="ocskit-project-link">
    <h4>Explore the complete customer journey</h4>
    <p>
      See how the 16-week engagement works, review infrastructure and
      support costs, and understand ownership and ongoing operations.
    </p>
    <a class="ocskit-project-link__action"
       href="{{ '/capstone/ocs-in-a-kit/business-path/' | relative_url }}">
      View the complete consulting guide <span aria-hidden="true">→</span>
    </a>
  </div>
</div>

<div class="ocs__card ocskit-sec--green" id="customer-journey">
  <div class="ocskit-head"><span class="ocskit-num">16</span><div><span class="ocskit-label">Business customers</span><h3 class="ocs__section-title">From Incubation to Independence</h3></div></div>
  <p class="ocskit-text">Current participating organizations are in free incubation. The path forward depends on each organization's goals, readiness, and agreement; a full-stack application is optional.</p>
  <div class="ocskit-grid ocskit-grid--4">
    <div class="ocskit-card ocskit-card--accent"><span class="ocskit-label">01 · Today</span><b class="ocskit-h">Free incubation</b><p>Explore an idea and prototype with students; define an achievable scope.</p></div>
    <div class="ocskit-card ocskit-card--accent"><span class="ocskit-label">02 · Partnership</span><b class="ocskit-h">Build together</b><p>Start with four weeks on a website; optionally continue 12 weeks on Business or Education features.</p></div>
    <div class="ocskit-card ocskit-card--accent"><span class="ocskit-label">03 · Self-reliance</span><b class="ocskit-h">Own the website</b><p>After the website phase, manage your repository, content, and deployment. An optional custom domain is a typical first cost.</p></div>
    <div class="ocskit-card ocskit-card--accent"><span class="ocskit-label">04 · If needed</span><b class="ocskit-h">Operate services</b><p>Add backend hosting, data storage, backups, and support with providers you choose.</p></div>
  </div>
  <p class="ocskit-note">Open source supports portability, but changing providers still takes work. Domain, hosting, data services, security, and support costs vary; operations and ongoing assistance require an explicit agreement.</p>
</div>


<div class="ocs__capstone-footer">
  <div class="ocs__team"><span class="ocs__team-label">Project Team</span><span class="ocs__team-name">{{ data.Team | join: ", " }}</span></div>
  <div class="ocs__status">In Development</div>
</div>
</div>

<!-- markdownlint-restore -->
