---
microblog: true
toc: false
layout: post
title: San Diego Lab Rats
description: Lab Rats teaches hands-on science to grades K through 8 with real scientists in Carlsbad. Their programs are strong, but the old site repeats itself and hides what parents need most. We rebuilt its structure, navigation, and styling so programs, pricing, and support are easy to find. The new site has been live since Nov 12, 2026.
permalink: /capstone/sdlabrats/
capstone_project:
  course: CSP
  school_year: "2026-2027"
  title: "San Diego Lab Rats"
  image: "/images/capstone/sdlabrats.png"
  description: "This capstone project restructures the San Diego Lab Rats website around the parent deciding whether to enroll. It removes the content that currently repeats across three separate blocks, gives each program its own comparable page, and pulls charter school funding and scholarships out of hiding so the families who need them can actually find them."
  team: "Aryan M, Pranay K, Raymond L"
  links:
    frontend: https://github.com/SDLabRats-Team/sdlabrats_frontend
    backend: https://github.com/SDLabRats-Team/sdlabrats_backend
---

<!-- markdownlint-capture -->
<!-- markdownlint-disable -->
{% assign data = site.data.projects.capstone.sdlabrats_infograph %}

<div class="labrats-infograph">
  <!-- Header Section -->
  <div class="labrats-header">
    <div class="labrats-badge">Design-Based Research Capstone</div>
    <h1 class="labrats-title">{{ data.Title }}</h1>
    <p class="labrats-description">{{ data.Description }}</p>
  </div>

  <!-- Sprint Board: live from the team's GitHub project -->
  {% if data.Board %}
  {% include ocs_kanban_board.html url=data.Board.url filter=data.Board.filter %}
  {% endif %}

  <!-- Project Cards -->
  {% for topic in data.Topics %}
  {% if topic.link contains '://' %}
    {% assign topicHref = topic.link %}
  {% else %}
    {% assign topicHref = topic.link | prepend: site.baseurl %}
  {% endif %}
  <div class="labrats-card">
    <div class="labrats-card-grid">

      <!-- Left: Image & Status -->
      <div class="labrats-visual">
        {% if topic.image %}
        <a href="{{ topicHref }}" class="labrats-image-link">
          <img src="{{ site.baseurl }}/images/{{ topic.image }}" alt="{{ topic.alt }}" class="labrats-image">
          <div class="labrats-overlay">
            <span>View Screenshot</span>
          </div>
        </a>
        {% if topic.caption %}
        <p class="labrats-subtitle">{{ topic.caption }}</p>
        {% endif %}
        {% else %}
        <div class="labrats-badge">{{ topic.phase }}</div>
        {% endif %}
        <div class="labrats-status">{{ topic.status }}</div>
        <div class="labrats-team">
          <span class="labrats-team-label">Project Leads</span>
          <span class="labrats-team-name">{{ topic.team | join: ", " }}</span>
        </div>
      </div>

      <!-- Center: Key Points -->
      <div class="labrats-content">
        <h2 class="labrats-project-title">{{ topic.title }}</h2>
        <p class="labrats-subtitle">{{ topic.subtitle }}</p>

        <div class="labrats-keypoints">
          {% for point in topic.keyPoints %}
          <div class="labrats-keypoint">
            <span class="labrats-check">✓</span>
            <span>{{ point }}</span>
          </div>
          {% endfor %}
        </div>

        <div class="labrats-tech-stack">
          {% for tech in topic.tech %}
          <span class="labrats-tech-tag">{{ tech }}</span>
          {% endfor %}
        </div>
      </div>

      <!-- Right: Description & Impact -->
      <div class="labrats-details">
        <h3 class="labrats-section-title">About</h3>
        <p class="labrats-about">{{ topic.description }}</p>

        <h3 class="labrats-section-title">Impact</h3>
        <div class="labrats-impact-list">
          {% for item in topic.impact %}
          <div class="labrats-impact-item">{{ item }}</div>
          {% endfor %}
        </div>

        <a href="{{ topicHref }}" class="labrats-btn">{{ topic.linkLabel | default: "Learn More" }}</a>
      </div>

    </div>
  </div>
  {% endfor %}

  <!-- Supporting Sections -->
  {% for section in data.Sections %}
  <div class="labrats-card">
    <h2 class="labrats-project-title">{{ section.title }}</h2>
    <p class="labrats-subtitle">{{ section.subtitle }}</p>
    <div class="labrats-impact-list">
      {% for item in section.items %}
      <div class="labrats-impact-item">{{ item }}</div>
      {% endfor %}
    </div>
  </div>
  {% endfor %}

  <!-- Following Along -->
  {% if data.Links %}
  <div class="labrats-card">
    <h2 class="labrats-project-title">{{ data.Links.title }}</h2>
    <p class="labrats-subtitle">{{ data.Links.subtitle }}</p>
    <div class="labrats-tech-stack">
      {% for item in data.Links.items %}
      <a href="{{ item.url }}" class="labrats-btn" target="_blank" rel="noopener">{{ item.label }}</a>
      {% endfor %}
    </div>
  </div>
  {% endif %}
</div>
<!-- markdownlint-restore -->

<br>

<div class="ocs__links ocs__links--wide">
    <a class="ocs__btn alert-green iridescent" href="https://sdlabrats.opencodingsociety.com" target="_blank" rel="noreferrer noopener">Live Site ↗</a>
    <a class="ocs__btn" href="https://sdlabrats-api.opencodingsociety.com" target="_blank" rel="noreferrer noopener">API ↗</a>
</div>
