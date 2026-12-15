---
school_year: "2025-2026"
microblog: true
toc: false
layout: post
title: PUSD Foundation Infographic
description: Poway Unified School District Foundation — enriching student education through Dream to STEAM, Project Lead The Way, College & Career Readiness, and community-funded programs across northern San Diego County.
permalink: /capstone/pusd/
sticky_rank: 9
---

<!-- markdownlint-capture -->
<!-- markdownlint-disable -->
{% assign data = site.data.projects.capstone.pusd_infograph %}

<div class="pusd-infograph">

  <!-- Header -->
  <div class="pusd-header">
    <div class="pusd-badge">Community Foundation Infographic</div>
    <h1 class="pusd-title">{{ data.Title }}</h1>
    <p class="pusd-description">{{ data.Description }}</p>
  </div>

  {% for topic in data.Topics %}

  <!-- ── 1. Capstone Info Card ──────────────────────────── -->
  <div class="pusd-card">
    <div class="pusd-card-grid">

      <!-- Left: Image & Status -->
      <div class="pusd-visual">
        <a href="{{ topic.link }}" class="pusd-image-link" target="_blank" rel="noopener noreferrer">
          <img src="{{ site.baseurl }}/images/{{ topic.image }}"
               alt="{{ topic.alt }}" class="pusd-image">
          <div class="pusd-overlay">
            <span>Visit Foundation ↗</span>
          </div>
        </a>
        <div class="pusd-status">{{ topic.status }}</div>
        <div class="pusd-team">
          <span class="pusd-team-label">Operated By</span>
          <span class="pusd-team-name">{{ topic.team | join: " · " }}</span>
        </div>
      </div>

      <!-- Center: Key Points -->
      <div class="pusd-content">
        <h2 class="pusd-project-title">{{ topic.title }}</h2>
        <p class="pusd-subtitle">{{ topic.subtitle }}</p>
        <div class="pusd-keypoints">
          {% for point in topic.keyPoints %}
          <div class="pusd-keypoint">
            <span class="pusd-check">✓</span>
            <span>{{ point }}</span>
          </div>
          {% endfor %}
        </div>
      </div>

      <!-- Right: About & Impact -->
      <div class="pusd-details">
        <h3 class="pusd-section-title">About</h3>
        <p class="pusd-about">{{ topic.description }}</p>
        <h3 class="pusd-section-title">Impact</h3>
        <div class="pusd-impact-list">
          {% for item in topic.impact %}
          <div class="pusd-impact-item">{{ item }}</div>
          {% endfor %}
        </div>
        <a href="{{ topic.link }}" class="pusd-btn" target="_blank" rel="noopener noreferrer">
          Learn More ↗
        </a>
      </div>

    </div>
  </div>

  <!-- ── 2. Problems Being Solved ──────────────────────── -->
  <div class="pusd-section-card">
    <div class="pusd-section-label">Problems Being Solved</div>
    <div class="pusd-problems-grid">
      {% for problem in topic.problems %}
      <div class="pusd-problem-item">
        <span class="pusd-problem-num">0{{ forloop.index }}</span>
        <p>{{ problem }}</p>
      </div>
      {% endfor %}
    </div>
  </div>

  <!-- ── 3. Ideas ───────────────────────────────────────── -->
  <div class="pusd-section-card">
    <div class="pusd-section-label">Top 3 Ideas</div>
    <div class="pusd-ideas-grid">
      {% for idea in topic.ideas %}
      <div class="pusd-idea-item">
        <div class="pusd-idea-header">
          <span class="pusd-idea-num">{{ forloop.index }}</span>
          <h4 class="pusd-idea-title">{{ idea.title }}</h4>
        </div>
        <p class="pusd-idea-desc">{{ idea.description }}</p>
      </div>
      {% endfor %}
    </div>
  </div>

  <!-- ── 3. Key Tech That Solves Problems ──────────────── -->
  <div class="pusd-section-card">
    <div class="pusd-section-label">Key Tech &amp; How It Helps</div>
    <div class="pusd-tech-table">
      {% for t in topic.tech %}
      <div class="pusd-tech-row">
        <span class="pusd-tech-tag">{{ t.name }}</span>
        <span class="pusd-tech-arrow">→</span>
        <span class="pusd-tech-solve">{{ t.solves }}</span>
      </div>
      {% endfor %}
    </div>
  </div>

  <!-- ── 4. Individual Issues This Week ────────────────── -->
  <div class="pusd-section-card">
    <div class="pusd-section-label">Individual Issues This Week</div>
    <div class="pusd-issues-list">
      {% for issue in topic.weeklyIssues %}
      <div class="pusd-issue-item">
        <span class="pusd-issue-icon">◈</span>
        <span>{{ issue }}</span>
      </div>
      {% endfor %}
    </div>
  </div>

  {% endfor %}

</div>
<!-- markdownlint-restore -->
