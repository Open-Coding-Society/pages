---
microblog: true
toc: false
layout: post
title: Poway Woman's Club
description: Modernizing a 65-year-old community nonprofit's web presence with member portals, online payments, and a fresh UI — while preserving the heart of the original site.
permalink: /capstone/poway-womans-club/
sticky_rank: 1
capstone_project:
  course: CSP
  school_year: "2025-2026"
  title: "Poway Woman's Club"
  image: "/images/capstone/pwc_logo.png"
  description: "Modernizing a 65-year-old community nonprofit's web presence with member portals, online payments, and a fresh UI — while preserving the heart of the original site."
  team: "Evan S, Maya D, Cyrus Z"
---

<!-- markdownlint-capture -->
<!-- markdownlint-disable -->
{% assign data = site.data.projects.capstone.pwc_infograph %}

<div class="pwc-infograph">

  <!-- Intro: logo, title, description -->
  <section class="wp-section wp-intro">
    <div class="wp-intro-head">
      <a href="{{ data.SiteUrl }}" target="_blank" rel="noopener" class="wp-header-logo-link">
        <img src="{{ site.baseurl }}/images/{{ data.Logo }}" alt="{{ data.Alt }}" class="wp-header-logo">
      </a>
      <div class="wp-intro-heading">
        <h1 class="wp-title">{{ data.Title }}</h1>
        <p class="wp-description">{{ data.Description }}</p>
        <a href="{{ data.SiteUrl }}" target="_blank" rel="noopener" class="wp-status">{{ data.Status }}</a>
      </div>
    </div>
  </section>

  <!-- Features with titles above gifs -->
  <section class="wp-section">
    <h2 class="wp-section-title">Key Features</h2>
    <div class="wp-feature-grid">
      {% for feature in data.Features %}
      <a href="{{ feature.url | default: data.SiteUrl }}" target="_blank" rel="noopener" class="wp-feature-card">
        <div class="wp-feature-body">
          <h3 class="wp-feature-title">{{ feature.title }}</h3>
          <p class="wp-feature-desc">{{ feature.description }}</p>
        </div>
        <div class="wp-feature-image-wrap">
          <img src="{{ site.baseurl }}/images/{{ feature.image }}" alt="{{ feature.title }}" class="wp-feature-image">
        </div>
        {% if feature.bullets %}
        <ul class="wp-feature-bullets">
          {% for bullet in feature.bullets %}
          <li>{{ bullet }}</li>
          {% endfor %}
        </ul>
        {% endif %}
      </a>
      {% endfor %}
    </div>
  </section>

  <!-- Tech + Impact -->
  <section class="wp-section wp-two-col">
    <div>
      <h2 class="wp-section-title">Tech & Components</h2>
      <div class="wp-tech-stack">
        {% for tech in data.Tech %}
        <span class="wp-tech-tag">{{ tech }}</span>
        {% endfor %}
      </div>
    </div>
    <div>
      <h2 class="wp-section-title">Impact</h2>
      <div class="wp-impact-list">
        {% for item in data.Impact %}
        <div class="wp-impact-item">{{ item }}</div>
        {% endfor %}
      </div>
    </div>
  </section>

  <!-- Who We Are -->
  <section class="wp-section">
    <div class="wp-about-section">
      <div class="wp-about-col">
        <h2 class="wp-section-title">Who We Are</h2>
        <p>{{ data.About.who }}</p>
        <div class="wp-team-grid">
          {% for member in data.Team %}
          <div class="wp-team-card">
            <div class="wp-team-name">{{ member.name }}</div>
            <div class="wp-team-role">{{ member.role }}</div>
            <div class="wp-team-bio">{{ member.bio }}</div>
          </div>
          {% endfor %}
        </div>
      </div>
      <div class="wp-about-col">
        <h2 class="wp-section-title">What We Built</h2>
        <p>{{ data.About.what }}</p>
      </div>
      <div class="wp-about-col">
        <h2 class="wp-section-title">Why It Matters</h2>
        <p>{{ data.About.why }}</p>
      </div>
    </div>
  </section>

</div>
<!-- markdownlint-restore -->