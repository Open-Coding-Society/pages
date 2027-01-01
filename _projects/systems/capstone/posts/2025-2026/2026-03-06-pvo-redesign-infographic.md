---
microblog: true
layout: post
categories: Capstone 
tags: [pvo, redesign, infographic, veterans, poway]
title: Poway Veteran's Organization Pitch
permalink: /capstone/pvo-redesign-infographic/
capstone_project:
  course: CSP
  school_year: "2025-2026"
  title: "Poway Veterans Organization"
  image: "/images/capstone/poway-veterans-logo.png"
  description: "A guided 'Need Help? Start Here' pathway for the Poway Veterans Organization — simplified assistance application, document checklist, and urgent resource directory for veterans and families."
  team: "API Pirates (Alice, Brandon, Aryan)"
---

<!-- markdownlint-capture -->
<!-- markdownlint-disable -->
{% assign data = site.data.projects.capstone.pvo_infographic %}

<div class="pv-infograph">
  <!-- Header Section -->
  <div class="pv-header">
    <div class="pv-badge">Nonprofit Website Analysis & Redesign Strategy</div>
    <h1 class="pv-title">{{ data.Title }}</h1>
    <p class="pv-description">{{ data.Description }}</p>
  </div>

  <!-- Project Cards -->
  {% for topic in data.Topics %}
{% if topic.type == "expo" %}
<div class="pv-card pv-card--expo" style="max-width: 720px; margin: 2rem auto 0;">

  <div class="pv-future-banner" style="width: 100%; box-sizing: border-box;">
    <span class="pv-future-badge" style="background: rgba(100,200,160,0.15); border-color: rgba(100,220,160,0.3); color: rgba(140,230,180,0.9);">🎖️ CTE Expo</span>
    <span class="pv-future-tagline">{{ topic.date }}</span>
  </div>

  <div style="padding: 1.8rem 2rem; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 1rem;">

    <h2 class="pv-project-title" style="font-size: 1.9rem; margin: 0;">{{ topic.title }}</h2>
    <p class="pv-subtitle" style="margin: 0;">{{ topic.subtitle }}</p>

    <p style="font-size: 0.95rem; color: rgba(255,255,255,0.75); line-height: 1.7; max-width: 540px; margin: 0;">
      {{ topic.description }}
    </p>

    <div style="display: flex; flex-wrap: wrap; justify-content: center; gap: 0.6rem;">
      {% for person in topic.stakeholders %}
        {% if person.linkedin %}
        <a href="{{ person.linkedin }}" target="_blank" rel="noopener noreferrer" class="pv-expo-person">
          👤 {{ person.name }}{% if person.org %} <span style="opacity:0.5;">· {{ person.org }}</span>{% endif %}
        </a>
        {% else %}
        <div class="pv-expo-person">
          👤 {{ person.name }}{% if person.org %} <span style="opacity:0.5;">· {{ person.org }}</span>{% endif %}
        </div>
        {% endif %}
      {% endfor %}
    </div>

    <a href="{{ topic.summaryLink }}" class="pv-learn-btn" style="font-size: 0.8rem; padding: 0.65rem 1.6rem; background: rgba(100,220,160,0.1); border-color: rgba(100,220,160,0.35); color: rgba(160,240,200,0.95);">
      Read Our Full Summary ↗
    </a>

    {% if topic.repos %}
    <div style="display: flex; flex-wrap: wrap; justify-content: center; gap: 0.6rem; margin-top: 0.25rem;">
      {% for repo in topic.repos %}
      <a href="{{ repo.url }}" target="_blank" rel="noopener noreferrer" class="pv-expo-person pv-repo-btn">
        <span>{{ repo.icon }}</span> {{ repo.label }}
      </a>
      {% endfor %}
    </div>
    {% endif %}

  </div>
</div>

    {% elsif topic.title == 'Future Features' %}
    <div class="pv-card pv-card--future">

      <div class="pv-future-banner">
        <span class="pv-future-badge">🚀 Coming Soon</span>
        <span class="pv-future-tagline">On the Roadmap</span>
      </div>

      <div class="pv-card-grid">
        <div class="pv-visual">
          <div class="pv-left-block pv-left-block--future">
            <div class="pv-before-logo-wrap">
              <img src="{{ site.baseurl }}/images/{{ topic.image }}" alt="{{ topic.alt }}" class="pv-before-logo">
            </div>
            {% if topic.powerFeatures %}
            <div class="pv-power-section">
              <div class="pv-power-eyebrow">🔭 What We're Building Next</div>
              {% for feat in topic.powerFeatures %}
              <div class="pv-power-pill pv-power-pill--future">
                <div class="pv-power-top">
                  <span class="pv-power-icon">{{ feat.icon }}</span>
                  <span class="pv-power-label">{{ feat.label }}</span>
                </div>
                <div class="pv-power-note">{{ feat.note }}</div>
              </div>
              {% endfor %}
            </div>
            {% endif %}
          </div>
        </div>
        <div class="pv-content">
          <h2 class="pv-project-title pv-project-title--future">{{ topic.title }}</h2>
          <p class="pv-subtitle">{{ topic.subtitle }}</p>
          <div class="pv-keypoints">
            {% for point in topic.keyPoints %}
            <div class="pv-keypoint">
              <span class="pv-check pv-check--future">◇</span>
              <span>{{ point }}</span>
            </div>
            {% endfor %}
          </div>
        </div>
      </div>
    </div>

    {% else %}
    <div class="pv-card">
      <div class="pv-card-grid">
        <div class="pv-visual">
          <div class="pv-left-block">
            <div class="pv-before-logo-wrap">
              <img src="{{ site.baseurl }}/images/{{ topic.image }}" alt="{{ topic.alt }}" class="pv-before-logo">
              <div class="pv-before-logo-overlay">
                {% if topic.link %}
                <a href="{{ topic.link }}" target="_blank" rel="noopener noreferrer" class="pv-before-title-link">
                  <span class="pv-before-label">LIVE SITE</span><span class="pv-before-arrow">↗</span>
                </a>
                {% endif %}
              </div>
            </div>
            {% if topic.powerFeatures %}
            <div class="pv-power-section">
              <div class="pv-power-eyebrow">✦ What We Brought to the Table</div>
              {% for feat in topic.powerFeatures %}
              <div class="pv-power-pill">
                <div class="pv-power-top">
                  <span class="pv-power-icon">{{ feat.icon }}</span>
                  <span class="pv-power-label">{{ feat.label }}</span>
                </div>
                <div class="pv-power-note">{{ feat.note }}</div>
              </div>
              {% endfor %}
            </div>
            {% endif %}
          </div>
        </div>
        <div class="pv-content">
          <h2 class="pv-project-title">{{ topic.title }}</h2>
          <p class="pv-subtitle">{{ topic.subtitle }}</p>
          <div class="pv-keypoints">
            {% for point in topic.keyPoints %}
            <div class="pv-keypoint">
              <span class="pv-check">✓</span>
              <span>{{ point }}</span>
            </div>
            {% endfor %}
          </div>
          {% if topic.gif %}
          <div class="pv-gif-wrap">
            <img src="{{ site.baseurl }}/images/{{ topic.gif }}" alt="{{ topic.alt }} preview" class="pv-gif">
          </div>
          {% endif %}
          {% if topic.new %}
          <a href="{{ topic.new }}" target="_blank" rel="noopener noreferrer" class="pv-learn-btn">Learn More ↗</a>
          {% endif %}
        </div>
      </div>
    </div>
    {% endif %}

  {% endfor %}
</div>

<style>
/* ── Card grid — wider left column ──────────────────────────── */
.pv-card-grid {
  display: grid !important;
  grid-template-columns: 520px 1fr !important;
  gap: 0 !important;
  align-items: stretch !important;
}

/* A phone has no room for a 520px column next to the text. */
@media (max-width: 768px) {
  .pv-card-grid {
    grid-template-columns: 1fr !important;
  }
}

/* ── Visual column reset ─────────────────────────────────────── */
.pv-infograph .pv-visual {
  padding: 0;
  background: none;
  border: none;
  align-items: stretch;
}

/* ── Left block: full column container ───────────────────────── */
.pv-left-block {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  border: 1px solid rgba(255, 255, 255, 0.13);
  border-radius: 16px;
  overflow: hidden;
  background: linear-gradient(170deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.02) 100%);
}

/* ── Future Features — left block accent ─────────────────────── */
.pv-left-block--future {
  border-color: rgba(255, 200, 80, 0.25);
  background: linear-gradient(170deg, rgba(255, 180, 40, 0.07) 0%, rgba(255, 255, 255, 0.02) 100%);
}

/* ── Logo banner ─────────────────────────────────────────────── */
.pv-before-logo-wrap {
  position: relative;
  width: 100%;
  height: 220px;
  flex-shrink: 0;
  background: rgba(255, 255, 255, 0.06);
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.pv-before-logo {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center;
}

.pv-before-logo-overlay {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  padding: 0.4rem 0.6rem;
  background: linear-gradient(to top, rgba(0,0,0,0.65) 0%, transparent 100%);
}

.pv-before-title-link {
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
}

.pv-before-title-link:hover .pv-before-label {
  color: #ddd;
}

.pv-before-label {
  font-size: 0.6rem;
  font-weight: 800;
  letter-spacing: 0.13em;
  color: rgba(255, 255, 255, 0.6);
  text-transform: uppercase;
  transition: color 0.2s ease;
}

.pv-before-arrow {
  font-size: 0.65rem;
  color: rgba(255, 255, 255, 0.45);
}

/* ── Power Features Section ──────────────────────────────────── */
.pv-power-section {
  padding: 1rem 1.1rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  flex: 1;
}

.pv-power-eyebrow {
  font-size: 0.75rem;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: rgba(255, 220, 100, 0.7);
  margin-bottom: 0.3rem;
}

.pv-power-pill {
  background: linear-gradient(135deg, rgba(120, 80, 255, 0.18) 0%, rgba(0, 200, 255, 0.10) 100%);
  border: 1px solid rgba(160, 120, 255, 0.35);
  border-radius: 10px;
  padding: 0.75rem 1rem;
  box-shadow:
    0 0 10px rgba(140, 100, 255, 0.18),
    0 0 24px rgba(100, 180, 255, 0.08),
    inset 0 1px 0 rgba(255, 255, 255, 0.07);
  transition: box-shadow 0.25s ease, border-color 0.25s ease, transform 0.2s ease;
  cursor: default;
}

.pv-power-pill:hover {
  box-shadow:
    0 0 18px rgba(160, 110, 255, 0.38),
    0 0 40px rgba(100, 200, 255, 0.18),
    inset 0 1px 0 rgba(255, 255, 255, 0.1);
  border-color: rgba(190, 150, 255, 0.6);
  transform: translateY(-1px);
}

/* ── Future pill variant ─────────────────────────────────────── */
.pv-power-pill--future {
  background: linear-gradient(135deg, rgba(255, 160, 40, 0.12) 0%, rgba(255, 220, 80, 0.07) 100%);
  border-color: rgba(255, 190, 80, 0.3);
  box-shadow:
    0 0 10px rgba(255, 180, 60, 0.12),
    0 0 24px rgba(255, 220, 80, 0.06),
    inset 0 1px 0 rgba(255, 255, 255, 0.07);
}

.pv-power-pill--future:hover {
  box-shadow:
    0 0 18px rgba(255, 190, 60, 0.32),
    0 0 40px rgba(255, 220, 80, 0.14),
    inset 0 1px 0 rgba(255, 255, 255, 0.1);
  border-color: rgba(255, 210, 100, 0.55);
  transform: translateY(-1px);
}

.pv-power-top {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.3rem;
}

.pv-power-icon {
  font-size: 1.2rem;
  line-height: 1;
}

.pv-power-label {
  font-size: 1rem;
  font-weight: 800;
  letter-spacing: 0.04em;
  color: rgba(220, 200, 255, 0.95);
}

.pv-power-pill--future .pv-power-label {
  color: rgba(255, 230, 160, 0.95);
}

.pv-power-note {
  font-size: 0.88rem;
  line-height: 1.45;
  color: rgba(200, 190, 255, 0.65);
  padding-left: 1.7rem;
}

.pv-power-pill--future .pv-power-note {
  color: rgba(255, 220, 150, 0.6);
}

/* ── Future card banner ──────────────────────────────────────── */
.pv-future-banner {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.55rem 1.2rem;
  background: linear-gradient(90deg, rgba(255, 180, 40, 0.12) 0%, transparent 100%);
  border-bottom: 1px solid rgba(255, 200, 80, 0.18);
  margin-bottom: 0;
}

.pv-future-badge {
  font-size: 0.7rem;
  font-weight: 800;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: rgba(255, 210, 80, 0.9);
  background: rgba(255, 200, 60, 0.15);
  border: 1px solid rgba(255, 200, 60, 0.3);
  border-radius: 20px;
  padding: 0.2rem 0.65rem;
}

.pv-future-tagline {
  font-size: 0.75rem;
  color: rgba(255, 200, 80, 0.45);
  font-style: italic;
  letter-spacing: 0.04em;
}

/* ── Future card border ──────────────────────────────────────── */
.pv-card--future {
  border-color: rgba(255, 200, 80, 0.2) !important;
}

/* ── Expo card border and banner ────────────────────────────── */
.pv-card--expo {
  border-color: rgba(100, 220, 160, 0.2) !important;
}

.pv-card--expo .pv-future-banner {
  background: linear-gradient(90deg, rgba(100, 220, 160, 0.15) 0%, rgba(100, 220, 160, 0.04) 60%, transparent 100%);
  border-bottom: 1px solid rgba(100, 220, 160, 0.18);
}

/* ── Repo buttons ────────────────────────────────────────────── */
.pv-repo-btn {
  background: rgba(255, 255, 255, 0.04);
  border-color: rgba(255, 255, 255, 0.15);
  color: rgba(255, 255, 255, 0.65);
  font-size: 0.82rem;
}

.pv-repo-btn:hover {
  background: rgba(100, 220, 160, 0.1);
  border-color: rgba(100, 220, 160, 0.3);
  color: rgba(160, 240, 200, 0.9);
}

/* ── Expo person chips ───────────────────────────────────────── */
.pv-expo-person {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.85rem;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.8);
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 999px;
  padding: 0.35rem 0.9rem;
  text-decoration: none;
  transition: background 0.2s ease, border-color 0.2s ease;
}

a.pv-expo-person:hover {
  background: rgba(100, 220, 160, 0.12);
  border-color: rgba(100, 220, 160, 0.35);
  color: rgba(160, 240, 200, 0.95);
}

/* ── Right content column ────────────────────────────────────── */
.pv-content {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.pv-project-title {
  font-size: 2.4rem;
  font-weight: 900;
  color: #fff;
  margin: 0 0 0.2rem;
  letter-spacing: -0.02em;
}

.pv-project-title--future {
  background: linear-gradient(90deg, rgba(255, 220, 100, 0.95) 0%, rgba(255, 160, 60, 0.85) 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.pv-subtitle {
  font-size: 0.92rem;
  color: rgba(255, 255, 255, 0.5);
  font-style: italic;
  margin: 0 0 1rem;
}

/* ── Key Points — 2 columns ──────────────────────────────────── */
.pv-keypoints {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.55rem 1.4rem;
  margin-bottom: 1.1rem;
}

.pv-keypoint {
  display: flex;
  gap: 0.5rem;
  align-items: flex-start;
  font-size: 0.93rem;
  line-height: 1.5;
  color: rgba(255, 255, 255, 0.85);
}

.pv-check {
  color: rgba(100, 220, 160, 0.85);
  font-weight: 700;
  flex-shrink: 0;
  margin-top: 1px;
}

.pv-check--future {
  color: rgba(255, 200, 80, 0.7);
}

/* ── GIF ─────────────────────────────────────────────────────── */
.pv-gif-wrap {
  border-radius: 10px;
  overflow: hidden;
  margin-bottom: 0.85rem;
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.pv-gif {
  width: 100%;
  display: block;
  border-radius: 10px;
  min-height: 280px;
  object-fit: cover;
}

/* ── Learn More button ───────────────────────────────────────── */
.pv-learn-btn {
  display: inline-block;
  align-self: flex-start;
  font-size: 0.75rem;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  text-decoration: none;
  color: rgba(255, 255, 255, 0.9);
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.25);
  border-radius: 8px;
  padding: 0.55rem 1.2rem;
  transition: background 0.2s ease, border-color 0.2s ease, transform 0.15s ease;
}

.pv-learn-btn:hover {
  background: rgba(255, 255, 255, 0.15);
  border-color: rgba(255, 255, 255, 0.45);
  transform: translateY(-1px);
}
</style>
<!-- markdownlint-restore -->