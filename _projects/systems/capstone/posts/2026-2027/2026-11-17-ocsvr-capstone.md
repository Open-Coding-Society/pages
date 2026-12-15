---
microblog: true
toc: false
layout: post
title: OCS VR
description: OCS VR turns AP CSP Unit 4 (Computer Systems and Networks) into hands-on VR training for the Meta Quest. Students build a computer and then a network, and each mission's score is saved to a Flask backend.
permalink: /capstone/ocsvr/
capstone_project:
  course: CSP
  school_year: "2026-2027"
  title: "OCS VR"
  image: "/images/capstone/ocsvr.png"
  description: "Immersive AP CSP Unit 4 training built in Godot with OpenXR for the Meta Quest. Students assemble a computer and build a network step by step; the game checks and scores each mission and saves progress to the team's Flask backend."
  team: "Aryan M, Aaditya P, Chetan T, Ishaan S, Jake R, Kashyap T, Ryden B, Yash P"
  product_owner: "Yash Patil, Aryan, Ryden"
  scrum_master: "Aaditya, Ishaan"
  team_group: "OCS VR"
  links:
    frontend: https://github.com/Open-Coding-Society/ocs_frontend
    backend: https://github.com/Open-Coding-Society/vr-backend
    demo: https://open-coding-society.github.io/ocs_frontend/
---

<!-- markdownlint-capture -->
<!-- markdownlint-disable -->
{% assign data = site.data.projects.capstone.ocsvr_infograph %}
{% include projects/capstone/internal-project.html board_url=data.Board.url board_title=data.Board.title %}
{% include projects/capstone/ocs-vr-projects.html %}
{% comment %}
  Capstone page body for /capstone/ocsvr/ (OCS VR team).
  Same section order and elements as the Friends of the Poway Library 2026-27 page, after the shared
  internal-project header (calendar, chat, leadership and Kanban).
  Built only from shared ocs__ grammar (_sass/open-coding/elements): no page-specific classes or styles.
  The API routes and the Create tasks come from _projects/systems/capstone/data/ocsvr_infograph.yml.
{% endcomment %}

> **Student capstone · In development.** OCS VR is an Open Coding Society incubator project built by students. The game is playable on the laptop and the Quest, and the team's full VR test is next.

<div class="ocs__grid ocs__grid--standard cols-2">
    <div class="ocs__grid-cell ocs__grid-cell--header">OCS VR · 2026–2027</div>

    <div class="ocs__grid-cell ocs__grid-cell--accent">
        <strong>AP CSP Unit 4 you can stand inside</strong>
        <p>Students build a computer, then a network, with their hands in VR. The game checks every step, scores each mission and saves it to the student's own OCS account, so a teacher can follow progress.</p>
        <p><strong>Experience:</strong> learn → build → test → save → return</p>
    </div>

    <div class="ocs__grid-cell">
        <img src="{{ '/images/capstone/ocsvr.png' | relative_url }}" alt="A PC tower connected to a small network of servers, from the OCS VR menu" loading="lazy">
        <p><strong>Project focus:</strong> computer parts, networks and the cloud, practiced as hands-on missions on the Meta Quest or the laptop.</p>
    </div>
</div>

<br>

<div class="ocs__links ocs__links--wide">
    <a class="ocs__btn ocs__btn--icon alert-green iridescent" href="https://github.com/Open-Coding-Society/vr-game" target="_blank" rel="noreferrer noopener">
        <span>Game Repository</span>
    </a>
    <a class="ocs__btn ocs__btn--icon alert-yellow iridescent" href="https://github.com/Open-Coding-Society/vr-backend" target="_blank" rel="noreferrer noopener">
        <span>Backend Repository</span>
    </a>
    <a class="ocs__btn iridescent" href="https://open-coding-society.github.io/ocs_frontend/" target="_blank" rel="noreferrer noopener">Our Live Site ↗</a>
</div>

<br>

---

## Core experience

> Four connected parts of a student's path, from learning the parts of a computer to coming back and seeing their progress.

<div class="ocs__grid ocs__grid--card">
    <div class="ocs__grid-cell ocs__grid-cell--accent">
        <strong>01 · Build a computer</strong>
        <p>Identify the CPU, memory and storage, assemble a working PC, run a task and diagnose a failed part.</p>
    </div>

    <div class="ocs__grid-cell">
        <strong>02 · Build a network</strong>
        <p>Connect two computers, add a switch and a router, send packets, then break a link and add redundancy.</p>
    </div>

    <div class="ocs__grid-cell">
        <strong>03 · Explore the cloud</strong>
        <p>Follow a packet, look up addresses with DNS, rebuild a route and split a job across machines in Cloud mode and Open World.</p>
    </div>

    <div class="ocs__grid-cell ocs__grid-cell--accent">
        <strong>04 · Save and return</strong>
        <p>Sign in with an OCS account, and scores and the saved game follow the student between the laptop and the headset.</p>
    </div>
</div>

<br>

---

## From problem to product direction

<div class="ocs__grid ocs__grid--standard cols-2">
    <div class="ocs__grid-cell ocs__grid-cell--header">Why we are building it</div>

    <div class="ocs__grid-cell ocs__grid-cell--accent">
        <strong>Previous challenge</strong>
        <p>Unit 4 is taught from diagrams and slides. Most students never hold a CPU, plug in a cable or watch a network route around a broken link, so fault tolerance and routing stay abstract.</p>
    </div>

    <div class="ocs__grid-cell">
        <strong>Project direction</strong>
        <p>Turn Unit 4 into missions students do with their hands: build the parts, wire the network and fix what breaks, with every attempt scored and saved for the student and the teacher.</p>
    </div>
</div>

<br>

---

## 2026–27 feature foundation

<div class="ocs__grid ocs__grid--card">
    <div class="ocs__grid-cell">
        <strong>Game modes</strong>
        <p>Free Play, Story Mode, Open World and Cloud mode, with Quest-style menus and 34 menu images rendered from our own 3D models.</p>
    </div>

    <div class="ocs__grid-cell ocs__grid-cell--accent">
        <strong>Build your own PC</strong>
        <p>Three tiers of real parts that must work together, plus Build Challenges with part prices and performance targets.</p>
    </div>

    <div class="ocs__grid-cell">
        <strong>Real desk or virtual room</strong>
        <p>Play in the OCS lab room, or line up your real desk with passthrough and build on it.</p>
    </div>

    <div class="ocs__grid-cell ocs__grid-cell--accent">
        <strong>Saved progress</strong>
        <p>Real OCS sign-in in the headset, scores sent to the training API, and the saved game synced through the VR profile.</p>
    </div>
</div>

<br>

---

## System flow

> One connected path from the headset to the class website.

<div class="ocs__grid ocs__grid--standard cols-4">
    <div class="ocs__grid-cell ocs__grid-cell--header">One connected training workflow</div>

    <div class="ocs__grid-cell ocs__grid-cell--accent">
        <strong>1 · Headset game</strong>
        <p>Godot 4 with OpenXR runs the missions on the Meta Quest or the laptop, with 3D objects and panels in reach.</p>
    </div>

    <div class="ocs__grid-cell">
        <strong>2 · Student actions</strong>
        <p>Students sign in, pick a mode, build and wire the parts, and finish missions with a score, a time and a number of tries.</p>
    </div>

    <div class="ocs__grid-cell">
        <strong>3 · Flask services</strong>
        <p>vr-backend saves each session and the student's profile, and serves the team's Create task APIs over HTTPS.</p>
    </div>

    <div class="ocs__grid-cell ocs__grid-cell--accent">
        <strong>4 · Classroom value</strong>
        <p>Students see their progress and builds on the website, and teachers can follow each student's missions.</p>
    </div>
</div>

<br>

---

<div class="ocs__card">
<h2 class="ocs__section-title">How scores are saved</h2>
<div class="ocs__callout"><strong>Headset to Flask:</strong> when a mission ends, the game sends its score, attempts and time as JSON. The backend stores it per signed-in student.</div>
<div class="ocs__grid ocs__grid--standard">
{% for endpoint in data.Api %}<div class="ocs__grid-cell"><strong><code>{{ endpoint.route | escape }}</code></strong><br>{{ endpoint.use | escape }}</div>
{% endfor %}</div>
</div>

<br>

---

## Technical foundation

<div class="ocs__grid ocs__grid--card">
    <div class="ocs__grid-cell">
        <strong>Game</strong>
        <p>Godot 4.7 and OpenXR for the Meta Quest, with headless tests for every mode and Quest-budget 3D models.</p>
    </div>

    <div class="ocs__grid-cell ocs__grid-cell--accent">
        <strong>Backend</strong>
        <p>Python Flask and SQLAlchemy in Docker on the OCS server, behind nginx with HTTPS at vr-backend.opencodingsociety.com.</p>
    </div>

    <div class="ocs__grid-cell">
        <strong>Frontend</strong>
        <p>Jekyll pages with JavaScript and OCS components: progress, the PC Build Checker, the Route Finder and Unit 4 resources.</p>
    </div>

    <div class="ocs__grid-cell ocs__grid-cell--accent">
        <strong>Data</strong>
        <p>Training sessions, VR profiles, saved PC builds and route searches, all backed up the OCS way.</p>
    </div>
</div>

<br>

{% if data.Cpt %}
### Create tasks inside OCS VR

<div class="ocs__grid ocs__grid--standard cols-2">
    <div class="ocs__grid-cell ocs__grid-cell--header">Each teammate's AP CSP Create task is one small, full-stack part of OCS VR</div>
{% for item in data.Cpt %}    <div class="ocs__grid-cell{% cycle ' ocs__grid-cell--accent', '' %}">
        <strong>{{ item.person | escape }}: {{ item.feature | escape }}</strong>
        <p><code>{{ item.procedure | escape }}</code></p>
        <p>{{ item.detail | escape }}</p>
    </div>
{% endfor %}</div>

<br>
{% endif %}

---

## Project team

> OCS VR is built one phase at a time on the team board, laptop first, then the headset.

### 2026–27 team

<div class="ocs__grid ocs__grid--standard cols-2">
    <div class="ocs__grid-cell ocs__grid-cell--header">Current project team</div>
    <div class="ocs__grid-cell ocs__grid-cell--accent">
        <strong>Aryan Malik</strong>
        <p>Product Owner and team lead</p>
    </div>
    <div class="ocs__grid-cell">
        <strong>Aaditya Prem</strong>
        <p>Scrum Master</p>
    </div>
    <div class="ocs__grid-cell">
        <strong>Kashyap T</strong>
        <p>Developer</p>
    </div>
    <div class="ocs__grid-cell">
        <strong>Jake R</strong>
        <p>Developer</p>
    </div>
    <div class="ocs__grid-cell">
        <strong>Yash Patil</strong>
        <p>Mentor and Product Owner</p>
    </div>
</div>

<br>

### Earlier contributors

<div class="ocs__grid ocs__grid--standard cols-2">
    <div class="ocs__grid-cell ocs__grid-cell--header">Now on the ODIN workstream</div>
    <div class="ocs__grid-cell ocs__grid-cell--accent"><strong>Chetan T</strong></div>
    <div class="ocs__grid-cell ocs__grid-cell--accent"><strong>Ishaan S</strong></div>
    <div class="ocs__grid-cell ocs__grid-cell--accent"><strong>Ryden B</strong></div>
</div>

<br>

<div class="ocs__links ocs__links--wide">
    <a class="ocs__btn large iridescent" href="https://github.com/Open-Coding-Society/vr-game" target="_blank" rel="noreferrer noopener">View Game Repository</a>
    <a class="ocs__btn large iridescent" href="https://github.com/Open-Coding-Society/vr-backend" target="_blank" rel="noreferrer noopener">View Backend Repository</a>
    <a class="ocs__btn large iridescent" href="{{ '/capstone/ocsvr/progress/' | relative_url }}">View Training Progress</a>
</div>
<!-- markdownlint-restore -->
