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
  description: "OCS-in-a-Kit explores how to turn Open Coding Society's platform into three derivatives: Website for static websites, Business for organizational applications, and Education for instructional tools. Shared development continues in Pages; each derivative selects and tests the capabilities and services it needs."
  team: "Shayan, Dhyan, Darshan, Jim"
---

<!-- markdownlint-capture -->
<!-- markdownlint-disable MD033 -->

{% assign data = site.data.ocs_in_a_kit_infograph %}
<div class="ocs__container ocskit-capstone">

<header class="ocskit-hero" id="top">
<span class="ocskit-badge">Design-Based Research Capstone</span>
<span class="ocskit-label">OCS-in-a-Kit · v0.2.0 · CSA 2026-2027</span>
<h1>{{ data.Title }}</h1>
<p class="ocskit-lede">A shared platform for static websites, organizational applications, and instructional tools.</p>
<p class="ocskit-text"><a href="{{ '/capstone/ocs-in-a-kit/construction/' | relative_url }}">Read the proposed derivative construction and SEO guide</a>. Product construction and organization setup are proposed; the application deployment diagram and release history describe the existing kit.</p>
<div class="ocskit-stats">
<div class="ocskit-stat" style="--c: var(--k-cyan)"><b>3</b><span>proposed products: Website, Business, Education</span></div>
<div class="ocskit-stat" style="--c: var(--k-violet)"><b>16</b><span>features in the existing application-kit catalog</span></div>
<div class="ocskit-stat" style="--c: var(--k-amber)"><b>4</b><span>existing kit repos: website, Flask, Spring, installer</span></div>
<div class="ocskit-stat" style="--c: var(--k-ok)"><b>1</b><span>primary Pages development platform</span></div>
</div>
<nav class="ocskit-jump" aria-label="Sections">
<a href="#stages" style="--c: var(--k-accent)">Six Stages</a>
<a href="#problem" style="--c: var(--k-rose)">The Problem</a>
<a href="#who" style="--c: var(--k-education)">Who It's For</a>
<a href="#features" style="--c: var(--k-cyan)">What You Get</a>
<a href="#compare" style="--c: var(--k-ok)">Compare Kits</a>
<a href="#walkthrough" style="--c: var(--k-amber)">Example</a>
<a href="#future" style="--c: var(--k-accent)">Future</a>
<a href="#considerations" style="--c: var(--k-rose)">Considerations</a>
<a href="#how-its-built" style="--c: var(--k-education)">How It's Built</a>
<a href="#versioning" style="--c: var(--k-cyan)">Versioning</a>
<a href="#install" style="--c: var(--k-ok)">Organization Setup</a>
<a href="#default-ui" style="--c: var(--k-amber)">Default UIs</a>
<a href="#progress" style="--c: var(--k-accent)">Progress</a>
<a href="#timeline" style="--c: var(--k-education)">Timeline</a>
<a href="#business-comparison" style="--c: var(--k-cyan)">Business Roadmap</a>
<a href="#customer-journey" style="--c: var(--k-ok)">Customer Journey</a>
</nav>
</header>

<div class="ocs__card ocskit-sec--blue" id="stages">
  <div class="ocskit-head"><span class="ocskit-num">01</span><div><span class="ocskit-label">Roadmap</span><h3 class="ocs__section-title">Start With an Idea. Build a Solution. Grow As You Need.</h3></div></div>
  <p class="ocskit-text">Start with a static website, then add applications and services as needed. Education and Business are different directions, not required upgrades.</p>
  <ol class="ocskit-flow">
    <li style="--c: var(--k-ok)"><em>Publish your first site</em><b>Free Website</b><span>Brand a static Website template for a personal portfolio, nonprofit, or organization and publish it on GitHub Pages without a backend.</span><span><b>Next:</b> Build the Website derivative with an SEO launch checklist, page titles and descriptions, social images, canonical URLs, sitemap, and an opt-in launch check.</span><span><b>Domain:</b> Start with a GitHub Pages address; optionally purchase a domain and configure DNS, HTTPS, and GitHub's <a href="https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site">custom domain</a> feature. Check GitHub Pages plan eligibility and usage policies.</span><span class="ocskit-pill ocskit-pill--need">Construction planned</span></li>
    <li style="--c: var(--k-cyan)"><em>Explore and learn</em><b>Prototype</b><span>GitHub Pages and Jekyll, OCS GameEngine, Flask for data, grammar-based UI, login and signup, profiles and roles, AI services</span><span><b>Next:</b> Events (in progress), scheduled before and after posts, doc converter, topics and tags for posts</span><span class="ocskit-pill ocskit-pill--done">Mostly built</span></li>
    <li style="--c: var(--k-education)"><em>Go live with confidence</em><b>Production</b><span>AWS RDS and S3, backup and recovery, email (SES), Spring Boot services</span><span><b>Next:</b> Spring and Docker hosting exist; RDS, S3, backups, restore and SES email are next</span><span class="ocskit-pill ocskit-pill--part">Partly built</span></li>
    <li style="--c: var(--k-accent)"><em>Add what you need</em><b>Extended Services</b><span>Posts, messaging, calendar, and email</span><span><b>Next:</b> Verify service dependencies; current Messages and Calendar use Spring, and OCS Email is planned</span><span class="ocskit-pill ocskit-pill--part">In progress</span></li>
    <li style="--c: var(--k-amber)"><em>Teach and inspire</em><b>Education</b><span>Student and teacher tools, coursework and grading, learning analytics</span><span><b>Next:</b> A default UI for the Education kit, for the customer waiting on it</span><span class="ocskit-pill ocskit-pill--need">Needs UI</span></li>
    <li style="--c: var(--k-rose)"><em>Go further together</em><b>Business</b><span>Custom features, business workflows, niche integrations</span><span><b>Next:</b> A default UI for the Business kit</span><span class="ocskit-pill ocskit-pill--need">Needs UI</span></li>
  </ol>
  <h4 class="ocskit-sub">A Win-Win Partnership</h4>
  <p class="ocskit-text">OCS-in-a-Kit connects student learning with the real technology needs of organizations in our community.</p>
  <div class="ocskit-grid ocskit-grid--2">
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-education)"><b class="ocskit-h">Students gain</b><p>Authentic development experience, real-world challenges, skills for the future.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-cyan)"><b class="ocskit-h">Organizations gain</b><p>Access to emerging technology, fresh perspectives, development capacity.</p></div>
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
      <p><strong>OCS-in-a-Kit</strong> explores how to turn that work into reusable products. The existing installer addresses application setup; separate derivative construction is proposed.</p>
      <div class="ocskit-stack">
        <div class="ocskit-rule"><div>The school-specific parts are taken out and the features are grouped into kits.</div></div>
        <div class="ocskit-rule"><div>Website targets a static site; Business and Education can use the application installer and services they need.</div></div>
        <div class="ocskit-rule"><div>Application feature switches and source-level derivative selection solve different problems and must be reconciled.</div></div>
      </div>
    </div>
  </div>
</div>

<div class="ocs__card ocskit-sec--violet" id="who">
  <div class="ocskit-head"><span class="ocskit-num">03</span><div><span class="ocskit-label">Three products, shared development</span><h3 class="ocs__section-title">Who It's For</h3></div></div>
  <div class="ocskit-grid ocskit-grid--3">
    <div class="ocskit-kit ocskit-kit--vanilla">
      <span class="ocskit-label">Static website platform</span><b class="ocskit-h">Website</b>
      <p>A customizable GitHub Pages site for a person, nonprofit, or organization, with OCS styling, browser games, and local builders. Brand a template as John's portfolio or AB Corp's site. No login, database, Flask, or Spring.</p>
    </div>
    <div class="ocskit-kit ocskit-kit--education">
      <span class="ocskit-label">Instructional platform</span><b class="ocskit-h">Education</b>
      <p>A teacher or school running a CS classroom: lessons, code runner, assignments, grading, AI tutor, hall pass.</p>
      <div class="ocskit-roles"><span>Admin</span><span>Teacher</span><span>Student</span></div>
    </div>
    <div class="ocskit-kit ocskit-kit--business">
      <span class="ocskit-label">Organizational application platform</span><b class="ocskit-h">Business</b>
      <p>An organization adds accounts and services to a website. Flask is the starting backend; services such as the current Messages and Calendar may also require Spring.</p>
      <div class="ocskit-roles"><span>Admin</span><span>Manager</span><span>Member</span></div>
    </div>
  </div>
  <p class="ocskit-note">Pages remains the shared development platform. Each derivative needs its own tested selection and automatic updates. A login without application services is not a separate product.</p>
</div>

<div class="ocs__card ocskit-sec--cyan" id="features">
  <div class="ocskit-head"><span class="ocskit-num">04</span><div><span class="ocskit-label">Features</span><h3 class="ocs__section-title">What You Get</h3></div></div>
  <p class="ocskit-text">The products share a static website foundation. Business and Education add accounts and selected services; Education adds instructional tools.</p>
  <div class="ocskit-grid ocskit-grid--3">
    <div class="ocskit-card" style="--c: var(--k-cyan)"><span class="ocskit-ico">&lt;/&gt;</span><b class="ocskit-h">Lessons &amp; code runner</b><p>Students run Python/JS/Java in the browser.</p></div>
    <div class="ocskit-card" style="--c: var(--k-rose)"><span class="ocskit-ico">A+</span><b class="ocskit-h">Assignments &amp; grading</b><p>Submissions, grades, quizzes, AI feedback.</p></div>
    <div class="ocskit-card" style="--c: var(--k-education)"><span class="ocskit-ico">AI</span><b class="ocskit-h">AI chatbot &amp; tutor</b><p>Keys stay on the server.</p></div>
    <div class="ocskit-card" style="--c: var(--k-amber)"><span class="ocskit-ico">&#9654;</span><b class="ocskit-h">Games</b><p>A built-in game engine, leaderboards, multiplayer.</p></div>
    <div class="ocskit-card" style="--c: var(--k-accent)"><span class="ocskit-ico">#</span><b class="ocskit-h">Chat, calendar, hall pass</b><p>The day-to-day classroom tools.</p></div>
    <div class="ocskit-card" style="--c: var(--k-ok)"><span class="ocskit-ico">+</span><b class="ocskit-h">Extras</b><p>Finance simulation, resumes, face login, more.</p></div>
  </div>

  <h4 class="ocskit-sub">Existing application-kit feature switches</h4>
  <p class="ocskit-text">The application kit's <code>kits/catalog.json</code> and Admin dashboard describe runtime feature switches for backend-backed installations. The diagram below documents that existing design, not the static Website product: Website has no backend or Admin dashboard. Selecting files at construction time is separate from changing features at runtime. Hiding links is not authorization.</p>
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
    <div class="ocskit-card" style="--c: var(--k-cyan)"><b class="ocskit-h">Installer</b><p>Pick a kit and tick features while installing.</p></div>
    <div class="ocskit-card" style="--c: var(--k-education)"><b class="ocskit-h">Backend <code>.env</code></b><p><code>KIT=education</code>, <code>FEATURES=+finance-sim</code>. Applies on restart.</p></div>
    <div class="ocskit-card" style="--c: var(--k-amber)"><b class="ocskit-h">Website <code>_config.yml</code></b><p><code>kit: name:</code> and <code>features:</code>. Applies on the next site build.</p></div>
    <div class="ocskit-card" style="--c: var(--k-ok)"><b class="ocskit-h">Admin dashboard</b><p><b>Admin → Manage features</b>. Applies immediately, no restart.</p></div>
  </div>
</div>

<div class="ocs__card ocskit-sec--green" id="compare">
  <div class="ocskit-head"><span class="ocskit-num">05</span><div><span class="ocskit-label">Feature matrix</span><h3 class="ocs__section-title">Compare the Kits</h3></div></div>
  <p class="ocskit-text">Proposed product boundaries, not a list of features already built or enabled. Application features need their documented services.</p>
  <div class="ocskit-matrix">
    <table>
      <thead><tr><th>Feature</th><th class="dot v">Website</th><th class="dot e">Education</th><th class="dot b">Business</th></tr></thead>
      <tbody>
        <tr><td>Static site, OCS grammar, games and local builders</td><td class="dot v">Target</td><td class="dot e">Target</td><td class="dot b">Target</td></tr>
        <tr><td>Flask, accounts and profiles</td><td class="dot v">No</td><td class="dot e">Target</td><td class="dot b">Target</td></tr>
        <tr><td>Spring services</td><td class="dot v">No</td><td class="dot e">Target</td><td class="dot b">As needed</td></tr>
        <tr><td>Posts, messaging and calendar</td><td class="dot v">No services</td><td class="dot e">As configured</td><td class="dot b">As configured</td></tr>
        <tr><td>Lessons, code runners and grading</td><td class="dot v">No</td><td class="dot e">Target</td><td class="dot b">No</td></tr>
        <tr><td>Hall pass and classroom management</td><td class="dot v">No</td><td class="dot e">Target</td><td class="dot b">No</td></tr>
        <tr><td><strong>Application roles</strong></td><td class="dot v">None</td><td class="dot e roles"><span class="ocskit-role">Admin</span><span class="ocskit-role">Teacher</span><span class="ocskit-role">Student</span></td><td class="dot b roles"><span class="ocskit-role">Admin</span><span class="ocskit-role">Manager</span><span class="ocskit-role">Member</span></td></tr>
      </tbody>
    </table>
  </div>
  <p class="ocskit-note">The current Messages and Calendar implementations use Spring. Local builders and static games must be tested without backend requests before Website can claim support.</p>
</div>

<div class="ocs__card ocskit-sec--amber" id="walkthrough">
  <div class="ocskit-head"><span class="ocskit-num">06</span><div><span class="ocskit-label">A walkthrough</span><h3 class="ocs__section-title">Example: A Teacher Sets Up a Classroom</h3></div></div>
  <p class="ocskit-text">The existing application-kit design illustrates a teacher setting up a classroom. This is not the static Website installation flow.</p>
  <ol class="ocskit-flow">
    <li style="--c: var(--k-cyan)"><em>Install</em><b>Runs one script</b><span>A setup page opens in their browser and walks them through the rest.</span></li>
    <li style="--c: var(--k-education)"><em>Setup</em><b>Answers a few questions</b><span>Picks the Education kit, types the school name and passwords. Optionally adds an AI key for the tutor and grading. Blank passwords are generated for them.</span></li>
    <li style="--c: var(--k-amber)"><em>A few minutes</em><b>Waits a few minutes</b><span>The installer checks the computer, downloads release v0.2.0, and sets up and starts the site and both backends.</span></li>
    <li style="--c: var(--k-ok)"><em>Day one</em><b>Logs in</b><span>A done page shows the site address and the accounts. The teacher logs in as Admin and students sign up as Students. Lessons, code runner, grading, and hall pass are ready.</span></li>
    <li style="--c: var(--k-rose)"><em>Any time</em><b>Changes their mind later</b><span>Features switch on or off from the dashboard without reinstalling, and nothing is lost.</span></li>
  </ol>
</div>

<div class="ocs__card ocskit-sec--blue" id="future">
  <div class="ocskit-head"><span class="ocskit-num">07</span><div><span class="ocskit-label">What comes next</span><h3 class="ocs__section-title">Future</h3></div></div>
  <div class="ocskit-grid ocskit-grid--3">
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-accent)"><span class="ocskit-pill ocskit-pill--now">In progress</span><b class="ocskit-h">Finish Events</b><p>Admin screen, scrolling ticker, events page, photo gallery, scheduled before and after posts.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-amber)"><span class="ocskit-pill ocskit-pill--now">In progress</span><b class="ocskit-h">A default UI for every kit</b><p>Give the Education and Business kits their own default UI.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-education)"><span class="ocskit-pill">Planned</span><b class="ocskit-h">Production hosting</b><p>Add EC2, RDS, S3, backups, and restore procedures for production.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-cyan)"><span class="ocskit-pill">Planned</span><b class="ocskit-h">OCS Email</b><p>Add OCS Email to Extended Services.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-ok)"><span class="ocskit-pill">Planned</span><b class="ocskit-h">OCS becomes one flavor of the kit</b><p>Move the current OCS Pages, Flask, and Spring repos onto the kits.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-rose)"><span class="ocskit-pill">Planned</span><b class="ocskit-h">First customer</b><p>Deliver the Education kit to its first customer.</p></div>
  </div>

  <h4 class="ocskit-sub">Next up: Flask only, or Flask + Spring</h4>
  <p class="ocskit-text">For application features, <code>spring</code> in <code>_config.yml</code> selects Flask-only or Flask-and-Spring behavior in the supported login and profile paths (<a href="https://github.com/Open-Coding-Society/pages/pull/1844">pages #1844</a>). The site selects <code>FlaskSession</code> or <code>SpringSession</code> once. Other features still need their own dependency checks. This setting alone does not create the static Website product; the application kit's adoption remains work to do.</p>
  <div class="ocskit-compare">
    <div class="ocskit-option" style="--c: var(--k-cyan)">
      <header><code>spring: false</code><b class="ocskit-h">Flask only</b></header>
      <p>Single login. Login, navbar and Profile use <code>FlaskSession</code> and <code>FlaskProfile</code> and never call Spring. Spring-only parts like Face ID are left out.</p>
      <div class="ocskit-containers"><span>flask</span><span>socket</span><span>flask_runner</span><span class="off">spring</span><span class="off">spring_runner</span></div>
      <span class="ocskit-label">Flask-only application option · Business candidate</span>
    </div>
    <div class="ocskit-option ocskit-option--chosen">
      <header><code>spring: true</code><b class="ocskit-h">Flask + Spring</b></header>
      <p>Dual login. <code>SpringSession</code> extends <code>FlaskSession</code>: it does every Flask step, then adds Spring's. A Spring failure never undoes the Flask account.</p>
      <div class="ocskit-containers"><span>flask</span><span>socket</span><span>flask_runner</span><span>spring</span><span>spring_runner</span></div>
      <span class="ocskit-label">Flask + Spring application option · Education or Business as needed</span>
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
    <div class="ocskit-step ocskit-step--todo"><span class="num">Step 1</span><b class="ocskit-h">Bring in upstream login and profile</b><span class="ocskit-pill ocskit-pill--need">Not started</span><p>Include <code>_projects/systems/login</code> and <code>profile</code> in the application derivative's construction selection to replace the kit's older copies.</p></div>
    <div class="ocskit-step ocskit-step--todo"><span class="num">Step 2</span><b class="ocskit-h">Tag each feature with its backends</b><span class="ocskit-pill ocskit-pill--need">Not started</span><p>Add a <code>backends</code> field to <code>catalog.json</code>. <code>spring</code> is on when any feature that is on needs it. Open question: Business has calendar, which uses Spring.</p></div>
    <div class="ocskit-step ocskit-step--todo"><span class="num">Step 3</span><b class="ocskit-h">Write <code>spring</code> from the kit</b><span class="ocskit-pill ocskit-pill--need">Not started</span><p><code>apply_kit.py</code> writes it into the build. <code>config.js</code> is kit-owned, so its <code>springEnabled</code> line is added by hand once.</p></div>
    <div class="ocskit-step ocskit-step--todo"><span class="num">Step 4</span><b class="ocskit-h">Menu and home page follow</b><span class="ocskit-pill ocskit-pill--need">Not started</span><p>Spring-only features count as off, so their menu links hide; home page sections get the same check.</p></div>
    <div class="ocskit-step ocskit-step--todo"><span class="num">Step 5</span><b class="ocskit-h">Install only what's needed</b><span class="ocskit-pill ocskit-pill--need">Not started</span><p>The installer skips the <code>spring</code> and <code>spring_runner</code> containers when <code>spring</code> is false.</p></div>
    <div class="ocskit-step ocskit-step--part"><span class="num">Step 6</span><b class="ocskit-h">Close the gaps upstream</b><span class="ocskit-pill ocskit-pill--part">Known gaps</span><p><code>/signup</code>, <code>/guestlogin</code>, <code>/dm</code> and the student calendar still call Spring with <code>spring: false</code>. Fix upstream, then <code>update</code>.</p></div>
  </div>
  <div class="ocskit-step" style="margin-top: 1rem"><span class="num">Step 7</span><b class="ocskit-h">Construct derivative repositories</b><span class="ocskit-pill ocskit-pill--later">Proposed</span><p>When Pages changes, an asynchronous construction workflow selects and tests affected derivatives, then commits updates to those repositories. Organizations manage their own separate copies.</p></div>
</div>

<div class="ocs__card ocskit-sec--rose" id="considerations">
  <div class="ocskit-head"><span class="ocskit-num">08</span><div><span class="ocskit-label">Watch outs</span><h3 class="ocs__section-title">Considerations</h3></div></div>
  <div class="ocskit-grid ocskit-grid--3">
    <div class="ocskit-rule ocskit-rule--watch"><div><b>Privacy</b><br>Grading, hall pass, and chat handle real student data.</div></div>
    <div class="ocskit-rule ocskit-rule--watch"><div><b>Self hosting</b><br>The existing application-kit design uses Docker; the static Website product should not require it.</div></div>
    <div class="ocskit-rule ocskit-rule--watch"><div><b>Staying in sync</b><br>Pages actions update derivatives; each organization separately manages its own upstream connection and decides when to pull updates.</div></div>
  </div>

  <h4 class="ocskit-sub">Proposed asynchronous derivative updates</h4>
  <p class="ocskit-text">A change merged into <a href="https://github.com/Open-Coding-Society/pages">Open-Coding-Society/pages</a> should trigger a separate workflow, without waiting for the site deployment. A construction tool selects and prepares each affected derivative's source, then builds and checks it with Jekyll. This workflow is planned, not running today.</p>
  <ol class="ocskit-flow">
    <li style="--c: var(--k-cyan)"><em>Pages updated</em><b>Trigger</b><span>Record the upstream revision and start asynchronous construction for affected products.</span></li>
    <li style="--c: var(--k-accent)"><em>Per derivative</em><b>Construct</b><span>Use the product's selection and dependencies to assemble its source tree, separate from organization repositories.</span></li>
    <li style="--c: var(--k-education)"><em>Before publishing</em><b>Check</b><span>Build with Jekyll, run product tests and scrub checks, and stop that derivative if checks fail.</span></li>
    <li style="--c: var(--k-amber)"><em>Changed output</em><b>Commit</b><span>Commit checked changes to the affected derivative repository. Skip unchanged output and report failures for retry.</span></li>
    <li style="--c: var(--k-ok)"><em>After commit</em><b>Publish</b><span>The derivative's own workflow can build and deploy it.</span></li>
  </ol>
  <p class="ocskit-note">The organization separately establishes an upstream to its chosen derivative and decides when and how to pull changes. See Organization Setup below.</p>
  <div class="ocskit-grid ocskit-grid--2" style="margin-top: 1rem">
    <div class="ocskit-rule"><div>Organization branding, content, and settings live in the organization's repository, outside the construction workflow.</div></div>
    <div class="ocskit-rule"><div>Record source revision and check results; prevent older concurrent runs from replacing newer updates.</div></div>
    <div class="ocskit-rule ocskit-rule--watch"><div>Scrub checks and review reduce risk but do not guarantee removal of sensitive or school-specific content.</div></div>
    <div class="ocskit-rule ocskit-rule--watch"><div>A failure in one derivative must be visible and must not silently prevent the others from updating.</div></div>
  </div>
</div>

<div class="ocs__card ocskit-sec--violet" id="how-its-built">
  <div class="ocskit-head"><span class="ocskit-num">09</span><div><span class="ocskit-label">Architecture</span><h3 class="ocs__section-title">How It's Built</h3></div></div>
  <p class="ocskit-text">The existing application-kit design uses a Jekyll website and Flask and Spring services. The proposed products select from shared sources instead: Website is static, Business uses Flask and any needed Spring services, and Education uses both. Pages actions bring checked shared fixes into derivatives.</p>
  <div class="ocskit-grid ocskit-grid--4">
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-cyan)"><b class="ocskit-h">Website</b><p>Shared Jekyll foundation; each derivative selects and builds the pages and features it needs.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-ok)"><b class="ocskit-h">Flask backend</b><p>Python API: logins, sections, AI chat proxy, code runner, social. Repo: <code>OCS-Kit-Flask</code>.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-education)"><b class="ocskit-h">Spring backend</b><p>Java API: people, groups, assignments, calendar, hall pass. Repo: <code>OCS-Kit-Spring</code>.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-amber)"><b class="ocskit-h">Organization setup</b><p>Proposed installer personalizes a chosen template, including branding and SEO settings. Application services are configured only when needed.</p></div>
  </div>

  <h4 class="ocskit-sub">A running kit</h4>
  <p class="ocskit-text">The diagram shows the existing application-kit deployment, not the static Website product. The website is static files on GitHub Pages; application pages call services running in Docker. In this design, student code is sent to separate runner containers with no internet access and resource limits.</p>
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
  <p class="ocskit-text">Pages is the shared source for the proposed Website, Business, and Education repositories. Each Pages update should trigger the appropriate asynchronous construction actions; there is no scheduled scan. The proposed tool selects source files, checks them, and commits changes to each affected derivative. Its Jekyll build validates the selected source; rendered <code>_site</code> alone is not a source repository.</p>
  <p class="ocskit-note">The existing application-kit installer and backend repositories have their own release history. How backend changes trigger corresponding updates remains to be designed.</p>
  <p class="ocskit-note">The existing application installer uses <code>./install.sh</code> and a pinned release of the website and backends. The proposed static Website product does not require that backend installation.</p>
</div>

<div class="ocs__card ocskit-sec--cyan" id="versioning">
  <div class="ocskit-head"><span class="ocskit-num">10</span><div><span class="ocskit-label">Releases</span><h3 class="ocs__section-title">Versioning and Packaging</h3></div></div>
  <p class="ocskit-text">The proposed derivative workflow records the Pages revision and commits checked updates asynchronously after each change. Website, Business, and Education can each have their own repository and release history; backend versioning and automation permissions still need design.</p>
  <h4 class="ocskit-sub">Proposed change-to-release flow</h4>
  <ol class="ocskit-flow">
    <li style="--c: var(--k-cyan)"><b>Change</b><span>A Pages update starts construction for affected products.</span></li>
    <li style="--c: var(--k-education)"><b>Check</b><span>Construct source, build with Jekyll, and check each derivative.</span></li>
    <li style="--c: var(--k-amber)"><b>Commit</b><span>Commit checked changes to each affected derivative repository.</span></li>
    <li style="--c: var(--k-ok)"><b>Publish</b><span>The derivative's workflow can build and deploy after the update.</span></li>
  </ol>
</div>

<div class="ocs__card ocskit-sec--green" id="install">
  <div class="ocskit-head"><span class="ocskit-num">11</span><div><span class="ocskit-label">Getting started</span><h3 class="ocs__section-title">Organization Setup and SEO</h3></div></div>
  <p class="ocskit-text">Proposed: an installer personalizes a selected Website, Business, or Education template for its owner. This is separate from the automatic construction of shared derivative repositories. The existing <a href="https://github.com/Open-Coding-Society/OCS-Kit-Vanilla">application installer repository</a> has its own history; a replacement or reuse strategy is not yet decided.</p>
  <ol class="ocskit-flow">
    <li style="--c: var(--k-cyan)"><em>11.1</em><b>Choose a template</b><span>Select Website, Business, or Education and prepare the owner's repository from the chosen derivative. For example, the Website template could become <code>github.com/jm1021/website</code> for a portfolio or <code>github.com/abcorp/website</code> for a business site. These are example repository addresses, not published site URLs.</span></li>
    <li style="--c: var(--k-education)"><em>11.2</em><b>Develop Config and Venv</b><span>Prepare the selected template's development configuration, Python virtual environment, and required build tools. Complete and exit development setup before running the organization script.</span></li>
    <li style="--c: var(--k-amber)"><em>11.3</em><b>Run Organization Script</b><span>Enter the name, description, logo, social image, contact details, homepage content, and GitHub Pages address or custom domain. Preview changes to <code>_config.yml</code> and other site files, including SEO and indexing settings, and confirm before replacing existing content.</span></li>
    <li style="--c: var(--k-accent)"><em>11.4</em><b>Connect upstream</b><span>The owner establishes and manages a way to pull updates from the chosen derivative, outside the construction workflow. Template-created repositories may not share Git history, so a compatible update method must be designed and tested.</span></li>
    <li style="--c: var(--k-ok)"><em>11.5</em><b>Build and launch</b><span>Build and review the site and SEO warnings. Website needs no backend; Business and Education configure only their selected services. A custom domain also requires DNS and GitHub Pages setup.</span></li>
  </ol>
  <p class="ocskit-note">The setup flow and SEO checks are planned, not implemented. Credentials for application services must stay out of public site files and repositories.</p>
  <h4 class="ocskit-sub">Templates and upstreams</h4>
  <div class="ocskit-grid ocskit-grid--3">
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-rose)"><b class="ocskit-h">Upstream</b><p>The Open Coding Society repos (pages, flask, spring). Proposed Pages actions construct affected website derivatives after changes.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-cyan)"><b class="ocskit-h">Derivatives</b><p>Website, Business, and Education source repositories are constructed from reviewed selections.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-ok)"><b class="ocskit-h">Organization copy</b><p>The owner creates a separate repository from a template, customizes it, and manages its upstream connection and updates.</p></div>
  </div>
</div>

<div class="ocs__card ocskit-sec--amber" id="default-ui">
  <div class="ocskit-head"><span class="ocskit-num">12</span><div><span class="ocskit-label">Look and feel</span><h3 class="ocs__section-title">A Default UI for Every Kit</h3></div></div>
  <p class="ocskit-text">A kit should look finished the moment it is installed. Rishab and Shayan are building the default UIs with Samarth.</p>
  <div class="ocskit-grid ocskit-grid--3">
    <div class="ocskit-kit ocskit-kit--vanilla"><span class="ocskit-label">Website</span><b class="ocskit-h">Static personal or organization site</b><span class="ocskit-pill ocskit-pill--part">Portfolio exists; planned retirement after migration</span></div>
    <div class="ocskit-kit ocskit-kit--education"><span class="ocskit-label">Education</span><b class="ocskit-h">A customer-facing Education UI</b><span class="ocskit-pill ocskit-pill--need">Needs UI</span></div>
    <div class="ocskit-kit ocskit-kit--business"><span class="ocskit-label">Business</span><b class="ocskit-h">Portfolio today; business has its own distinct pattern</b><span class="ocskit-pill ocskit-pill--need">Needs UI</span></div>
  </div>
</div>

<div class="ocs__card ocskit-sec--blue" id="progress">
  <div class="ocskit-head"><span class="ocskit-num">13</span><div><span class="ocskit-label">Status</span><h3 class="ocs__section-title">Where the Project Stands</h3></div></div>
  <p class="ocskit-text">Pages is the development platform; the separate, automatically updated Website, Business, and Education templates are the next goal, not finished products.</p>
  <div class="ocskit-grid ocskit-grid--4">
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-ok)"><span class="ocskit-pill ocskit-pill--done">Existing</span><b class="ocskit-h">Shared foundation</b><p>Pages, the hand-built Portfolio site, and the earlier application kit provide starting points.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-cyan)"><span class="ocskit-pill ocskit-pill--part">Started</span><b class="ocskit-h">Construction plan</b><p>The Website planning script lists candidate sources and unresolved decisions; it does not build a site.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-amber)"><span class="ocskit-pill ocskit-pill--need">Next</span><b class="ocskit-h">Website derivative</b><p>Select and test static dependencies, create the source constructor, and prepare branding and SEO defaults.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-education)"><span class="ocskit-pill ocskit-pill--need">Planned</span><b class="ocskit-h">Updates &amp; applications</b><p>Automate checked updates and validate Business and Education with their selected services.</p></div>
  </div>
  <p class="ocskit-note">The earlier application-kit work is documented in its <a href="https://github.com/Open-Coding-Society/OCS-Kit-Pages/issues/1">original plan</a>; its status is separate from the proposed derivatives.</p>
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
    <li class="today"><time>Now</time><span>Derivative strategy, SEO guide, and read-only Website plan</span></li>
    <li><time>Next</time><span>Construct and verify Website; design automated updates</span></li>
  </ol>
</div>

<div class="ocs__card ocskit-sec--cyan" id="business-comparison">
  <div class="ocskit-head"><span class="ocskit-num">15</span><div><span class="ocskit-label">Consulting roadmap</span><h3 class="ocs__section-title">From Website to Independent Application</h3></div></div>
  <div class="ocskit-grid ocskit-grid--4">
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-ok)"><span class="ocskit-label">01 · Weeks 1–4</span><b class="ocskit-h">Build a Website</b><p>Students and the customer develop a static site.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-amber)"><span class="ocskit-label">02 · Decision</span><b class="ocskit-h">Stop or continue</b><p>Finish with Website, or choose Business or Education features.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-cyan)"><span class="ocskit-label">03 · Weeks 5–16</span><b class="ocskit-h">Build full stack</b><p>Students gain full-stack experience; the organization gains enterprise application assets.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-education)"><span class="ocskit-label">04 · Handoff</span><b class="ocskit-h">Operate independently</b><p>Own your code and accounts; seek student or intern help when needed.</p></div>
  </div>
  <div class="ocskit-matrix">
    <table>
      <thead><tr><th>Comparison</th><th>OCS <strong>(planned)</strong></th><th><a href="https://www.squarespace.com/pricing">Squarespace</a></th><th><a href="https://wordpress.com/pricing/">WordPress.com</a></th></tr></thead>
      <tbody>
        <tr><td>Starting point</td><td>$0 frontend; eligible static hosting can be free. Optional domain: ~$10/year example.</td><td>Basic: $19/month annually or $25 monthly.</td><td>Free plan; paid plans vary.</td></tr>
        <tr><td>Full stack</td><td>Choose and pay for hosting such as <a href="https://aws.amazon.com/ec2/pricing/">EC2</a>, data, and services.</td><td>Higher plans or integrations; a custom backend needs separate hosting.</td><td>Paid plans, plugins, or separate services; costs vary.</td></tr>
        <tr><td>Free consulting</td><td>Up to 16 weeks/year; renewal can support new student challenges in relational data, ML, analytics, or AI.</td><td>Arrange development separately.</td><td>Arrange development separately.</td></tr>
        <tr><td>Maintenance</td><td>Intern consulting: ~$25/hour example; a renewing pool of young developers.</td><td>Platform support; arrange custom work separately.</td><td>Plan-based support; arrange custom work separately.</td></tr>
      </tbody>
    </table>
  </div>
  <p class="ocskit-note">OCS consulting and renewal depend on educational value, approval, and capacity; intern rates are estimates. Domain and hosting prices vary. USD prices are as of December 5, 2026. <a href="https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits">GitHub Pages restrictions</a> exclude commercial transactions and SaaS. <a href="{{ '/capstone/ocs-in-a-kit/business-path/' | relative_url }}">See the detailed process and comparison</a>.</p>
  <p class="ocskit-note">Explore the <a href="{{ '/capstone/ocs-in-a-kit/business-path/' | relative_url }}#the-16-week-path">16-week path</a>, <a href="{{ '/capstone/ocs-in-a-kit/business-path/' | relative_url }}#what-does-the-complete-service-cost">costs</a>, and <a href="{{ '/capstone/ocs-in-a-kit/business-path/' | relative_url }}#what-does-it-mean-to-be-independent">independence and support</a>.</p>
</div>

<div class="ocs__card ocskit-sec--green" id="customer-journey">
  <div class="ocskit-head"><span class="ocskit-num">16</span><div><span class="ocskit-label">Business customers</span><h3 class="ocs__section-title">From Incubation to Independence</h3></div></div>
  <p class="ocskit-text">Current participating organizations are in free incubation. The path forward depends on each organization's goals, readiness, and agreement; a full-stack application is optional.</p>
  <div class="ocskit-grid ocskit-grid--4">
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-ok)"><span class="ocskit-label">01 · Today</span><b class="ocskit-h">Free incubation</b><p>Explore an idea and prototype with students; define an achievable scope.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-cyan)"><span class="ocskit-label">02 · Partnership</span><b class="ocskit-h">Build together</b><p>Start with four weeks on a website; optionally continue 12 weeks on Business or Education features.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-amber)"><span class="ocskit-label">03 · Self-reliance</span><b class="ocskit-h">Own the website</b><p>After the website phase, manage your repository, content, and deployment. An optional custom domain is a typical first cost.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-education)"><span class="ocskit-label">04 · If needed</span><b class="ocskit-h">Operate services</b><p>Add backend hosting, data storage, backups, and support with providers you choose.</p></div>
  </div>
  <p class="ocskit-note">Open source supports portability, but changing providers still takes work. Domain, hosting, data services, security, and support costs vary; operations and ongoing assistance require an explicit agreement.</p>
</div>

{% include ocs_kanban_board.html url="https://github.com/orgs/CSA-Admin-OCS/projects/17" title="OCS in a Kit Kanban Board" %}

<div class="ocs__capstone-footer">
  <div class="ocs__team"><span class="ocs__team-label">Project Team</span><span class="ocs__team-name">{{ data.Team | join: ", " }}</span></div>
  <div class="ocs__status">In Development</div>
</div>
</div>

<!-- markdownlint-restore -->
