---
toc: false
layout: post
title: Friends of the Poway Library
description: Rebuilding the Friends of the Poway Library website with a live events calendar, volunteer portal, and donation flow.
permalink: /capstone/poway-library/
sticky_rank: 1
capstone_project:
  course: CSP
  school_year: "2025-2026"
  title: "Friends of the Poway Library"
  image: "/images/capstone/poway_library.png"
  description: "Rebuilding the Friends of the Poway Library website with a live events calendar, volunteer portal, and donation flow."
  team: "Shayan Bhatti, Arnav Pallapotu, Tanay Paranjpe"
---

<!-- markdownlint-capture -->
<!-- markdownlint-disable -->
{% assign data = site.data.projects.capstone.poway_library_infograph %}

<style>
  @import url('https://fonts.googleapis.com/css2?family=Cabin:wght@400;600;700&family=Lato:wght@300;400;700&display=swap');

  :root {
    --fopl-green:      #023b0f;
    --fopl-green-mid:  #0d5c1e;
    --fopl-green-lite: #1a7a2e;
    --fopl-green-pale: #e8f5eb;
    --fopl-gold:       #c8a030;
  }

  .fopl-ig *, .fopl-ig *::before, .fopl-ig *::after { box-sizing: border-box; }

  .fopl-ig {
    font-family: 'Lato', sans-serif;
    width: 100vw;
    position: relative;
    left: 50%;
    margin-left: -50vw;
    padding-bottom: 3rem;
  }

  /* ── Hide OCS post header ────────────────────────────────── */
  .post-header { display: none !important; }

  /* ── Plain top section ───────────────────────────────────── */
  .fopl-ig-top {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 0 0 1.5rem;
    flex-wrap: wrap;
  }

  .fopl-ig-top-logo {
    width: 64px;
    height: 64px;
    object-fit: cover;
    border-radius: 6px;
    flex-shrink: 0;
  }

  .fopl-ig-top-text h2 {
    font-family: 'Cabin', sans-serif;
    font-size: 1.4rem;
    font-weight: 700;
    color: var(--text) !important;
    margin: 0 0 4px;
    border: none;
  }

  .fopl-ig-top-text p {
    font-size: 0.88rem;
    color: var(--text) !important;
    margin: 0 0 6px;
    line-height: 1.5;
    opacity: 0.85;
  }

  .fopl-ig-top-meta {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
    font-size: 0.78rem;
    color: var(--text) !important;
    opacity: 0.7;
  }

  .fopl-ig-badge {
    display: inline-block;
    padding: 3px 10px;
    border-radius: 999px;
    border: 1px solid rgba(2,59,15,0.5);
    background: rgba(2,59,15,0.1);
    color: #1a7a2e !important;
    font-size: 0.68rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.1em;
  }

  .fopl-ig-status-live {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 3px 10px;
    border-radius: 999px;
    background: rgba(2,59,15,0.12);
    border: 1px solid rgba(2,59,15,0.4);
    color: #1a7a2e !important;
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.06em;
  }

  .fopl-ig-status-live::before {
    content: '';
    display: inline-block;
    width: 6px; height: 6px;
    border-radius: 50%;
    background: #1a7a2e;
    box-shadow: 0 0 5px #1a7a2e;
  }

  /* ── Inner wrapper ───────────────────────────────────────── */
  .fopl-ig-inner {
    max-width: 1100px;
    margin: 0 auto;
    padding: 0 24px;
  }

  /* ── Main Card ───────────────────────────────────────────── */
  .fopl-ig-card {
    background: #1e2a1e;
    border: 1px solid rgba(255,255,255,0.1);
    border-top: 4px solid #1a7a2e;
    border-radius: 6px;
    box-shadow: 0 2px 12px rgba(0,0,0,0.3);
    margin-top: 2rem;
    overflow: hidden;
  }

  .fopl-ig-card-grid {
    display: grid;
    grid-template-columns: 200px 1fr 1fr;
  }

  @media (max-width: 860px) { .fopl-ig-card-grid { grid-template-columns: 1fr; } }

  .fopl-ig-visual {
    background: #023b0f;
    padding: 24px 16px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
  }

  .fopl-ig-img {
    width: 120px; height: 120px;
    border-radius: 8px;
    object-fit: cover;
    border: 3px solid rgba(255,255,255,0.25);
  }

  .fopl-ig-status-tag {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    background: rgba(255,255,255,0.1);
    border: 1px solid rgba(255,255,255,0.25);
    color: var(--text) !important;
    border-radius: 999px;
    padding: 3px 10px;
    font-size: 0.74rem;
    font-weight: 700;
    text-transform: uppercase;
  }

  .fopl-ig-status-tag::before {
    content: '';
    width: 6px; height: 6px;
    border-radius: 50%;
    background: #5dde7a;
    box-shadow: 0 0 5px #5dde7a;
  }

  .fopl-ig-team {
    text-align: center;
    color: var(--text) !important;
    font-size: 0.78rem;
    line-height: 1.6;
    opacity: 0.85;
  }

  .fopl-ig-team-label {
    display: block;
    font-size: 0.66rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    opacity: 0.6;
    margin-bottom: 3px;
  }

  .fopl-ig-links { display: flex; flex-direction: column; gap: 7px; width: 100%; }

  .fopl-ig-link-btn {
    display: block;
    text-align: center;
    padding: 7px 10px;
    border-radius: 4px;
    font-size: 0.76rem;
    font-weight: 700;
    text-decoration: none;
    transition: background 0.18s;
  }

  .fopl-ig-link-btn.primary { background: #023b0f; color: var(--text) !important; border: 1px solid rgba(255,255,255,0.15); }
  .fopl-ig-link-btn.primary:hover { background: #0d5c1e; }
  .fopl-ig-link-btn.secondary { background: #023b0f; color: var(--text) !important; border: 1px solid rgba(255,255,255,0.15); }
  .fopl-ig-link-btn.secondary:hover { background: #0d5c1e; }

  .fopl-ig-center {
    padding: 24px;
    border-right: 1px solid rgba(255,255,255,0.08);
  }

  .fopl-ig-project-title {
    font-family: 'Cabin', sans-serif;
    font-size: 1.15rem;
    font-weight: 700;
    color: var(--text) !important;
    margin: 0 0 3px;
  }

  .fopl-ig-subtitle {
    font-size: 0.83rem;
    color: var(--text) !important;
    opacity: 0.65;
    margin: 0 0 14px;
    font-style: italic;
  }

  .fopl-ig-section-label {
    font-size: 0.66rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.12em;
    color: var(--text) !important;
    opacity: 0.5;
    border-bottom: 1px solid rgba(255,255,255,0.1);
    padding-bottom: 3px;
    margin: 0 0 10px;
  }

  .fopl-ig-keypoints { list-style: none; padding: 0; margin: 0 0 16px; }

  .fopl-ig-keypoints li {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    font-size: 0.83rem;
    line-height: 1.5;
    color: var(--text) !important;
    padding: 4px 0;
    border-bottom: 1px solid rgba(255,255,255,0.06);
  }

  .fopl-ig-keypoints li:last-child { border-bottom: none; }

  .fopl-ig-check {
    flex-shrink: 0;
    width: 16px; height: 16px;
    background: #1a7a2e;
    color: #fff !important;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 0.55rem;
    font-weight: 900;
    margin-top: 2px;
  }

  .fopl-ig-tech-stack { display: flex; flex-wrap: wrap; gap: 5px; }

  .fopl-ig-tech-tag {
    padding: 2px 8px;
    background: #2d3a2d;
    color: var(--text) !important;
    border: 1px solid rgba(255,255,255,0.12);
    border-radius: 3px;
    font-size: 0.7rem;
    font-weight: 700;
  }

  .fopl-ig-right { padding: 24px; }

  .fopl-ig-about {
    font-size: 0.85rem;
    line-height: 1.6;
    color: var(--text) !important;
    margin: 0 0 18px;
  }

  .fopl-ig-impact-list { list-style: none; padding: 0; margin: 0; }

  .fopl-ig-impact-item {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    font-size: 0.82rem;
    line-height: 1.45;
    padding: 5px 0;
    border-bottom: 1px solid rgba(255,255,255,0.06);
    color: var(--text) !important;
  }

  .fopl-ig-impact-item:last-child { border-bottom: none; }

  .fopl-ig-impact-dot {
    flex-shrink: 0;
    width: 5px; height: 5px;
    border-radius: 50%;
    background: #1a7a2e;
    margin-top: 7px;
  }

  /* ── Section Header ──────────────────────────────────────── */
  .fopl-ig-section-header {
    font-family: 'Cabin', sans-serif;
    font-size: 1rem;
    font-weight: 700;
    color: var(--text) !important;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    margin: 2rem 0 1rem;
    padding-bottom: 6px;
    border-bottom: 2px solid rgba(255,255,255,0.15);
  }

  /* ── Features Grid ───────────────────────────────────────── */
  .fopl-ig-features-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    grid-auto-rows: minmax(80px, auto);
    gap: 10px;
  }

  .fopl-ig-features-grid.fopl-ig-planned-grid {
    grid-auto-rows: minmax(100px, auto);
  }

  @media (max-width: 860px) { .fopl-ig-features-grid { grid-template-columns: repeat(3, 1fr); } }
  @media (max-width: 480px) { .fopl-ig-features-grid { grid-template-columns: repeat(2, 1fr); } }

  .fopl-ig-feature-card {
    background: #1e2e1e;
    border: 1px solid rgba(26,122,46,0.3);
    border-top: 3px solid #1a7a2e;
    border-radius: 5px;
    padding: 10px;
    box-shadow: 0 1px 5px rgba(0,0,0,0.2);
    height: 100%;
    text-decoration: none;
    display: block;
  }

  a.fopl-ig-feature-card:hover {
    border-color: rgba(26,122,46,0.7);
    background: #243424;
    box-shadow: 0 3px 10px rgba(0,0,0,0.3);
  }

  .fopl-ig-feature-title {
    font-family: 'Cabin', sans-serif;
    font-size: 0.72rem;
    font-weight: 700;
    color: var(--text) !important;
    margin: 0 0 3px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .fopl-ig-feature-desc {
    font-size: 0.7rem;
    line-height: 1.4;
    color: var(--text) !important;
    opacity: 0.75;
    margin: 0;
  }

  /* ── Planned badge ───────────────────────────────────────── */
  .fopl-ig-planned-badge {
    display: inline-block;
    font-size: 0.66rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    color: #c8a030 !important;
    background: rgba(200,160,48,0.1);
    border: 1px solid #c8a030;
    border-radius: 3px;
    padding: 2px 7px;
    margin-bottom: 7px;
  }

  /* ── Footer ──────────────────────────────────────────────── */
  .fopl-ig-footer {
    background: #1a2a1a;
    color: var(--text) !important;
    text-align: center;
    padding: 20px 24px;
    margin-top: 2.5rem;
    font-size: 0.82rem;
    width: 100vw;
    position: relative;
    left: 50%;
    margin-left: -50vw;
  }

  .fopl-ig-footer a { color: rgba(255,255,255,0.9) !important; text-decoration: underline; }
  .fopl-ig-footer a:hover { color: #fff !important; }

  /* ── Shared panel wrapper ─────────────────────────────────── */
  .fopl-panel-wrap {
    width: 100vw;
    position: relative;
    left: 50%;
    margin-left: -50vw;
    font-family: 'Lato', sans-serif;
  }
  .fopl-panel-inner {
    max-width: 1100px;
    margin: 0 auto;
    padding: 0 24px 3rem;
  }

  /* ── Section heading ─────────────────────────────────────── */
  .fopl-section-heading {
    font-family: 'Cabin', sans-serif;
    font-size: 1rem;
    font-weight: 700;
    color: var(--text) !important;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    margin: 2.5rem 0 1rem;
    padding: 2px 0 2px 14px;
    border: none;
    border-left: 4px solid #1a7a2e;
  }

  /* ── Cards ───────────────────────────────────────────────── */
  .fopl-card {
    background: #1e2a1e;
    border: 1px solid rgba(255,255,255,0.1);
    border-top: 4px solid #1a7a2e;
    border-radius: 6px;
    box-shadow: 0 2px 12px rgba(0,0,0,0.3);
    padding: 20px 24px;
    margin-bottom: 1rem;
  }
  .fopl-card-gold {
    border-top-color: #c8a030;
  }

  /* ── Survey row ──────────────────────────────────────────── */
  .fopl-survey-row {
    display: flex;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 1rem;
  }
  .fopl-rating-chip {
    display: flex;
    align-items: center;
    gap: 10px;
    background: #243424;
    border: 1px solid rgba(26,122,46,0.35);
    border-radius: 6px;
    padding: 10px 16px;
    flex: 1;
    min-width: 220px;
  }
  .fopl-rating-score {
    font-family: 'Cabin', sans-serif;
    font-size: 2rem;
    font-weight: 700;
    color: #5dde7a !important;
    line-height: 1;
    flex-shrink: 0;
  }
  .fopl-rating-label {
    font-size: 0.82rem;
    line-height: 1.4;
    color: var(--text) !important;
    opacity: 0.85;
  }
  .fopl-rating-count {
    display: block;
    font-size: 0.7rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    opacity: 0.55;
    margin-bottom: 2px;
  }

  /* ── Sub-label ───────────────────────────────────────────── */
  .fopl-sub-label {
    font-size: 0.66rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.12em;
    color: var(--text) !important;
    opacity: 0.5;
    border-bottom: 1px solid rgba(255,255,255,0.1);
    padding-bottom: 3px;
    margin: 0 0 10px;
  }

  /* ── Pill list (favorite features) ──────────────────────── */
  .fopl-pill-list {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
    margin: 0 0 4px;
    padding: 0;
    list-style: none;
  }
  .fopl-pill {
    padding: 4px 12px;
    background: rgba(26,122,46,0.18);
    border: 1px solid rgba(26,122,46,0.45);
    border-radius: 999px;
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--text) !important;
  }

  /* ── Suggestion cards ────────────────────────────────────── */
  .fopl-suggestions-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 10px;
  }
  @media (max-width: 640px) { .fopl-suggestions-grid { grid-template-columns: 1fr; } }

  .fopl-suggestion-card {
    background: #1e2e1e;
    border: 1px solid rgba(200,160,48,0.25);
    border-left: 4px solid #c8a030;
    border-radius: 5px;
    padding: 12px 14px;
  }
  .fopl-suggestion-title {
    font-family: 'Cabin', sans-serif;
    font-size: 0.8rem;
    font-weight: 700;
    color: #c8a030 !important;
    margin: 0 0 5px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .fopl-suggestion-desc {
    font-size: 0.8rem;
    line-height: 1.5;
    color: var(--text) !important;
    opacity: 0.82;
    margin: 0;
  }

  /* ── Future students section ─────────────────────────────── */
  .fopl-future-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  @media (max-width: 700px) { .fopl-future-grid { grid-template-columns: 1fr; } }

  .fopl-future-card {
    background: #1e2a1e;
    border: 1px solid rgba(255,255,255,0.09);
    border-top: 3px solid #1a7a2e;
    border-radius: 5px;
    padding: 14px 16px;
  }
  .fopl-future-card-title {
    font-family: 'Cabin', sans-serif;
    font-size: 0.82rem;
    font-weight: 700;
    color: var(--text) !important;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    margin: 0 0 8px;
  }
  .fopl-future-list {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  .fopl-future-list li {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    font-size: 0.8rem;
    line-height: 1.5;
    color: var(--text) !important;
    padding: 4px 0;
    border-bottom: 1px solid rgba(255,255,255,0.06);
    opacity: 0.88;
  }
  .fopl-future-list li:last-child { border-bottom: none; }
  .fopl-future-dot {
    flex-shrink: 0;
    width: 8px; height: 8px;
    border-radius: 50%;
    background: #5dde7a;
    margin-top: 6px;
  }
  .fopl-future-dot-gold {
    background: #c8a030;
  }

  .fopl-link-row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 10px;
  }
  .fopl-link-btn {
    display: inline-block;
    padding: 7px 14px;
    background: #023b0f;
    border: 1px solid rgba(255,255,255,0.15);
    border-radius: 4px;
    font-size: 0.76rem;
    font-weight: 700;
    color: var(--text) !important;
    text-decoration: none;
    transition: background 0.18s;
  }
  .fopl-link-btn:hover { background: #0d5c1e; }

  .fopl-note-box {
    background: rgba(200,160,48,0.07);
    border: 1px solid rgba(200,160,48,0.3);
    border-left: 4px solid #c8a030;
    border-radius: 4px;
    padding: 10px 14px;
    font-size: 0.8rem;
    line-height: 1.55;
    color: var(--text) !important;
    opacity: 0.88;
    margin-top: 10px;
  }
</style>

{% for topic in data.Topics %}
<div class="fopl-ig">

  <div class="fopl-ig-inner">

    <!-- Plain top: logo, title, goal, team -->
    <div class="fopl-ig-top">
      <img src="{{ site.baseurl }}/images/capstone/poway_library.png" alt="FOPL logo" class="fopl-ig-top-logo">
      <div class="fopl-ig-top-text">
        <h2>{{ data.Title }}</h2>
        <p>{{ data.Description }}</p>
        <div class="fopl-ig-top-meta">
          <span class="fopl-ig-status-live">{{ topic.status }}</span>
          <span class="fopl-ig-badge">Design-Based Research Capstone · CSH · Prototype</span>
          <span>Team: {{ topic.team | join: " · " }}</span>
        </div>
      </div>
    </div>

    <!-- Main Card -->
    <div class="fopl-ig-card">
      <div class="fopl-ig-card-grid">

        <!-- Left -->
        <div class="fopl-ig-visual">
          <img src="{{ site.baseurl }}/images/{{ topic.image }}" alt="{{ topic.alt }}" class="fopl-ig-img">
          <div class="fopl-ig-status-tag">{{ topic.status }}</div>
          <div class="fopl-ig-team">
            <span class="fopl-ig-team-label">Team</span>
            {{ topic.team | join: " · " }}
          </div>
          <div class="fopl-ig-links">
            <a href="https://fopl.opencodingsociety.com/home" target="_blank" rel="noopener" class="fopl-ig-link-btn primary">FOPL Website</a>
          </div>
        </div>

        <!-- Center: Key Points + Tech -->
        <div class="fopl-ig-center">
          <h2 class="fopl-ig-project-title">{{ topic.title }}</h2>
          <p class="fopl-ig-subtitle">{{ topic.subtitle }}</p>

        </div>

        <!-- Right: Before/After + Impact -->
        <div class="fopl-ig-right">
          <div class="fopl-ig-section-label">Before</div>
          <ul class="fopl-ig-impact-list" style="margin-bottom:14px;">
            {% for item in topic.before %}
            <li class="fopl-ig-impact-item">
              <span class="fopl-ig-impact-dot" style="background:#c0392b;"></span>
              <span>{{ item }}</span>
            </li>
            {% endfor %}
          </ul>

          <div class="fopl-ig-section-label">After</div>
          <ul class="fopl-ig-impact-list">
            {% for item in topic.after %}
            <li class="fopl-ig-impact-item">
              <span class="fopl-ig-impact-dot"></span>
              <span>{{ item }}</span>
            </li>
            {% endfor %}
          </ul>
        </div>

      </div>
    </div>

    <!-- Live Features -->
    <h2 class="fopl-ig-section-header">Live Features</h2>
    <div class="fopl-ig-features-grid">

      <a href="https://fopl.opencodingsociety.com/catalog" target="_blank" rel="noopener" class="fopl-ig-feature-card">
        <h3 class="fopl-ig-feature-title">Used Book Catalog</h3>
        <p class="fopl-ig-feature-desc">Browse and search the used bookstore inventory before you visit.</p>
      </a>


      <a href="https://fopl.opencodingsociety.com/puzzles" target="_blank" rel="noopener" class="fopl-ig-feature-card">
        <h3 class="fopl-ig-feature-title">Gamification Hub</h3>
        <p class="fopl-ig-feature-desc">Play six library-themed games that make the site worth revisiting.</p>
      </a>

      <a href="https://fopl.opencodingsociety.com/login" target="_blank" rel="noopener" class="fopl-ig-feature-card">
        <h3 class="fopl-ig-feature-title">Accounts + Login</h3>
        <p class="fopl-ig-feature-desc">Create an account to save preferences and track your activity.</p>
      </a>

      <a href="https://fopl.opencodingsociety.com/profile" target="_blank" rel="noopener" class="fopl-ig-feature-card">
        <h3 class="fopl-ig-feature-title">User Profiles</h3>
        <p class="fopl-ig-feature-desc">View your game stats, XP level, and reading history in one place.</p>
      </a>

      <a href="https://fopl.opencodingsociety.com/calendar" target="_blank" rel="noopener" class="fopl-ig-feature-card">
        <h3 class="fopl-ig-feature-title">Events Calendar</h3>
        <p class="fopl-ig-feature-desc">See all upcoming library events without leaving the site.</p>
      </a>

      <a href="https://fopl.opencodingsociety.com/news" target="_blank" rel="noopener" class="fopl-ig-feature-card">
        <h3 class="fopl-ig-feature-title">Newsletter Archive</h3>
        <p class="fopl-ig-feature-desc">Read past FOPL newsletters with a built-in PDF viewer.</p>
      </a>

      <a href="https://fopl.opencodingsociety.com/history" target="_blank" rel="noopener" class="fopl-ig-feature-card">
        <h3 class="fopl-ig-feature-title">History + Timeline</h3>
        <p class="fopl-ig-feature-desc">Explore the library's story through an interactive timeline since 1971.</p>
      </a>

      <a href="https://fopl.opencodingsociety.com/volunteer" target="_blank" rel="noopener" class="fopl-ig-feature-card">
        <h3 class="fopl-ig-feature-title">Volunteer Dashboard</h3>
        <p class="fopl-ig-feature-desc">Volunteers can manage books, events, and users from one panel.</p>
      </a>

      <a href="https://fopl.opencodingsociety.com/contact" target="_blank" rel="noopener" class="fopl-ig-feature-card">
        <h3 class="fopl-ig-feature-title">Contact + Map</h3>
        <p class="fopl-ig-feature-desc">Find hours, location, and ways to get involved all in one place.</p>
      </a>

      <a href="https://fopl.opencodingsociety.com/catalog" target="_blank" rel="noopener" class="fopl-ig-feature-card">
        <h3 class="fopl-ig-feature-title">Book Scan: Add to Catalog</h3>
        <p class="fopl-ig-feature-desc">Scan a barcode to instantly add a book — title, author, and cover pulled automatically via ISBN lookup.</p>
      </a>

    </div>

    <!-- Planned Features -->
    <h2 class="fopl-ig-section-header" style="border-bottom-color:#c8a030;">Planned Features</h2>

    <div class="fopl-ig-features-grid fopl-ig-planned-grid">

      <div class="fopl-ig-feature-card" style="border-left:4px solid #c8a030;">
        <span class="fopl-ig-planned-badge">Coming Soon</span>
        <h3 class="fopl-ig-feature-title">Donation Flow</h3>
        <p class="fopl-ig-feature-desc">Choose a preset amount and donate directly from the site, no redirects or third-party forms.</p>
      </div>

      <div class="fopl-ig-feature-card" style="border-left:4px solid #c8a030;">
        <span class="fopl-ig-planned-badge">Coming Soon</span>
        <h3 class="fopl-ig-feature-title">Book Scan: Remove on Sale</h3>
        <p class="fopl-ig-feature-desc">Scan at checkout to remove the book and sync inventory in real time.</p>
      </div>

      <div class="fopl-ig-feature-card" style="border-left:4px solid #c8a030;">
        <span class="fopl-ig-planned-badge">Coming Soon</span>
        <h3 class="fopl-ig-feature-title">AI Chatbot</h3>
        <p class="fopl-ig-feature-desc">Conversational assistant to help visitors find books, events, and resources.</p>
      </div>

      <div class="fopl-ig-feature-card" style="border-left:4px solid #c8a030;">
        <span class="fopl-ig-planned-badge">Coming Soon</span>
        <h3 class="fopl-ig-feature-title">User Persona</h3>
        <p class="fopl-ig-feature-desc">A personalized hub that learns your reading tastes, tracks your favorites, and tailors the site experience to you.</p>
      </div>

    </div>

  </div>


</div>
{% endfor %}

<!-- ════════════════════════════════════════════════════════════
     PRESENTATION FEEDBACK
     ═══════════════════════════════════════════════════════════ -->
<div class="fopl-panel-wrap">
  <div class="fopl-panel-inner">

    <h2 class="fopl-section-heading">Stakeholder Presentation Feedback</h2>
    <p style="font-size:0.85rem; color:var(--text); opacity:0.75; margin:0 0 1.2rem; font-family:'Lato',sans-serif;">
      Collected from FOPL representatives and community members at our capstone presentation.
    </p>

    <!-- Survey results -->
    <div class="fopl-card">
      <div class="fopl-sub-label">Post-Presentation Survey &mdash; 3 Respondents &middot; Rated out of 5</div>
      <div class="fopl-survey-row">
        <div class="fopl-rating-chip">
          <div class="fopl-rating-score">5</div>
          <div class="fopl-rating-label">
            <span class="fopl-rating-count">1 respondent</span>
            "Amazing, and really worth attending."
          </div>
        </div>
        <div class="fopl-rating-chip">
          <div class="fopl-rating-score" style="color:#c8a030 !important;">4</div>
          <div class="fopl-rating-label">
            <span class="fopl-rating-count">2 respondents</span>
            "Very interesting, and a great experience."
          </div>
        </div>
      </div>

      <div class="fopl-sub-label">Favorite Features (from responses)</div>
      <ul class="fopl-ig-keypoints">
        <li><span class="fopl-ig-check">✓</span><span>Flip tiles → linked pages</span></li>
        <li><span class="fopl-ig-check">✓</span><span>Volunteer application system</span></li>
        <li><span class="fopl-ig-check">✓</span><span>Gamification Hub</span></li>
        <li><span class="fopl-ig-check">✓</span><span>Used book catalog</span></li>
      </ul>
    </div>

    <!-- Stakeholder suggestions -->
    <div class="fopl-sub-label" style="margin-top:1.2rem;">Suggestions &amp; Requests from Stakeholders</div>
    <div class="fopl-suggestions-grid">

      <div class="fopl-suggestion-card">
        <p class="fopl-suggestion-title">DVD Catalog Support</p>
        <p class="fopl-suggestion-desc">Extend the catalog to include DVDs using UPC codes as the identifier, similar to ISBN for books.</p>
      </div>

      <div class="fopl-suggestion-card">
        <p class="fopl-suggestion-title">Social Media Integration</p>
        <p class="fopl-suggestion-desc">Pull Instagram posts automatically so visitors see the latest announcements without manual duplication.</p>
      </div>

      <div class="fopl-suggestion-card">
        <p class="fopl-suggestion-title">Email Notifications for Admin Applications</p>
        <p class="fopl-suggestion-desc">Send an email when a volunteer application is submitted, rather than requiring a site login to check.</p>
      </div>

      <div class="fopl-suggestion-card">
        <p class="fopl-suggestion-title">Games as a Gateway to Reading</p>
        <p class="fopl-suggestion-desc">Expand the gamification hub — stakeholders want more games to build curiosity before presenting books.</p>
      </div>

    </div>

  </div>
</div>

<!-- ════════════════════════════════════════════════════════════
     FOR FUTURE STUDENTS
     ═══════════════════════════════════════════════════════════ -->
<div class="fopl-panel-wrap">
  <div class="fopl-panel-inner">

    <h2 class="fopl-section-heading" style="border-left-color:#c8a030;">Future Students</h2>
    <p style="font-size:0.85rem; color:var(--text); opacity:0.75; margin:0 0 1.2rem; font-family:'Lato',sans-serif;">
      Built by Boolean-Boyz (2025–2026). Here’s what the next team needs to pick it up and keep building.
    </p>

    <div class="fopl-future-grid">

      <!-- Getting started -->
      <div class="fopl-future-card">
        <p class="fopl-future-card-title">Getting Started</p>
        <ul class="fopl-future-list">
          <li><span class="fopl-future-dot"></span>Clone <a href="https://github.com/Boolean-Boyz/bb-pages" target="_blank" rel="noopener" style="color:#5dde7a;">bb-pages</a> (frontend) and <a href="https://github.com/Boolean-Boyz/bb-flask" target="_blank" rel="noopener" style="color:#5dde7a;">bb-flask</a> (backend)</li>
          <li><span class="fopl-future-dot"></span>Frontend: <code style="font-size:0.75rem;">bundle exec jekyll serve</code> &mdash; requires Ruby + Bundler</li>
          <li><span class="fopl-future-dot"></span>Backend: <code style="font-size:0.75rem;">python main.py</code> locally &mdash; deployed on AWS EC2 via Docker Compose with Nginx as a reverse proxy</li>
        </ul>
        <div class="fopl-link-row">
          <a href="https://github.com/Boolean-Boyz/bb-pages" target="_blank" rel="noopener" class="fopl-link-btn">Frontend</a>
          <a href="https://github.com/Boolean-Boyz/bb-flask" target="_blank" rel="noopener" class="fopl-link-btn">Backend</a>
          <a href="https://github.com/orgs/Boolean-Boyz/repositories" target="_blank" rel="noopener" class="fopl-link-btn">All Repos</a>
        </div>
      </div>

      <!-- Site audit -->
      <div class="fopl-future-card">
        <p class="fopl-future-card-title">How We Found Features to Build</p>
        <ul class="fopl-future-list">
          <li><span class="fopl-future-dot"></span>Start by going through the live FOPL site page by page — note anything missing, confusing, or incomplete compared to what a real library site should offer</li>
          <li><span class="fopl-future-dot"></span>Compare their original site to ours and identify gaps that still exist — that’s your backlog</li>
        </ul>
      </div>

      <!-- Iterate with teacher -->
      <div class="fopl-future-card">
        <p class="fopl-future-card-title">Iterate with Your Teacher</p>
        <ul class="fopl-future-list">
          <li><span class="fopl-future-dot fopl-future-dot-gold"></span>Don’t build for weeks in isolation — show your teacher progress every sprint and adjust direction early</li>
          <li><span class="fopl-future-dot fopl-future-dot-gold"></span>Use live reviews to validate that what you’re building actually solves the stakeholder’s problem, not just what sounded good in planning</li>
          <li><span class="fopl-future-dot fopl-future-dot-gold"></span>Treat teacher feedback the same as stakeholder feedback — it’s the fastest way to catch scope creep before it costs you a sprint</li>
        </ul>
      </div>

      <!-- Stakeholder re-engagement -->
      <div class="fopl-future-card">
        <p class="fopl-future-card-title">Re-engaging with FOPL</p>
        <ul class="fopl-future-list">
          <li><span class="fopl-future-dot"></span>Find FOPL contacts directly through their website or by visiting the library at 13137 Poway Rd, Poway CA 92064</li>
          <li><span class="fopl-future-dot"></span>Reference the 2025–2026 Boolean-Boyz project — they know it and have opinions on what to build next</li>
          <li><span class="fopl-future-dot"></span>Top requests: DVD catalog, Instagram feed, email alerts for admin applications</li>
        </ul>
      </div>

    </div>

    <div class="fopl-note-box">
      <strong>Where to focus first:</strong> Walk through the live site, identify what’s still rough, and bring a prioritized list to your teacher at the start of sprint 1. The stakeholder top requests (games, email alerts, DVD catalog) are good starting points — but what you find in a real site audit may surface something more impactful.
    </div>

  </div>
</div>

<div class="fopl-ig-footer">
  <strong>Boolean-Boyz · Friends of the Poway Library Capstone</strong><br>
  <a href="https://github.com/Boolean-Boyz/bb-pages" target="_blank" rel="noopener">Frontend</a>
  &nbsp;·&nbsp;
  <a href="https://github.com/Boolean-Boyz/bb-flask" target="_blank" rel="noopener">Backend</a>
  &nbsp;·&nbsp;
  13137 Poway Rd, Poway CA 92064
</div>
<!-- markdownlint-restore -->
