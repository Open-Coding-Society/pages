---
layout: post
microblog: true
title: "OCS Intelligence LLM — Phase 2 update (11/30)"
description: Bonsai 2.5 27B on a single GTX 1070 with an 81,920-token context, and coding agents that connect students to it.
permalink: /capstone/ocs-intelligence/phase-2/updates/2026-11-30/
ocs_stage: phase-2
year: "2026-2027"
---
<!-- markdownlint-capture -->
<!-- markdownlint-disable -->
{% assign data = site.data.projects.capstone.ocs_intelligence_infograph %}
{% assign update = site.data.projects.capstone.ocs_intelligence_phase_2_update_2026_11_30 %}

<div class="ocs-intelligence-infograph">
  <div class="ocs-intelligence-header">
    <div class="ocs__badge">Phase 2 · Progress update · November 30, 2026</div>
    <h1 class="ocs-intelligence-title">{{ update.Title }}</h1>
    <p class="ocs__description">{{ update.Description }}</p>
  </div>

  <nav class="ocs__nav-grid" aria-label="OCS Intelligence LLM implementation phases">
    <a href="{{ site.baseurl }}/capstone/ocs-intelligence/" class="ocs__nav-card">
      <span class="ocs__nav-card-kicker">Story</span>
      <span class="ocs__nav-card-title">Overview</span>
    </a>
    {% for stage in data.stages %}
    <a
      href="{{ site.baseurl }}/capstone/ocs-intelligence/{{ stage.slug }}/"
      class="ocs__nav-card{% if page.ocs_stage == stage.slug %} is-active{% endif %}"
      {% if page.ocs_stage == stage.slug %}aria-current="page"{% endif %}
    >
      <span class="ocs__nav-card-kicker">{{ stage.navKicker }}</span>
      <span class="ocs__nav-card-title">{{ stage.navLabel }}</span>
    </a>
    {% endfor %}
  </nav>

  <section class="ocs__card" aria-labelledby="ocs-p2u-summary">
    <h2 id="ocs-p2u-summary" class="ocs__section-title">At a glance</h2>
    <div class="ocs__stats">
      {% for stat in update.stats %}
      <div class="ocs__stat">
        <span class="ocs__stat-value">{{ stat.value }}</span>
        <span class="ocs__stat-label">{{ stat.label }}</span>
      </div>
      {% endfor %}
    </div>
  </section>

  <section class="ocs__card" aria-labelledby="ocs-p2u-gpu">
    <h2 id="ocs-p2u-gpu" class="ocs__section-title">One 27B model on one 8 GB card</h2>
    <div class="ocs__split">
      <div>
        <h3 class="ocs__diagram-title">Rig 1's eight GTX 1070s after the cutover</h3>
        <div class="ocs-intelligence-gpu-grid" role="img" aria-label="Rig 1: four GPUs run Worker A (qwen3.8:27b), one GPU runs Bonsai, three are free.">
          {% for gpu in update.gpus %}
          <div class="ocs-intelligence-gpu{% if gpu.kind != 'free' %} ocs-intelligence-gpu--{{ gpu.kind }}{% endif %}">{{ gpu.label }}</div>
          {% endfor %}
        </div>
      </div>
      <ul class="ocs__text">
        {% for point in update.bonsaiPoints %}
        <li>{{ point }}</li>
        {% endfor %}
      </ul>
    </div>
  </section>

  <section class="ocs__card" aria-labelledby="ocs-p2u-context">
    <h2 id="ocs-p2u-context" class="ocs__section-title">Finding the context that fits</h2>
    <p class="ocs__text">A coding agent sends much more than the question: tool definitions, instructions and pieces of the project. Each trial below put the whole context in one slot, with a 4-bit KV cache, on the same card.</p>
    <div class="ocs__table-wrap">
      <table class="ocs__table">
        <thead>
          <tr><th scope="col">Context (tokens)</th><th scope="col">Microbatch</th><th scope="col">Result</th></tr>
        </thead>
        <tbody>
          {% for trial in update.contextTrials %}
          <tr><td>{{ trial.context }}</td><td>{{ trial.batch }}</td><td>{{ trial.result }}</td></tr>
          {% endfor %}
        </tbody>
      </table>
    </div>
    <p class="ocs__text">{{ update.longCheck }}</p>
  </section>

  <section class="ocs__card" aria-labelledby="ocs-p2u-clients">
    <h2 id="ocs-p2u-clients" class="ocs__section-title">Coding agents for every student</h2>
    <p class="ocs__text">Team 1 released the clients as <code>coding-agents-v0.1.0</code>. Each one is a few setup steps, and then the student keeps working in an editor they already know.</p>
    <ol class="ocs-intelligence-rail ocs-intelligence-rail--stages ocs-intelligence-rail--three">
      {% for client in update.clients %}
      <li class="ocs-intelligence-stage">
        <p class="ocs-intelligence-stage-kicker">{{ client.kicker }}</p>
        <h3 class="ocs-intelligence-stage-name">{{ client.name }}</h3>
        <p class="ocs-intelligence-stage-where">{{ client.where }}</p>
        <ol class="ocs-intelligence-steps">
          {% for step in client.steps %}
          <li{% if step.hands %} class="is-hands"{% endif %}>{{ step.text }}</li>
          {% endfor %}
        </ol>
      </li>
      {% endfor %}
    </ol>
    <p class="ocs-intelligence-hint"><span class="ocs-intelligence-hint-swatch" aria-hidden="true"></span>A step the student does once.</p>
  </section>

  <section class="ocs__card" aria-labelledby="ocs-p2u-honest">
    <h2 id="ocs-p2u-honest" class="ocs__section-title">What students should know</h2>
    <div class="ocs__keypoints">
      {% for item in update.honest %}
      <div class="ocs__keypoint">
        <span class="ocs__check">!</span>
        <span>{{ item }}</span>
      </div>
      {% endfor %}
    </div>
  </section>

  <section class="ocs__card" aria-labelledby="ocs-p2u-sources">
    <h2 id="ocs-p2u-sources" class="ocs__section-title">Evidence</h2>
    <ul class="ocs__text">
      {% for source in update.sources %}
      <li><a href="{{ source.url | escape }}">{{ source.label }}</a></li>
      {% endfor %}
    </ul>
  </section>
</div>
<!-- markdownlint-restore -->
