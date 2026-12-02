---
microblog: true
toc: false
layout: post
title: OCS-in-a-Kit Capstone
description: Turning Open Coding Society's classroom platform into a school-neutral, installable kit.
permalink: /capstone/ocs-in-a-kit/
sticky_rank: 1
year: "2026-2027"
capstone_project:
  course: CSA
  school_year: "2026-2027"
  title: "OCS-in-a-Kit"
  image: "/images/OCS-Kit-Capstone.png"
  description: "Open Coding Society built a full classroom platform with lessons, a code runner, grading, chat, and hall passes, but it was wired to one school, with names, logins, and settings hard coded in. OCS-in-a-Kit turns that into a product any school or organization can run on its own. An admin picks a kit, answers a few questions, and gets a working copy with no coding required. Vanilla is a basic site with accounts and a blog. Education adds a full CS classroom: lessons, code runner, assignments, grading, an AI tutor, and hall pass. Business drops the classroom features for chat, calendar, and an AI chatbot aimed at organizations. Every kit bundles the same three codebases, a Portfolio frontend plus Flask and Spring backends, and admins can turn individual features on or off later without reinstalling."
  team: "Shayan, Dhyan, Darshan, Jim"
---

{% assign data = site.data.ocs_in_a_kit_infograph %}
<div class="ocs__container ocskit-capstone">

<header class="ocskit-hero" id="top">
<span class="ocskit-badge">Design-Based Research Capstone</span>
<span class="ocskit-label">OCS-in-a-Kit · v0.2.0 · CSA 2026-2027</span>
<h1>{{ data.Title }}</h1>
<p class="ocskit-lede">Open Coding Society's classroom platform, packaged so any school or organization can run their own copy.</p>
<div class="ocskit-stats">
<div class="ocskit-stat" style="--c: var(--k-cyan)"><b>3</b><span>kits: Vanilla, Education, Business</span></div>
<div class="ocskit-stat" style="--c: var(--k-violet)"><b>16</b><span>features, switched on or off by an Admin</span></div>
<div class="ocskit-stat" style="--c: var(--k-amber)"><b>4</b><span>repositories: website, Flask, Spring, installer</span></div>
<div class="ocskit-stat" style="--c: var(--k-ok)"><b>1</b><span>command to install everything</span></div>
</div>
<nav class="ocskit-jump" aria-label="Sections">
<a href="#stages" style="--c: var(--k-accent)">Five Stages</a>
<a href="#problem" style="--c: var(--k-rose)">The Problem</a>
<a href="#who" style="--c: var(--k-education)">Who It's For</a>
<a href="#features" style="--c: var(--k-cyan)">What You Get</a>
<a href="#compare" style="--c: var(--k-ok)">Compare Kits</a>
<a href="#walkthrough" style="--c: var(--k-amber)">Example</a>
<a href="#future" style="--c: var(--k-accent)">Future</a>
<a href="#considerations" style="--c: var(--k-rose)">Considerations</a>
<a href="#how-its-built" style="--c: var(--k-education)">How It's Built</a>
<a href="#versioning" style="--c: var(--k-cyan)">Versioning</a>
<a href="#install" style="--c: var(--k-ok)">install.sh</a>
<a href="#default-ui" style="--c: var(--k-amber)">Default UIs</a>
<a href="#progress" style="--c: var(--k-accent)">Progress</a>
<a href="#timeline" style="--c: var(--k-education)">Timeline</a>
</nav>
</header>

<div class="ocs__card ocskit-sec--blue" id="stages">
  <div class="ocskit-head"><span class="ocskit-num">01</span><div><span class="ocskit-label">Roadmap</span><h3 class="ocs__section-title">Start With an Idea. Build a Solution. Grow As You Need.</h3></div></div>
  <p class="ocskit-text">An open, customizable foundation for building websites, applications, and digital services. Each stage builds on the one before.</p>
  <ol class="ocskit-flow">
    <li style="--c: var(--k-cyan)"><em>Explore and learn</em><b>Prototype</b><span>GitHub Pages and Jekyll, OCS GameEngine, Flask for data, grammar-based UI, login and signup, profiles and roles, AI services</span><span><b>Next:</b> Events (in progress), scheduled before and after posts, doc converter, topics and tags for posts</span><span class="ocskit-pill ocskit-pill--done">Mostly built</span></li>
    <li style="--c: var(--k-education)"><em>Go live with confidence</em><b>Production</b><span>AWS RDS and S3, backup and recovery, email (SES), Spring Boot services</span><span><b>Next:</b> Spring and Docker hosting exist; RDS, S3, backups, restore and SES email are next</span><span class="ocskit-pill ocskit-pill--part">Partly built</span></li>
    <li style="--c: var(--k-accent)"><em>Add what you need</em><b>Extended Services</b><span>OCS Chat, OCS Calendar, OCS Email</span><span><b>Next:</b> Chat (Flask) and calendar (Spring) are in the kits; OCS Email is missing</span><span class="ocskit-pill ocskit-pill--part">In progress</span></li>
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
      <p><strong>OCS-in-a-Kit</strong> turns that into a product. Pick what you want, answer a few questions, and get your own working copy. No coding required.</p>
      <div class="ocskit-stack">
        <div class="ocskit-rule"><div>The school-specific parts are taken out and the features are grouped into kits.</div></div>
        <div class="ocskit-rule"><div>An installer sets the whole thing up on the school's own server.</div></div>
        <div class="ocskit-rule"><div>An Admin can switch kits or features later without reinstalling.</div></div>
      </div>
    </div>
  </div>
</div>

<div class="ocs__card ocskit-sec--violet" id="who">
  <div class="ocskit-head"><span class="ocskit-num">03</span><div><span class="ocskit-label">Three kits, one codebase</span><h3 class="ocs__section-title">Who It's For</h3></div></div>
  <div class="ocskit-grid ocskit-grid--3">
    <div class="ocskit-kit ocskit-kit--vanilla">
      <span class="ocskit-label">Kit</span><b class="ocskit-h">Vanilla</b>
      <p>Anyone who wants a basic Jekyll site they can build on: login, profiles, a blog, and events. Runs on GitHub Pages and Flask only. Add features later.</p>
      <div class="ocskit-roles"><span>Admin</span><span>Editor</span><span>User</span></div>
      <div class="ocskit-meter" style="--fill: 6%"><span>1 of 16 features on at the start</span><i></i></div>
    </div>
    <div class="ocskit-kit ocskit-kit--education">
      <span class="ocskit-label">Kit</span><b class="ocskit-h">Education</b>
      <p>A teacher or school running a CS classroom: lessons, code runner, assignments, grading, AI tutor, hall pass.</p>
      <div class="ocskit-roles"><span>Admin</span><span>Teacher</span><span>Student</span></div>
      <div class="ocskit-meter" style="--fill: 75%"><span>12 of 16 features on at the start</span><i></i></div>
    </div>
    <div class="ocskit-kit ocskit-kit--business">
      <span class="ocskit-label">Kit</span><b class="ocskit-h">Business</b>
      <p>A company serving its own members. No classroom features, just chat and posts, calendar, AI chatbot, analytics, profiles.</p>
      <div class="ocskit-roles"><span>Admin</span><span>Manager</span><span>Member</span></div>
      <div class="ocskit-meter" style="--fill: 38%"><span>6 of 16 features on at the start</span><i></i></div>
    </div>
  </div>
  <p class="ocskit-note">A kit is a preset: which features start switched on, and what the three roles are called. Every kit is built from the same code, so a fix made once reaches all three.</p>
</div>

<div class="ocs__card ocskit-sec--cyan" id="features">
  <div class="ocskit-head"><span class="ocskit-num">04</span><div><span class="ocskit-label">Features</span><h3 class="ocs__section-title">What You Get</h3></div></div>
  <p class="ocskit-text">Every kit starts with the same core (login, accounts, blog) and adds from there.</p>
  <div class="ocskit-grid ocskit-grid--3">
    <div class="ocskit-card" style="--c: var(--k-cyan)"><span class="ocskit-ico">&lt;/&gt;</span><b class="ocskit-h">Lessons &amp; code runner</b><p>Students run Python/JS/Java in the browser.</p></div>
    <div class="ocskit-card" style="--c: var(--k-rose)"><span class="ocskit-ico">A+</span><b class="ocskit-h">Assignments &amp; grading</b><p>Submissions, grades, quizzes, AI feedback.</p></div>
    <div class="ocskit-card" style="--c: var(--k-education)"><span class="ocskit-ico">AI</span><b class="ocskit-h">AI chatbot &amp; tutor</b><p>Keys stay on the server.</p></div>
    <div class="ocskit-card" style="--c: var(--k-amber)"><span class="ocskit-ico">&#9654;</span><b class="ocskit-h">Games</b><p>A built-in game engine, leaderboards, multiplayer.</p></div>
    <div class="ocskit-card" style="--c: var(--k-accent)"><span class="ocskit-ico">#</span><b class="ocskit-h">Chat, calendar, hall pass</b><p>The day-to-day classroom tools.</p></div>
    <div class="ocskit-card" style="--c: var(--k-ok)"><span class="ocskit-ico">+</span><b class="ocskit-h">Extras</b><p>Finance simulation, resumes, face login, more.</p></div>
  </div>

  <h4 class="ocskit-sub">Turn any feature on or off. No reinstall needed.</h4>
  <p class="ocskit-text">Every feature is listed once, in <code>kits/catalog.json</code>. Each backend works out which features are on: it starts from the kit, then applies any switches an Admin flipped in the dashboard. When a feature is off, its backend routes answer 404 and the website hides its links. Hiding links is for convenience. The real protection is the backend refusing the request.</p>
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
  <p class="ocskit-note"><b>Four places to change features, from slowest to fastest:</b></p>
  <div class="ocskit-grid ocskit-grid--4" style="margin-top: 0.8rem">
    <div class="ocskit-card" style="--c: var(--k-cyan)"><b class="ocskit-h">Installer</b><p>Pick a kit and tick features while installing.</p></div>
    <div class="ocskit-card" style="--c: var(--k-education)"><b class="ocskit-h">Backend <code>.env</code></b><p><code>KIT=education</code>, <code>FEATURES=+finance-sim</code>. Applies on restart.</p></div>
    <div class="ocskit-card" style="--c: var(--k-amber)"><b class="ocskit-h">Website <code>_config.yml</code></b><p><code>kit: name:</code> and <code>features:</code>. Applies on the next site build.</p></div>
    <div class="ocskit-card" style="--c: var(--k-ok)"><b class="ocskit-h">Admin dashboard</b><p><b>Admin → Manage features</b>. Applies immediately, no restart.</p></div>
  </div>
</div>

<div class="ocs__card ocskit-sec--green" id="compare">
  <div class="ocskit-head"><span class="ocskit-num">05</span><div><span class="ocskit-label">Feature matrix</span><h3 class="ocs__section-title">Compare the Kits</h3></div></div>
  <p class="ocskit-text">Every feature in one table. "Add-on" means no kit includes it by default, but an admin can turn it on any time.</p>
  <div class="ocskit-matrix">
    <table>
      <thead><tr><th>Feature</th><th class="dot v">Vanilla</th><th class="dot e">Education</th><th class="dot b">Business</th></tr></thead>
      <tbody>
        <tr><td>Login, accounts, blog<span class="ocskit-tag">core</span></td><td class="dot v"><b aria-label="on">●</b></td><td class="dot e"><b aria-label="on">●</b></td><td class="dot b"><b aria-label="on">●</b></td></tr>
        <tr><td>Lessons<span class="ocskit-tag">education</span></td><td class="dot v"><span aria-label="off">·</span></td><td class="dot e"><b aria-label="on">●</b></td><td class="dot b"><span aria-label="off">·</span></td></tr>
        <tr><td>Code runner<span class="ocskit-tag">general</span></td><td class="dot v"><span aria-label="off">·</span></td><td class="dot e"><b aria-label="on">●</b></td><td class="dot b"><span aria-label="off">·</span></td></tr>
        <tr><td>Assignments &amp; grading<span class="ocskit-tag">education</span></td><td class="dot v"><span aria-label="off">·</span></td><td class="dot e"><b aria-label="on">●</b></td><td class="dot b"><span aria-label="off">·</span></td></tr>
        <tr><td>AI grading<span class="ocskit-tag">education</span></td><td class="dot v"><span aria-label="off">·</span></td><td class="dot e"><b aria-label="on">●</b></td><td class="dot b"><span aria-label="off">·</span></td></tr>
        <tr><td>Hall pass<span class="ocskit-tag">education</span></td><td class="dot v"><span aria-label="off">·</span></td><td class="dot e"><b aria-label="on">●</b></td><td class="dot b"><span aria-label="off">·</span></td></tr>
        <tr><td>Game engine<span class="ocskit-tag">general</span></td><td class="dot v"><span aria-label="off">·</span></td><td class="dot e"><b aria-label="on">●</b></td><td class="dot b"><span aria-label="off">·</span></td></tr>
        <tr><td>AI chatbot<span class="ocskit-tag">general</span></td><td class="dot v"><span aria-label="off">·</span></td><td class="dot e"><b aria-label="on">●</b></td><td class="dot b"><b aria-label="on">●</b></td></tr>
        <tr><td>Chat &amp; posts<span class="ocskit-tag">general</span></td><td class="dot v"><span aria-label="off">·</span></td><td class="dot e"><b aria-label="on">●</b></td><td class="dot b"><b aria-label="on">●</b></td></tr>
        <tr><td>Calendar<span class="ocskit-tag">general</span></td><td class="dot v"><span aria-label="off">·</span></td><td class="dot e"><b aria-label="on">●</b></td><td class="dot b"><b aria-label="on">●</b></td></tr>
        <tr><td>Analytics<span class="ocskit-tag">general</span></td><td class="dot v"><span aria-label="off">·</span></td><td class="dot e"><b aria-label="on">●</b></td><td class="dot b"><b aria-label="on">●</b></td></tr>
        <tr><td>Resumes &amp; profiles<span class="ocskit-tag">general</span></td><td class="dot v"><span aria-label="off">·</span></td><td class="dot e"><b aria-label="on">●</b></td><td class="dot b"><b aria-label="on">●</b></td></tr>
        <tr><td>Finance simulation<span class="ocskit-tag">general</span></td><td class="dot v"><span class="ocskit-addon">add-on</span></td><td class="dot e"><span class="ocskit-addon">add-on</span></td><td class="dot b"><span class="ocskit-addon">add-on</span></td></tr>
        <tr><td>Kasm workspaces<span class="ocskit-tag">general</span></td><td class="dot v"><span class="ocskit-addon">add-on</span></td><td class="dot e"><span class="ocskit-addon">add-on</span></td><td class="dot b"><span class="ocskit-addon">add-on</span></td></tr>
        <tr><td>Face login<span class="ocskit-tag">general</span></td><td class="dot v"><span class="ocskit-addon">add-on</span></td><td class="dot e"><span class="ocskit-addon">add-on</span></td><td class="dot b"><span class="ocskit-addon">add-on</span></td></tr>
        <tr><td>Demo examples<span class="ocskit-tag">general</span></td><td class="dot v"><span class="ocskit-addon">add-on</span></td><td class="dot e"><span class="ocskit-addon">add-on</span></td><td class="dot b"><span class="ocskit-addon">add-on</span></td></tr>
        <tr><td><strong>Roles</strong></td><td class="dot v roles"><span class="ocskit-role">Admin</span><span class="ocskit-role">Editor</span><span class="ocskit-role">User</span></td><td class="dot e roles"><span class="ocskit-role">Admin</span><span class="ocskit-role">Teacher</span><span class="ocskit-role">Student</span></td><td class="dot b roles"><span class="ocskit-role">Admin</span><span class="ocskit-role">Manager</span><span class="ocskit-role">Member</span></td></tr>
      </tbody>
    </table>
  </div>
  <p class="ocskit-note">● on when the kit starts. Only the Admin can turn features on or off. The other roles can use whatever is switched on.</p>
</div>

<div class="ocs__card ocskit-sec--amber" id="walkthrough">
  <div class="ocskit-head"><span class="ocskit-num">06</span><div><span class="ocskit-label">A walkthrough</span><h3 class="ocs__section-title">Example: A Teacher Sets Up a Classroom</h3></div></div>
  <p class="ocskit-text">A teacher at a school with no website wants a classroom platform for their CS students.</p>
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
  <p class="ocskit-text">One <code>spring</code> setting in <code>_config.yml</code> decides whether a site uses Flask alone or Flask and Spring (<a href="https://github.com/Open-Coding-Society/pages/pull/1844">pages #1844</a>). Instead of checking <code>if (springEnabled)</code> all over the code, the site picks a class once: <code>FlaskSession</code>, or <code>SpringSession</code>, which extends it. The kit will adopt this. Today the kit always assumes both backends and still has the older login and profile.</p>
  <div class="ocskit-compare">
    <div class="ocskit-option" style="--c: var(--k-cyan)">
      <header><code>spring: false</code><b class="ocskit-h">Flask only</b></header>
      <p>Single login. Login, navbar and Profile use <code>FlaskSession</code> and <code>FlaskProfile</code> and never call Spring. Spring-only parts like Face ID are left out.</p>
      <div class="ocskit-containers"><span>flask</span><span>socket</span><span>flask_runner</span><span class="off">spring</span><span class="off">spring_runner</span></div>
      <span class="ocskit-label">3 containers · likely Vanilla</span>
    </div>
    <div class="ocskit-option ocskit-option--chosen">
      <header><code>spring: true</code><b class="ocskit-h">Flask + Spring</b></header>
      <p>Dual login. <code>SpringSession</code> extends <code>FlaskSession</code>: it does every Flask step, then adds Spring's. A Spring failure never undoes the Flask account.</p>
      <div class="ocskit-containers"><span>flask</span><span>socket</span><span>flask_runner</span><span>spring</span><span>spring_runner</span></div>
      <span class="ocskit-label">5 containers · Education, Business today</span>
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
    <div class="ocskit-step ocskit-step--todo"><span class="num">Step 1</span><b class="ocskit-h">Bring in upstream login and profile</b><span class="ocskit-pill ocskit-pill--need">Not started</span><p>Import <code>_projects/systems/login</code> and <code>profile</code> with the sync tool. They replace the kit's older copies.</p></div>
    <div class="ocskit-step ocskit-step--todo"><span class="num">Step 2</span><b class="ocskit-h">Tag each feature with its backends</b><span class="ocskit-pill ocskit-pill--need">Not started</span><p>Add a <code>backends</code> field to <code>catalog.json</code>. <code>spring</code> is on when any feature that is on needs it. Open question: Business has calendar, which uses Spring.</p></div>
    <div class="ocskit-step ocskit-step--todo"><span class="num">Step 3</span><b class="ocskit-h">Write <code>spring</code> from the kit</b><span class="ocskit-pill ocskit-pill--need">Not started</span><p><code>apply_kit.py</code> writes it into the build. <code>config.js</code> is kit-owned, so its <code>springEnabled</code> line is added by hand once.</p></div>
    <div class="ocskit-step ocskit-step--todo"><span class="num">Step 4</span><b class="ocskit-h">Menu and home page follow</b><span class="ocskit-pill ocskit-pill--need">Not started</span><p>Spring-only features count as off, so their menu links hide; home page sections get the same check.</p></div>
    <div class="ocskit-step ocskit-step--todo"><span class="num">Step 5</span><b class="ocskit-h">Install only what's needed</b><span class="ocskit-pill ocskit-pill--need">Not started</span><p>The installer skips the <code>spring</code> and <code>spring_runner</code> containers when <code>spring</code> is false.</p></div>
    <div class="ocskit-step ocskit-step--part"><span class="num">Step 6</span><b class="ocskit-h">Close the gaps upstream</b><span class="ocskit-pill ocskit-pill--part">Known gaps</span><p><code>/signup</code>, <code>/guestlogin</code>, <code>/dm</code> and the student calendar still call Spring with <code>spring: false</code>. Fix upstream, then <code>update</code>.</p></div>
  </div>
  <div class="ocskit-step" style="margin-top: 1rem"><span class="num">Step 7</span><b class="ocskit-h">Pack each kit into its own repo</b><span class="ocskit-pill ocskit-pill--later">Later</span><p>CI builds each kit with only its features and pushes it to a generated, read-only repo. Development stays in one place.</p></div>
</div>

<div class="ocs__card ocskit-sec--rose" id="considerations">
  <div class="ocskit-head"><span class="ocskit-num">08</span><div><span class="ocskit-label">Watch outs</span><h3 class="ocs__section-title">Considerations</h3></div></div>
  <div class="ocskit-grid ocskit-grid--3">
    <div class="ocskit-rule ocskit-rule--watch"><div><b>Privacy</b><br>Grading, hall pass, and chat handle real student data.</div></div>
    <div class="ocskit-rule ocskit-rule--watch"><div><b>Self hosting</b><br>Needs Docker. Not every admin can run that.</div></div>
    <div class="ocskit-rule ocskit-rule--watch"><div><b>Staying in sync</b><br>OCS's own site keeps changing. The import tool brings updates in behind a scrub check, but someone has to run it.</div></div>
  </div>

  <h4 class="ocskit-sub">Keeping up with upstream pages</h4>
  <p class="ocskit-text">Main development happens in <a href="https://github.com/Open-Coding-Society/pages">Open-Coding-Society/pages</a>, and it moves fast. To keep the kit current without letting school data in, we run the same loop every week: scan, sort, bring things in one feature at a time, review, ship. The scan and the tests are already written as GitHub workflows. They still need to be installed, so today they are run by hand.</p>
  <div class="ocskit-grid ocskit-grid--3" style="margin-bottom: 1rem">
    <div class="ocskit-card"><span class="ocskit-big" style="--c: var(--k-rose)">~830</span><p>commits to upstream <code>pages</code> since the last scan (as of Nov 20)</p></div>
    <div class="ocskit-card"><span class="ocskit-big" style="--c: var(--k-amber)">Oct 26</span><p>date of the last scan</p></div>
    <div class="ocskit-card"><span class="ocskit-big" style="--c: var(--k-ok)">Weekly</span><p>how often we plan to check from now on</p></div>
  </div>
  <figure class="ocskit-diagram"><div class="ocskit-canvas"><svg viewBox="0 0 1000 310" role="img" aria-label="Each week a scan compares upstream pages with the kit. Triage sorts each item into update, import or skip. Updates and imports go to their own branch through the scrub check, then a pull request with kit tests, then merge into OCS-Kit-Pages, which rebuilds the site. Skipped items go on the exclude list. Fixes that belong upstream are reported back there.">
<defs>
<marker id="a4" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="tip" d="M0 0 L10 5 L0 10 z"/></marker>
<marker id="a4a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="tip-a" d="M0 0 L10 5 L0 10 z"/></marker>
</defs>
<rect class="box" x="20" y="110" width="170" height="70" rx="6"/>
<text class="m" x="36" y="138">Open-Coding-Society/</text>
<text class="m" x="36" y="156">pages</text>
<text class="s" x="36" y="172">main development</text>
<line class="ln" x1="190" y1="145" x2="228" y2="145" marker-end="url(#a4)"/>
<rect class="c-cy" x="230" y="110" width="160" height="70" rx="6"/>
<text class="t cy-t" x="246" y="136">Weekly scan</text>
<text class="s" x="246" y="154">report posted to an issue</text>
<text class="wt" x="246" y="172">workflow to install</text>
<line class="ln" x1="390" y1="145" x2="428" y2="145" marker-end="url(#a4)"/>
<rect class="key" x="430" y="110" width="150" height="70" rx="6"/>
<text class="t key-t" x="446" y="136">Triage</text>
<text class="m" x="446" y="156">update · import</text>
<text class="m" x="446" y="172">· skip</text>
<line class="ln-a" x1="580" y1="125" x2="618" y2="82" marker-end="url(#a4a)"/>
<text class="lbl" x="588" y="96" text-anchor="end">bring in</text>
<line class="ln" x1="580" y1="165" x2="618" y2="222" marker-end="url(#a4)"/>
<text class="lbl" x="590" y="210" text-anchor="end">skip</text>
<rect class="c-vi" x="620" y="40" width="170" height="70" rx="6"/>
<text class="t vi-t" x="636" y="66">Branch + scrub</text>
<text class="m" x="636" y="86">update/&lt;feature&gt;</text>
<text class="m" x="636" y="102">import/&lt;feature&gt;</text>
<rect class="frame" x="620" y="200" width="170" height="60" rx="6"/>
<text class="m" x="636" y="224">exclude list</text>
<text class="s" x="636" y="244">stops showing in scans</text>
<line class="ln-a" x1="790" y1="75" x2="818" y2="75" marker-end="url(#a4a)"/>
<rect class="box" x="820" y="40" width="160" height="70" rx="6"/>
<text class="t" x="836" y="66">Pull request</text>
<text class="s" x="836" y="84">kit tests run</text>
<text class="s" x="836" y="100">a person reviews</text>
<line class="ln-a" x1="900" y1="110" x2="900" y2="198" marker-end="url(#a4a)"/>
<text class="lbl" x="908" y="158">merge</text>
<rect class="c-gr" x="820" y="200" width="160" height="60" rx="6"/>
<text class="m gr-t" x="836" y="224">OCS-Kit-Pages</text>
<text class="s" x="836" y="244">site rebuilds</text>
<polyline class="frame" points="900,260 900,290 105,290 105,182" style="stroke-dasharray: 4 4"/>
<polygon class="tip" points="105,182 100,192 110,192"/>
<text class="lbl" x="500" y="283" text-anchor="middle">fixes that belong upstream: report them there</text>
</svg></div><figcaption>The highlighted path is the one most items take. Flask and Spring follow the same loop with their own configs.</figcaption></figure>
  <ol class="ocskit-flow">
    <li style="--c: var(--k-cyan)"><em>Monday, automatic</em><b>Scan</b><span>A workflow compares upstream with the kit and posts a report to one issue.</span></li>
    <li style="--c: var(--k-accent)"><em>Weekly, ~30 min</em><b>Triage</b><span>Sort every item: update, import or skip.</span></li>
    <li style="--c: var(--k-education)"><em>One feature per branch</em><b>Bring it in</b><span>The sync tool copies it, runs the scrub check and opens a pull request.</span></li>
    <li style="--c: var(--k-amber)"><em>Every pull request</em><b>Review</b><span>Kit tests run; a person checks the pages in each kit.</span></li>
    <li style="--c: var(--k-ok)"><em>Merge, monthly tag</em><b>Ship</b><span>Merging rebuilds the site. Once a month, tag a release and rebuild images.</span></li>
  </ol>
  <div class="ocskit-grid ocskit-grid--3">
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-cyan)"><b class="ocskit-h">Update</b><p>Upstream changed a file in a feature the kit already has. <code>update --feature lessons</code> pulls just those changes.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-education)"><b class="ocskit-h">Import</b><p>Upstream built something new worth having. <code>import --feature game-engine --paths …</code> brings it in with everything it depends on.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-amber)"><b class="ocskit-h">Skip</b><p>School-specific or personal pages. Add them to <code>exclude</code> in <code>kit.sync.json</code> so they stop showing up.</p></div>
  </div>
  <div class="ocskit-grid ocskit-grid--2" style="margin-top: 1rem">
    <div class="ocskit-rule"><div>Keep kit-only changes in protected files like <code>_config.yml</code> and <code>kits/**</code>, so updates never overwrite them.</div></div>
    <div class="ocskit-rule"><div>Report bugs that also exist upstream to the upstream team, so the next update brings the fix.</div></div>
    <div class="ocskit-rule ocskit-rule--no"><div>Never copy files from upstream by hand or cherry-pick commits. Both skip the scrub check.</div></div>
    <div class="ocskit-rule ocskit-rule--no"><div>Don't let it pile up. A skipped month is about a thousand commits to sort through.</div></div>
  </div>
</div>

<div class="ocs__card ocskit-sec--violet" id="how-its-built">
  <div class="ocskit-head"><span class="ocskit-num">09</span><div><span class="ocskit-label">Architecture</span><h3 class="ocs__section-title">How It's Built</h3></div></div>
  <p class="ocskit-text">Every kit uses the same 3 codebases: a Portfolio website, a Flask backend, and a Spring backend. A kit is just a preset list of features and role names, so a fix reaches every kit at once.</p>
  <div class="ocskit-grid ocskit-grid--4">
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-cyan)"><b class="ocskit-h">Website</b><p>Jekyll site on GitHub Pages: lessons, guides, profile, admin dashboard. Repo: <code>OCS-Kit-Pages</code>.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-ok)"><b class="ocskit-h">Flask backend</b><p>Python API: logins, sections, AI chat proxy, code runner, social. Repo: <code>OCS-Kit-Flask</code>.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-education)"><b class="ocskit-h">Spring backend</b><p>Java API: people, groups, assignments, calendar, hall pass. Repo: <code>OCS-Kit-Spring</code>.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-amber)"><b class="ocskit-h">Installer</b><p>One command asks a few questions, writes the settings and starts everything. Repo: <code>OCS-Kit-Vanilla</code>.</p></div>
  </div>

  <h4 class="ocskit-sub">A running kit</h4>
  <p class="ocskit-text">The website is only static files, served free by GitHub Pages. When someone signs in or opens anything with data, the page's JavaScript calls the backends. The backends run in Docker on a server the school controls, with nginx in front handling HTTPS. Student code never runs inside a backend: it is sent to separate runner containers that have no internet access and strict memory and CPU limits.</p>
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

  <h4 class="ocskit-sub">Where the code comes from</h4>
  <p class="ocskit-text">Content comes from OCS's original site through an automated scrub step that strips anything school specific (names, logins, secrets) before it's added in. New work is built in the live Open Coding Society repos. It moves into the kit through an import tool that copies one feature at a time and runs a scrub check on every file. What passes lands on a review branch, and a person merges it.</p>
  <figure class="ocskit-diagram"><div class="ocskit-canvas"><svg viewBox="0 0 1000 360" role="img" aria-label="Upstream pages, flask and spring repos are scanned weekly by OCS-Kit/sync, which runs a scrub check and opens pull requests into the four OCS-Kit repos. Those produce the installer, the GitHub Pages website and Docker Hub images. CSA-Admin-OCS holds forks of the kit repos.">
<defs>
<marker id="a1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="tip" d="M0 0 L10 5 L0 10 z"/></marker>
<marker id="a1a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="tip-a" d="M0 0 L10 5 L0 10 z"/></marker>
</defs>
<text class="h" x="110" y="32" text-anchor="middle">UPSTREAM</text>
<text class="h" x="325" y="32" text-anchor="middle">IMPORT</text>
<text class="h" x="590" y="32" text-anchor="middle">KIT REPOS</text>
<text class="h" x="870" y="32" text-anchor="middle">WHAT THEY PRODUCE</text>
<rect class="box" x="20" y="50" width="180" height="206" rx="6"/>
<text class="t" x="36" y="76">Open Coding Society</text>
<text class="s" x="36" y="94">live school repos</text>
<text class="m" x="36" y="132">pages</text>
<text class="m" x="36" y="158">flask</text>
<text class="m" x="36" y="184">spring</text>
<text class="s" x="36" y="236">school data, real keys</text>
<line class="ln" x1="200" y1="153" x2="238" y2="153" marker-end="url(#a1)"/>
<text class="lbl" x="219" y="144" text-anchor="middle">reads</text>
<rect class="key" x="240" y="50" width="170" height="206" rx="6"/>
<text class="t" x="256" y="76">OCS-Kit/sync</text>
<text class="m" x="256" y="112">scan</text>
<text class="m" x="256" y="138">import</text>
<text class="m" x="256" y="164">update</text>
<text class="m key-t" x="256" y="194">scrub check</text>
<text class="s" x="256" y="224">run by hand today</text>
<text class="wt" x="256" y="242">weekly job: not on yet</text>
<line class="ln-a" x1="410" y1="153" x2="485" y2="153"/>
<text class="lbl" x="447" y="144" text-anchor="middle">opens PR</text>
<line class="ln-a" x1="485" y1="72" x2="485" y2="234"/>
<line class="ln-a" x1="485" y1="72" x2="498" y2="72" marker-end="url(#a1a)"/>
<line class="ln-a" x1="485" y1="126" x2="498" y2="126" marker-end="url(#a1a)"/>
<line class="ln-a" x1="485" y1="180" x2="498" y2="180" marker-end="url(#a1a)"/>
<line class="ln-a" x1="485" y1="234" x2="498" y2="234" marker-end="url(#a1a)"/>
<rect class="c-cy" x="500" y="50" width="180" height="44" rx="5"/>
<text class="m" x="514" y="69">OCS-Kit-Vanilla</text>
<text class="s" x="514" y="86">installer · catalog · sync</text>
<rect class="c-cy" x="500" y="104" width="180" height="44" rx="5"/>
<text class="m" x="514" y="123">OCS-Kit-Pages</text>
<text class="s" x="514" y="140">Jekyll website</text>
<rect class="c-cy" x="500" y="158" width="180" height="44" rx="5"/>
<text class="m" x="514" y="177">OCS-Kit-Flask</text>
<text class="s" x="514" y="194">Python API</text>
<rect class="c-cy" x="500" y="212" width="180" height="44" rx="5"/>
<text class="m" x="514" y="231">OCS-Kit-Spring</text>
<text class="s" x="514" y="248">Java API</text>
<line class="ln" x1="560" y1="256" x2="560" y2="292" marker-end="url(#a1)"/>
<text class="lbl" x="552" y="279" text-anchor="end">fork</text>
<line class="ln" x1="620" y1="292" x2="620" y2="258" marker-end="url(#a1)"/>
<text class="lbl" x="628" y="279">PR back</text>
<rect class="frame" x="500" y="294" width="180" height="50" rx="5"/>
<text class="m" x="514" y="315">CSA-Admin-OCS/*</text>
<text class="s" x="514" y="333">forks, origin for clones</text>
<line class="ln" x1="680" y1="72" x2="758" y2="72" marker-end="url(#a1)"/>
<text class="lbl" x="719" y="64" text-anchor="middle">clone</text>
<line class="ln" x1="680" y1="126" x2="758" y2="126" marker-end="url(#a1)"/>
<text class="lbl" x="719" y="118" text-anchor="middle">on push</text>
<line class="ln" x1="680" y1="180" x2="758" y2="180" marker-end="url(#a1)"/>
<text class="lbl" x="719" y="172" text-anchor="middle">image</text>
<line class="ln" x1="680" y1="234" x2="758" y2="234" marker-end="url(#a1)"/>
<text class="lbl" x="719" y="226" text-anchor="middle">image</text>
<rect class="c-gr" x="760" y="50" width="220" height="44" rx="5"/>
<text class="m gr-t" x="774" y="69">install.sh / install.bat</text>
<text class="s" x="774" y="86">asks questions, starts server</text>
<rect class="c-gr" x="760" y="104" width="220" height="44" rx="5"/>
<text class="t gr-t" x="774" y="123">GitHub Pages site</text>
<text class="s" x="774" y="140">static HTML and JS</text>
<rect class="c-vi" x="760" y="158" width="220" height="98" rx="5"/>
<text class="t vi-t" x="774" y="180">Docker Hub</text>
<text class="wt" x="970" y="180" text-anchor="end">0.3.0</text>
<text class="m" x="774" y="199">wolfjack20/ocs-in-kit</text>
<text class="s" x="774" y="222">tags: flask- spring- socket-</text>
<text class="s" x="774" y="241">flask-runner- spring-runner-</text>
</svg></div><figcaption>Orange labels mark parts that are planned but not running yet.</figcaption></figure>
  <div class="ocskit-grid ocskit-grid--2">
    <div class="ocskit-rule ocskit-rule--no"><div>The scrub check blocks school names, keys and tokens, student data files and oversized files. If it finds anything, nothing is copied.</div></div>
    <div class="ocskit-rule"><div>What passes lands on a review branch, and a person merges it. Features come over one at a time, never the whole upstream.</div></div>
  </div>
  <p class="ocskit-note">Installing is one script, <code>./install.sh</code>. It opens a setup page, then downloads the 3 codebases at the pinned release, sets them up, and starts the site. The website runs on GitHub Pages and the backends run in Docker.</p>
</div>

<div class="ocs__card ocskit-sec--cyan" id="versioning">
  <div class="ocskit-head"><span class="ocskit-num">10</span><div><span class="ocskit-label">Releases</span><h3 class="ocs__section-title">Versioning and Packaging</h3></div></div>
  <p class="ocskit-text">Four repositories ship as one kit, so they are released together. The current release is v0.2.0. The kit repos belong to Open-Coding-Society. CSA-Admin-OCS keeps a fork of each, the same way it forks the upstream <code>pages</code>, <code>flask</code> and <code>spring</code>.</p>
  <div class="ocskit-stack">
    <div class="ocskit-chain"><div><small>Upstream</small><code>none</code></div><span class="arrow" aria-hidden="true">→</span><div><small>Kit repo</small><a href="https://github.com/Open-Coding-Society/OCS-Kit-Vanilla"><code>Open-Coding-Society/OCS-Kit-Vanilla</code></a></div><span class="arrow" aria-hidden="true">→</span><div><small>Fork</small><a href="https://github.com/CSA-Admin-OCS/OCS-Kit-Vanilla"><code>CSA-Admin-OCS/OCS-Kit-Vanilla</code></a></div><p>Installer, import tool, and the one catalog of kits and features.</p></div>
    <div class="ocskit-chain"><div><small>Upstream</small><code>Open-Coding-Society/pages</code></div><span class="arrow" aria-hidden="true">→</span><div><small>Kit repo</small><a href="https://github.com/Open-Coding-Society/OCS-Kit-Pages"><code>Open-Coding-Society/OCS-Kit-Pages</code></a></div><span class="arrow" aria-hidden="true">→</span><div><small>Fork</small><a href="https://github.com/CSA-Admin-OCS/OCS-Kit-Pages"><code>CSA-Admin-OCS/OCS-Kit-Pages</code></a></div><p>The Jekyll website and the admin dashboard. Hides links for features that are off.</p></div>
    <div class="ocskit-chain"><div><small>Upstream</small><code>Open-Coding-Society/flask</code></div><span class="arrow" aria-hidden="true">→</span><div><small>Kit repo</small><a href="https://github.com/Open-Coding-Society/OCS-Kit-Flask"><code>Open-Coding-Society/OCS-Kit-Flask</code></a></div><span class="arrow" aria-hidden="true">→</span><div><small>Fork</small><a href="https://github.com/CSA-Admin-OCS/OCS-Kit-Flask"><code>CSA-Admin-OCS/OCS-Kit-Flask</code></a></div><p>Python backend: logins, sections, AI chat proxy, code runner, social. Answers 404 for features that are off.</p></div>
    <div class="ocskit-chain"><div><small>Upstream</small><code>Open-Coding-Society/spring</code></div><span class="arrow" aria-hidden="true">→</span><div><small>Kit repo</small><a href="https://github.com/Open-Coding-Society/OCS-Kit-Spring"><code>Open-Coding-Society/OCS-Kit-Spring</code></a></div><span class="arrow" aria-hidden="true">→</span><div><small>Fork</small><a href="https://github.com/CSA-Admin-OCS/OCS-Kit-Spring"><code>CSA-Admin-OCS/OCS-Kit-Spring</code></a></div><p>Java backend: people, groups, assignments, calendar, hall pass. Answers 404 for features that are off.</p></div>
  </div>
  <h4 class="ocskit-sub">From change to release</h4>
  <ol class="ocskit-flow">
    <li style="--c: var(--k-cyan)"><b>Change</b><span>Change on a branch, reviewed in a pull request.</span></li>
    <li style="--c: var(--k-education)"><b>Check</b><span>Checks confirm every repo's catalog copy matches.</span></li>
    <li style="--c: var(--k-amber)"><b>Tag</b><span>Tag the same version, such as v0.2.0, on all four repos.</span></li>
    <li style="--c: var(--k-ok)"><b>Build</b><span>Backend images build from the <code>v*</code> tag, and the installer pins that version.</span></li>
  </ol>
</div>

<div class="ocs__card ocskit-sec--green" id="install">
  <div class="ocskit-head"><span class="ocskit-num">11</span><div><span class="ocskit-label">Getting started</span><h3 class="ocs__section-title">How install.sh Begins</h3></div></div>
  <p class="ocskit-text">The script lives in the OCS-Kit-Vanilla repo. It is a small launcher that finds Python 3.8 or newer and runs the installer.</p>
  <ol class="ocskit-flow">
    <li style="--c: var(--k-cyan)"><b>Clone and run</b><span>Clone the OCS-Kit-Vanilla repo and run <code>./install.sh</code>.</span></li>
    <li style="--c: var(--k-education)"><b>Answer the setup page</b><span>It checks the computer and asks for the kit, school name, passwords, and keys.</span></li>
    <li style="--c: var(--k-amber)"><b>Download the release</b><span>It downloads the website and both backends at the pinned release, v0.2.0.</span></li>
    <li style="--c: var(--k-ok)"><b>Start everything</b><span>It writes the settings, applies the catalog, and starts everything.</span></li>
  </ol>
  <h4 class="ocskit-sub">Templates and upstreams</h4>
  <div class="ocskit-grid ocskit-grid--3">
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-rose)"><b class="ocskit-h">Upstream</b><p>The Open Coding Society repos (pages, flask, spring). An import tool brings features into the kit repos one at a time, behind a scrub check.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-cyan)"><b class="ocskit-h">Kit repos</b><p>OCS-Kit-Pages, OCS-Kit-Flask, and OCS-Kit-Spring. They hold the clean, school-neutral code and the release tags.</p></div>
    <div class="ocskit-card ocskit-card--accent" style="--c: var(--k-ok)"><b class="ocskit-h">School copy</b><p>The school's own website repo, made from OCS-Kit-Pages. The kit release is merged into it, and its main branch is never rewritten.</p></div>
  </div>
</div>

<div class="ocs__card ocskit-sec--amber" id="default-ui">
  <div class="ocskit-head"><span class="ocskit-num">12</span><div><span class="ocskit-label">Look and feel</span><h3 class="ocs__section-title">A Default UI for Every Kit</h3></div></div>
  <p class="ocskit-text">A kit should look finished the moment it is installed. Rishab and Shayan are building the default UIs with Samarth.</p>
  <div class="ocskit-grid ocskit-grid--3">
    <div class="ocskit-kit ocskit-kit--vanilla"><span class="ocskit-label">Vanilla</span><b class="ocskit-h">Portfolio (Student Personal)</b><span class="ocskit-pill ocskit-pill--done">Exists</span></div>
    <div class="ocskit-kit ocskit-kit--education"><span class="ocskit-label">Education</span><b class="ocskit-h">A customer-facing Education UI</b><span class="ocskit-pill ocskit-pill--need">Needs UI</span></div>
    <div class="ocskit-kit ocskit-kit--business"><span class="ocskit-label">Business</span><b class="ocskit-h">Portfolio today; business has its own distinct pattern</b><span class="ocskit-pill ocskit-pill--need">Needs UI</span></div>
  </div>
</div>

<div class="ocs__card ocskit-sec--blue" id="progress">
  <div class="ocskit-head"><span class="ocskit-num">13</span><div><span class="ocskit-label">Status</span><h3 class="ocs__section-title">Where the Project Stands</h3></div></div>
  <p class="ocskit-text">The project follows an 8-step plan written on October 7 (<a href="https://github.com/Open-Coding-Society/OCS-Kit-Pages/issues/1">OCS-Kit-Pages #1</a>). Five steps are done. The two biggest remaining pieces are testing it as an outside school would and finishing the release.</p>
  <div class="ocskit-progress" role="img" aria-label="5 of 8 steps done, 2 partly done, 1 not started"><span class="part"></span><span class="done"></span><span class="done"></span><span class="done"></span><span class="done"></span><span class="done"></span><span class=""></span><span class="part"></span></div>
  <div class="ocskit-legend"><span class="ocskit-pill ocskit-pill--done">Done 5</span><span class="ocskit-pill ocskit-pill--part">Partly 2</span><span class="ocskit-pill">Not started 1</span></div>
  <div class="ocskit-grid ocskit-grid--4" style="margin-top: 1rem">
    <div class="ocskit-step ocskit-step--part"><span class="num">Step 1</span><b class="ocskit-h">Lock down the leak</b><span class="ocskit-pill ocskit-pill--part">Mostly done</span><p>Leaked credentials and student data removed; history reset. Still to confirm every credential is revoked at its source.</p></div>
    <div class="ocskit-step ocskit-step--done"><span class="num">Step 2</span><b class="ocskit-h">Strip "us" out of the kit</b><span class="ocskit-pill ocskit-pill--done">Done</span><p>School name, branding, sign-up lock, bios and image metadata scrubbed.</p></div>
    <div class="ocskit-step ocskit-step--done"><span class="num">Step 3</span><b class="ocskit-h">One settings file</b><span class="ocskit-pill ocskit-pill--done">Done</span><p>The installer asks the questions and writes the settings.</p></div>
    <div class="ocskit-step ocskit-step--done"><span class="num">Step 4</span><b class="ocskit-h">One-command setup</b><span class="ocskit-pill ocskit-pill--done">Done</span><p><code>install.sh</code> / <code>install.bat</code>: browser form, terminal or unattended.</p></div>
    <div class="ocskit-step ocskit-step--done"><span class="num">Step 5</span><b class="ocskit-h">Easy database setup</b><span class="ocskit-pill ocskit-pill--done">Done</span><p>Tables and the kit's accounts are created on first start.</p></div>
    <div class="ocskit-step ocskit-step--done"><span class="num">Step 6</span><b class="ocskit-h">Safe code runner</b><span class="ocskit-pill ocskit-pill--done">Done</span><p>Separate containers, no internet, memory and CPU limits.</p></div>
    <div class="ocskit-step ocskit-step--todo"><span class="num">Step 7</span><b class="ocskit-h">Test it like strangers</b><span class="ocskit-pill ocskit-pill--need">Not started</span><p>Automated tests exist; nobody has installed it as a brand-new school yet.</p></div>
    <div class="ocskit-step ocskit-step--part"><span class="num">Step 8</span><b class="ocskit-h">Release it</b><span class="ocskit-pill ocskit-pill--part">Partly</span><p>Public, with an install guide and this site. Licenses still missing or mixed.</p></div>
  </div>
</div>

<div class="ocs__card ocskit-sec--violet" id="timeline">
  <div class="ocskit-head"><span class="ocskit-num">14</span><div><span class="ocskit-label">How we got here</span><h3 class="ocs__section-title">What Has Been Done</h3></div></div>
  <p class="ocskit-text">Six weeks from plan to a working, installable kit. Scroll sideways on a phone.</p>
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
    <li class="today"><time>Nov 19</time><span>CSA-Admin-OCS forks; upstream Profile classes merged</span></li>
  </ol>
</div>

{% include ocs_kanban_board.html url="https://github.com/orgs/CSA-Admin-OCS/projects/17" title="OCS in a Kit Kanban Board" %}

<div class="ocs__capstone-footer">
  <div class="ocs__team"><span class="ocs__team-label">Project Team</span><span class="ocs__team-name">{{ data.Team | join: ", " }}</span></div>
  <div class="ocs__status">In Development</div>
</div>
</div>
