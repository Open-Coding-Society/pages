---
school_year: "2025-2026"
microblog: true
toc: false
layout: post
title: Poway Neighborhood Emergency Corps
permalink: /capstone/powaynec-showcase/
sticky_rank: 1
---

<!-- markdownlint-capture -->
<!-- markdownlint-disable -->
<style>
  .powaynec-infograph {
    font-family: 'Georgia', serif;
  }

  .powaynec-badge {
    background: linear-gradient(135deg, #b22200, #ff6a00) !important;
    color: #fff8f0 !important;
    border: none !important;
  }

  .powaynec-card {
    position: relative;
    overflow: hidden;
    background: linear-gradient(160deg, #1a0a00, #2d1000) !important;
    border: 1px solid #ff4500 !important;
    box-shadow: 0 0 18px rgba(255, 80, 0, 0.3) !important;
  }

  .powaynec-card-grid {
    grid-template-columns: minmax(280px, 360px) minmax(0, 1fr) !important;
  }

  .powaynec-visual {
    background: linear-gradient(180deg, #1f0900, #3b1200) !important;
    border-right: 1px solid #ff4500 !important;
  }

  .powaynec-status {
    background: linear-gradient(135deg, #b22200, #ff6a00) !important;
    color: #fff8f0 !important;
    border: none !important;
  }

  .powaynec-team-label {
    color: #ff9a5c !important;
  }

  .powaynec-team-name {
    color: #ffd4a8 !important;
  }

  .powaynec-check {
    color: #ff4500 !important;
  }

  .powaynec-keypoint a {
    color: #ff9a5c !important;
    text-decoration: underline !important;
  }

  .powaynec-keypoint a:hover {
    color: #ffcba4 !important;
    text-decoration: underline !important;
  }

  .powaynec-keypoint span {
    color: #ffd4a8 !important;
    text-decoration: none !important;
  }

  .powaynec-feature-impact {
    color: #ffcba4 !important;
    font-size: 0.84rem !important;
    line-height: 1.45 !important;
    margin: 8px 0 0 !important;
  }

  .powaynec-org-summary {
    color: #ffd4a8 !important;
    font-size: 0.92rem !important;
    line-height: 1.55 !important;
    margin: 12px 0 0 !important;
  }

  .powaynec-team {
    margin-top: 12px !important;
  }

  .powaynec-feature-link {
    align-self: flex-start;
    color: #ff9a5c !important;
    font-size: 0.82rem !important;
    font-weight: 700 !important;
    margin-top: 8px !important;
    text-decoration: underline !important;
  }

  .powaynec-feature-links {
    display: flex !important;
    flex-wrap: wrap !important;
    gap: 10px !important;
  }

  .powaynec-keypoint img {
    width: 100% !important;
    max-width: 100% !important;
    height: auto !important;
    border-radius: 6px !important;
    margin-top: 6px !important;
    border: 1px solid #ff4500 !important;
  }

  .powaynec-keypoint {
    display: flex !important;
    flex-direction: column !important;
  }

  .powaynec-keypoints {
    display: grid !important;
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
    gap: 16px !important;
  }

  .powaynec-keypoint-heading {
    grid-column: 1 / -1 !important;
  }

  .powaynec-section-title {
    color: #ff6a00 !important;
    border-bottom: 1px solid #ff4500 !important;
  }

  .powaynec-btn {
    background: linear-gradient(135deg, #b22200, #ff6a00) !important;
    color: #fff8f0 !important;
    border: none !important;
    box-shadow: 0 0 10px rgba(255, 80, 0, 0.4) !important;
  }

  .powaynec-btn:hover {
    background: linear-gradient(135deg, #ff6a00, #ffaa00) !important;
    box-shadow: 0 0 18px rgba(255, 120, 0, 0.6) !important;
  }

  .powaynec-header {
    position: relative;
    overflow: hidden;
    background: linear-gradient(160deg, #1a0a00, #2d1000) !important;
    border: 1px solid #ff4500 !important;
    box-shadow: 0 0 18px rgba(255, 80, 0, 0.3) !important;
  }

  .powaynec-header > * {
    position: relative;
    z-index: 1;
  }

  .powaynec-content {
    background: linear-gradient(160deg, #1a0a00, #2d1000) !important;
  }

  @media (max-width: 800px) {
    .powaynec-keypoints {
      grid-template-columns: 1fr !important;
    }
  }

</style>

{% assign data = site.data.projects.capstone.powaynec_infograph %}

<div class="powaynec-infograph">
  <div class="powaynec-header">
    <div class="powaynec-badge">Design-Based Research Capstone Prototype</div>
  </div>

  {% for topic in data.Topics %}
  {% assign project_link = topic.link %}
  {% assign link_prefix = topic.link | slice: 0, 4 %}
  {% if link_prefix != 'http' %}
    {% assign project_link = site.baseurl | append: topic.link %}
  {% endif %}

  <div class="powaynec-card">
    <div class="powaynec-card-grid">
      <div class="powaynec-visual">
        <a href="{{ topic.project_link }}" class="powaynec-image-link" target="_blank" rel="noopener noreferrer">          <img src="{{ site.baseurl }}/images/{{ topic.image }}" alt="{{ topic.alt }}" class="powaynec-image">
          <div class="powaynec-overlay"><span>View Our Project</span></div>
        </a>
        <div class="powaynec-status">{{ topic.status }}</div>
        {% if topic.description %}
        <p class="powaynec-org-summary">{{ topic.description }}</p>
        {% endif %}
        <div class="powaynec-team">
          <span class="powaynec-team-label">Project Members</span>
          <span class="powaynec-team-name">{{ topic.team | join: ", " }}</span>
        </div>
      </div>

      <div class="powaynec-content">
        <p class="powaynec-subtitle">{{ topic.subtitle }}</p>
        <div class="powaynec-keypoints">
          {% for point in topic.keyPoints %}
            {% if point.title == "New Website Features:" %}
          <div class="powaynec-keypoint powaynec-keypoint-heading">
            <h3 class="powaynec-section-title">{{ point.title }}</h3>
            {% else %}
          <div class="powaynec-keypoint">
            <span class="powaynec-check">✓</span>
            <span>{{ point.title }}</span>
            {% endif %}
            {% if point.impact %}
            <p class="powaynec-feature-impact">{{ point.impact }}</p>
            {% endif %}
            {% if point.link %}
            <div class="powaynec-feature-links">
            <a href="{{ point.link }}" class="powaynec-feature-link" target="_blank" rel="noopener noreferrer">{{ point.link_label | default: "Open Feature" }}</a>
              {% if point.extra_links %}
                {% for extra_link in point.extra_links %}
                <a href="{{ extra_link.url }}" class="powaynec-feature-link" target="_blank" rel="noopener noreferrer">{{ extra_link.label }}</a>
                {% endfor %}
              {% endif %}
            </div>
            {% endif %}
            {% if point.image %}
            <img src="{{ site.baseurl }}/images/{{ point.image }}" alt="{{ point.title }}" style="width:100%; border-radius:8px; margin-top:8px;">
            {% endif %}
            {% if point.images %}
              {% for img in point.images %}
              <img src="{{ site.baseurl }}/images/{{ img }}" alt="{{ point.title }}" style="width:100%; border-radius:8px; margin-top:8px;">
              {% endfor %}
            {% endif %}
          </div>
          {% endfor %}
        </div>
        <div class="powaynec-tech-stack">
          {% for tech in topic.tech %}
          <span class="powaynec-tech-tag">{{ tech }}</span>
          {% endfor %}
        </div>
      </div>
    </div>
  </div>
  {% endfor %}
<!-- markdownlint-restore -->
