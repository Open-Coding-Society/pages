---
microblog: false
breadcrumb: false
toc: false
layout: post
title: DeFlock SD
permalink: /capstone/deflock-sd/
sticky_rank: 1
capstone_project:
  course: CSP
  school_year: "2025-2026"
  title: "DeFlock SD"
  image: "/images/capstone/deflock-sd.png"
  description: "Crowdsourced map and tools to document ALPR surveillance in San Diego and support community resistance."
  team: "TheFlockers (Adhav, Lucas, Perry)"
---

<!-- markdownlint-capture -->
<!-- markdownlint-disable -->
{% assign data = site.data.projects.capstone.deflock_infograph %}

<div class="hh-infograph">
  <!-- Header Section -->
  <div class="hh-header">
    <div class="hh-badge">Platform</div>
    <h1 class="hh-title">{{ data.Title }}</h1>
    <p class="hh-description">{{ data.Description }}</p>
  </div>

  <!-- Project Cards -->
  {% for topic in data.Topics %}
  <div class="hh-card">
    <div class="hh-card-grid">

      <!-- Left: Image & Status -->
      <div class="hh-visual">
        <a href="{{ site.baseurl }}{{ topic.link }}" class="hh-image-link">
          <img src="{{ site.baseurl }}/images/{{ topic.image }}" alt="{{ topic.alt }}" class="hh-image">
          <div class="hh-overlay">
            <span>View Project</span>
          </div>
        </a>
        <div class="hh-status">{{ topic.status }}</div>
        <div class="hh-team">
          <span class="hh-team-label">Project Leads</span>
          <span class="hh-team-name">{{ topic.team | join: ", " }}</span>
        </div>
      </div>

      <!-- Center: Key Points -->
      <div class="hh-content">
        <h2 class="hh-project-title">{{ topic.title }}</h2>
        <p class="hh-subtitle">{{ topic.subtitle }}</p>

        <div class="hh-keypoints">
          {% for point in topic.keyPoints %}
          <div class="hh-keypoint">
            <span class="hh-check">✓</span>
            <span>{{ point }}</span>
          </div>
          {% endfor %}
        </div>

        <div class="hh-tech-stack">
          {% for tech in topic.tech %}
          <span class="hh-tech-tag">{{ tech }}</span>
          {% endfor %}
        </div>
      </div>

      <!-- Right: Description & Impact -->
      <div class="hh-details">
        <h3 class="hh-section-title">About</h3>
        <p class="hh-about">{{ topic.description }}</p>

        <h3 class="hh-section-title">Impact</h3>
        <div class="hh-impact-list">
          {% for item in topic.impact %}
          <div class="hh-impact-item">{{ item }}</div>
          {% endfor %}
        </div>

        <div class="hh-links-list">
          {% for link in topic.links %}
          <a href="{{link.url}}" class="hh-btn">{{ link.title }}</a>>
          {% endfor %}
        </div>

        <a href="https://deflock.opencodingsociety.com" class="hh-btn">Learn More</a>
      </div>

    </div>
  </div>
  {% endfor %}
</div>
<!-- markdownlint-restore -->
