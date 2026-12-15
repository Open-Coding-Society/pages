---
microblog: true
toc: false
layout: post
title: SD Auto
description: SD Auto is a full-stack intelligent routing platform that enhances daily commutes in San Diego through real-time traffic data, community hazard reporting, and AI-driven route optimization.
permalink: /capstone/sd-auto/
sticky_rank: 1
capstone_project:
  course: CSP
  school_year: "2025-2026"
  title: "SD Auto"
  description: "A full-stack intelligent routing platform that enhances daily commutes in San Diego through real-time traffic data, community hazard reporting, and AI-driven route optimization."
  team: "Ahaan, Arnav"
  links:
    frontend: "https://github.com/Ahaanv19/SD_Auto_Frontend"
    backend: "https://github.com/Ahaanv19/SD_Auto_Backend"
---

<!-- markdownlint-capture -->
<!-- markdownlint-disable -->
{% assign data = site.data.projects.capstone.sd_auto_infograph %}

<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;1,9..40,400&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">

<style>
:root {
  --sd-bg: #0f0f12;
  --sd-card: #16161a;
  --sd-card-border: #2a2a2e;
  --sd-text: #e4e4e7;
  --sd-text-muted: #a1a1aa;
  --sd-accent: #3b82f6;
  --sd-accent-soft: rgba(59, 130, 246, 0.15);
  --sd-success: #22c55e;
  --sd-tag: #27272a;
  --sd-gradient-start: #3b82f6;
  --sd-gradient-end: #06b6d4;
}

* { box-sizing: border-box; }

.sd-auto-container {
  max-width: 780px;
  margin: 0 auto;
  padding: 2rem 1.5rem;
  font-family: 'DM Sans', system-ui, -apple-system, sans-serif;
  color: var(--sd-text);
}

.sd-auto-header {
  text-align: center;
  margin-bottom: 2.5rem;
}

.sd-auto-badge {
  display: inline-block;
  padding: 0.35rem 1rem;
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  border-radius: 9999px;
  background: var(--sd-accent-soft);
  color: var(--sd-accent);
  border: 1px solid rgba(59, 130, 246, 0.3);
  margin-bottom: 1rem;
}

.sd-auto-title {
  font-size: 2.25rem;
  font-weight: 700;
  margin: 0 0 0.75rem;
  letter-spacing: -0.02em;
  background: linear-gradient(135deg, var(--sd-gradient-start), var(--sd-gradient-end));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.sd-auto-description {
  font-size: 1.0625rem;
  color: var(--sd-text-muted);
  line-height: 1.7;
  max-width: 640px;
  margin: 0 auto 1.5rem;
}

.sd-auto-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  justify-content: center;
  align-items: center;
  margin-bottom: 1rem;
}

.sd-auto-btn {
  display: inline-flex;
  align-items: center;
  padding: 0.55rem 1.25rem;
  font-size: 0.875rem;
  font-weight: 600;
  text-decoration: none;
  border-radius: 0.5rem;
  transition: all 0.2s;
}

.sd-auto-btn-primary {
  background: var(--sd-accent);
  color: #fff;
}

.sd-auto-btn-primary:hover {
  background: #2563eb;
}

.sd-auto-btn-outline {
  background: transparent;
  color: var(--sd-accent);
  border: 1px solid var(--sd-accent);
}

.sd-auto-btn-outline:hover {
  background: var(--sd-accent-soft);
}

.sd-auto-team {
  font-size: 0.875rem;
  color: var(--sd-text-muted);
  margin-bottom: 2rem;
  text-align: center;
}

.sd-auto-team strong {
  color: var(--sd-text);
}

/* Main Infographic Card */
.sd-auto-card {
  background: var(--sd-card);
  border: 1px solid var(--sd-card-border);
  border-radius: 1rem;
  overflow: hidden;
  margin-bottom: 2rem;
}

.sd-auto-card-header {
  padding: 2rem 2rem 0;
}

.sd-auto-card-title {
  font-size: 1.5rem;
  font-weight: 700;
  margin: 0 0 0.25rem;
}

.sd-auto-card-tagline {
  font-size: 1rem;
  color: var(--sd-accent);
  margin-bottom: 1.5rem;
}

.sd-auto-card-body {
  padding: 0 2rem 2rem;
}

/* Features List */
.sd-auto-features {
  list-style: none;
  padding: 0;
  margin: 0 0 1.5rem;
}

.sd-auto-features li {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  padding: 0.5rem 0;
  font-size: 0.9375rem;
  color: var(--sd-text);
  border-bottom: 1px solid rgba(255, 255, 255, 0.04);
}

.sd-auto-features li:last-child {
  border-bottom: none;
}

.sd-auto-check {
  color: var(--sd-success);
  font-weight: bold;
  flex-shrink: 0;
  margin-top: 0.1rem;
}

/* Tech Tags */
.sd-auto-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.sd-auto-tag {
  padding: 0.35rem 0.65rem;
  font-size: 0.75rem;
  font-family: 'JetBrains Mono', monospace;
  background: var(--sd-tag);
  color: var(--sd-text-muted);
  border-radius: 0.375rem;
  border: 1px solid var(--sd-card-border);
}

/* Two Column Layout */
.sd-auto-two-col {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2rem;
  margin-bottom: 2rem;
}

.sd-auto-section h3 {
  font-size: 0.875rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  margin-bottom: 0.75rem;
  color: var(--sd-text);
}

.sd-auto-section p {
  font-size: 0.9375rem;
  color: var(--sd-text-muted);
  line-height: 1.65;
}

.sd-auto-impact-list {
  list-style: none;
  padding: 0;
  margin: 0;
}

.sd-auto-impact-list li {
  padding: 0.4rem 0;
  font-size: 0.9375rem;
  color: var(--sd-text-muted);
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
}

.sd-auto-impact-list li::before {
  content: "→";
  color: var(--sd-accent);
  font-weight: bold;
  flex-shrink: 0;
}

/* Links Section */
.sd-auto-links {
  background: var(--sd-card);
  border: 1px solid var(--sd-card-border);
  border-radius: 1rem;
  padding: 1.5rem 2rem;
  margin-bottom: 2rem;
}

.sd-auto-links h3 {
  font-size: 0.875rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  margin-bottom: 1rem;
}

.sd-auto-links-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 0.75rem;
}

.sd-auto-link-card {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.65rem 1rem;
  background: var(--sd-tag);
  border: 1px solid var(--sd-card-border);
  border-radius: 0.5rem;
  text-decoration: none;
  color: var(--sd-text);
  font-size: 0.875rem;
  font-weight: 500;
  transition: all 0.2s;
}

.sd-auto-link-card:hover {
  border-color: var(--sd-accent);
  background: var(--sd-accent-soft);
}

.sd-auto-link-icon {
  font-size: 1.1rem;
}

/* Contacts Section */
.sd-auto-contacts {
  background: var(--sd-card);
  border: 1px solid var(--sd-card-border);
  border-radius: 1rem;
  padding: 1.5rem 2rem;
  margin-bottom: 2rem;
}

.sd-auto-contacts h3 {
  font-size: 0.875rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  margin-bottom: 1rem;
}

.sd-auto-contacts-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 0.75rem;
}

.sd-auto-contact-card {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 0.875rem 1.1rem;
  background: var(--sd-tag);
  border: 1px solid var(--sd-card-border);
  border-radius: 0.5rem;
}

.sd-auto-contact-name {
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--sd-text);
}

.sd-auto-contact-org {
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--sd-accent);
}

.sd-auto-contact-email {
  font-size: 0.8125rem;
  color: var(--sd-text-muted);
  text-decoration: none;
  font-family: 'JetBrains Mono', monospace;
  transition: color 0.2s;
}

.sd-auto-contact-email:hover {
  color: var(--sd-accent);
}

.sd-auto-contact-phone {
  font-size: 0.8125rem;
  color: var(--sd-text-muted);
  text-decoration: none;
  font-family: 'JetBrains Mono', monospace;
  transition: color 0.2s;
}

.sd-auto-contact-phone:hover {
  color: var(--sd-accent);
}

/* Expo Reflection Section */
.sd-auto-expo {
  background: var(--sd-card);
  border: 1px solid var(--sd-card-border);
  border-radius: 1rem;
  padding: 1.5rem 2rem;
  margin-bottom: 2rem;
}

.sd-auto-expo-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-bottom: 1.25rem;
}

.sd-auto-expo h3 {
  font-size: 0.875rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  margin-bottom: 0;
}

.sd-auto-expo-date {
  font-size: 0.75rem;
  color: var(--sd-text-muted);
  font-family: 'JetBrains Mono', monospace;
}

.sd-auto-expo-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 1rem;
  margin-bottom: 1.25rem;
}

.sd-auto-expo-block {
  background: var(--sd-tag);
  border: 1px solid var(--sd-card-border);
  border-radius: 0.5rem;
  padding: 0.875rem 1rem;
}

.sd-auto-expo-block-title {
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--sd-accent);
  margin-bottom: 0.5rem;
}

.sd-auto-expo-block ul {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.sd-auto-expo-block ul li {
  font-size: 0.85rem;
  color: var(--sd-text-muted);
  padding-left: 0.9rem;
  position: relative;
  line-height: 1.5;
}

.sd-auto-expo-block ul li::before {
  content: '→';
  position: absolute;
  left: 0;
  color: var(--sd-accent);
  font-size: 0.75rem;
}

.sd-auto-expo-panelists {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 0.25rem;
}

.sd-auto-expo-panelist {
  display: flex;
  flex-direction: column;
  background: var(--sd-accent-soft);
  border: 1px solid rgba(59,130,246,0.25);
  border-radius: 0.4rem;
  padding: 0.4rem 0.75rem;
  font-size: 0.8rem;
}

.sd-auto-expo-panelist-name {
  font-weight: 600;
  color: var(--sd-text);
}

.sd-auto-expo-panelist-org {
  font-size: 0.7rem;
  color: var(--sd-accent);
}

.sd-auto-expo-feedback {
  background: rgba(34,197,94,0.07);
  border: 1px solid rgba(34,197,94,0.2);
  border-radius: 0.5rem;
  padding: 0.875rem 1rem;
  font-size: 0.875rem;
  color: var(--sd-text-muted);
  line-height: 1.6;
  margin-top: 1rem;
}

.sd-auto-expo-feedback-label {
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--sd-success);
  margin-bottom: 0.35rem;
}

.sd-auto-expo-link {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.75rem;
  color: var(--sd-accent);
  text-decoration: none;
  margin-top: 1rem;
}

.sd-auto-expo-link:hover {
  text-decoration: underline;
}

/* Status Badge */
.sd-auto-status {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.3rem 0.75rem;
  font-size: 0.75rem;
  font-weight: 600;
  border-radius: 9999px;
  background: rgba(34, 197, 94, 0.12);
  color: var(--sd-success);
  border: 1px solid rgba(34, 197, 94, 0.25);
}

.sd-auto-status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--sd-success);
  animation: sd-pulse 2s infinite;
}

@keyframes sd-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}

@media (max-width: 600px) {
  .sd-auto-two-col {
    grid-template-columns: 1fr;
  }
  .sd-auto-title {
    font-size: 1.75rem;
  }
}
</style>

<div class="sd-auto-container">

  <!-- Header -->
  <div class="sd-auto-header">
    <div class="sd-auto-badge">Design-Based Research Capstone</div>
    <h1 class="sd-auto-title">{{ data.Title }}</h1>
    <p class="sd-auto-description">{{ data.Description }}</p>

    <div class="sd-auto-actions">
      <a href="https://github.com/Ahaanv19/SD_Auto_Frontend" target="_blank" class="sd-auto-btn sd-auto-btn-primary">View Frontend</a>
      <a href="https://github.com/Ahaanv19/SD_Auto_Backend" target="_blank" class="sd-auto-btn sd-auto-btn-outline">View Backend</a>
      {% for topic in data.Topics %}
      <span class="sd-auto-status">
        <span class="sd-auto-status-dot"></span>
        {{ topic.status }}
      </span>
      {% endfor %}
    </div>

    <p class="sd-auto-team">
      <strong>Project Leads:</strong>
      {% for topic in data.Topics %}
        {{ topic.team | join: ", " }}
      {% endfor %}
    </p>
  </div>

  <!-- Project Cards -->
  {% for topic in data.Topics %}
  <div class="sd-auto-card">
    <div class="sd-auto-card-header">
      <h2 class="sd-auto-card-title">{{ topic.title }}</h2>
      <p class="sd-auto-card-tagline">{{ topic.subtitle }}</p>
    </div>

    <div class="sd-auto-card-body">
      <!-- Key Features -->
      <ul class="sd-auto-features">
        {% for point in topic.keyPoints %}
        <li>
          <span class="sd-auto-check">✓</span>
          <span>{{ point }}</span>
        </li>
        {% endfor %}
      </ul>

      <!-- Tech Stack -->
      <div class="sd-auto-tags">
        {% for tech in topic.tech %}
        <span class="sd-auto-tag">{{ tech }}</span>
        {% endfor %}
      </div>
    </div>
  </div>

  <!-- About & Impact -->
  <div class="sd-auto-two-col">
    <div class="sd-auto-section">
      <h3>About</h3>
      <p>{{ topic.description }}</p>
    </div>

    <div class="sd-auto-section">
      <h3>Impact</h3>
      <ul class="sd-auto-impact-list">
        {% for item in topic.impact %}
        <li>{{ item }}</li>
        {% endfor %}
      </ul>
    </div>
  </div>
  {% endfor %}

  <!-- Project Links -->
  <div class="sd-auto-links">
    <h3>Project Resources</h3>
    <div class="sd-auto-links-grid">
      <a href="https://github.com/Ahaanv19/SD_Auto_Frontend" target="_blank" class="sd-auto-link-card">
        <span class="sd-auto-link-icon">🖥️</span> Frontend Repo
      </a>
      <a href="https://github.com/Ahaanv19/SD_Auto_Backend" target="_blank" class="sd-auto-link-card">
        <span class="sd-auto-link-icon">⚙️</span> Backend Repo
      </a>
      <a href="https://autonomous.opencodingsociety.com/" target="_blank" class="sd-auto-link-card">
        <span class="sd-auto-link-icon">🚀</span> Deployed Backend
      </a>
      <a href="https://github.com/users/Ahaanv19/projects/1" target="_blank" class="sd-auto-link-card">
        <span class="sd-auto-link-icon">📋</span> Kanban Board
      </a>
      <a href="https://www.figma.com/board/xwfhCP2XCuN0rcTtno0s83/Welcome-to-FigJam?node-id=0-1" target="_blank" class="sd-auto-link-card">
        <span class="sd-auto-link-icon">🎨</span> Figma Board
      </a>
    </div>
  </div>

  <!-- Interested Contacts -->
  {% if data.Contacts %}
  <div class="sd-auto-contacts">
    <h3>Interested Contacts</h3>
    <div class="sd-auto-contacts-grid">
      {% for contact in data.Contacts %}
      <div class="sd-auto-contact-card">
        <span class="sd-auto-contact-name">{{ contact.name }}</span>
        {% if contact.org and contact.org != "" %}<span class="sd-auto-contact-org">{{ contact.org }}</span>{% endif %}
        {% if contact.email %}<a href="mailto:{{ contact.email }}" class="sd-auto-contact-email">{{ contact.email }}</a>{% endif %}
        {% if contact.phone %}<a href="tel:{{ contact.phone | remove: '-' }}" class="sd-auto-contact-phone">{{ contact.phone }}</a>{% endif %}
      </div>
      {% endfor %}
    </div>
  </div>
  {% endif %}

  <!-- CTE Expo Reflection -->
  {% if data.ExpoReflection %}
  {% assign expo = data.ExpoReflection %}
  <div class="sd-auto-expo">
    <div class="sd-auto-expo-header">
      <h3>CTE Expo Reflection</h3>
      <span class="sd-auto-expo-date">{{ expo.date }}</span>
    </div>

    <div class="sd-auto-expo-grid">
      <div class="sd-auto-expo-block">
        <div class="sd-auto-expo-block-title">Preparation</div>
        <p style="font-size:0.85rem;color:var(--sd-text-muted);line-height:1.6;margin:0;">{{ expo.preparation }}</p>
      </div>

      <div class="sd-auto-expo-block">
        <div class="sd-auto-expo-block-title">Goals</div>
        <ul>
          {% for want in expo.wants %}
          <li>{{ want }}</li>
          {% endfor %}
        </ul>
      </div>

      <div class="sd-auto-expo-block">
        <div class="sd-auto-expo-block-title">Key Results</div>
        <ul>
          {% for result in expo.results %}
          <li>{{ result }}</li>
          {% endfor %}
        </ul>
      </div>

      <div class="sd-auto-expo-block">
        <div class="sd-auto-expo-block-title">Takeaways</div>
        <ul>
          {% for takeaway in expo.takeaways %}
          <li>{{ takeaway }}</li>
          {% endfor %}
        </ul>
      </div>
    </div>

    <div class="sd-auto-expo-block-title" style="margin-bottom:0.5rem;">Panelists</div>
    <div class="sd-auto-expo-panelists">
      {% for panelist in expo.panelists %}
      <div class="sd-auto-expo-panelist">
        <span class="sd-auto-expo-panelist-name">{{ panelist.name }}</span>
        <span class="sd-auto-expo-panelist-org">{{ panelist.affiliation }}</span>
      </div>
      {% endfor %}
    </div>

    <div class="sd-auto-expo-feedback">
      <div class="sd-auto-expo-feedback-label">Instructor Feedback</div>
      {{ expo.teacherFeedback }}
    </div>

    <a href="{{ expo.link }}" target="_blank" class="sd-auto-expo-link">↗ View full reflection on GitHub</a>
  </div>
  {% endif %}

</div>
<!-- markdownlint-restore -->
