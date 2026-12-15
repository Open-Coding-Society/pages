---
microblog: true
toc: false
layout: post
title: American Cancer Society Website
permalink: /capstone/acscancer/
sticky_rank: 1
capstone_project:
  course: CSP
  school_year: "2025-2026"
  title: "ACS Cancer Infograph"
  image: "/images/capstone/acs_logo.png"
  description: "Interactive human-body diagram consolidating ACS cancer information into one visual interface, letting users navigate by body region."
  team: "Aashika, Anwita, Varada"
---


<!-- markdownlint-capture -->
<!-- markdownlint-disable -->
{% assign data = site.data.projects.capstone.acs-cancer-infograph %}
{% assign topic = data.Topics[0] %}

<style>
  /* ACS Cancer Infographic */
  .acs-infograph {
    color: #f6f8ff;
    padding: 1.5rem 0 2.2rem;
  }

  .acs-header {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 0.75rem;
    margin-bottom: 1.4rem;
    padding-bottom: 1.2rem;
    /* reset global infograph header styles */
    background: none !important;
    border: none !important;
    border-radius: 0 !important;
    padding: 0 0 1.2rem !important;
  }
  .acs-logo {
    width: 245px;
    height: 245px;
    object-fit: contain;
    border-radius: 24px;
    padding: 0.4rem;
  }
  .acs-tagline {
    font-size: 1.32rem;
    font-weight: 600;
    color: #d2dcff;
    margin: 0;
    letter-spacing: 0.02em;
  }
  .acs-site-link {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 0.88rem;
    font-weight: 700;
    letter-spacing: 0.01em;
    color: #1b3f78;
    background: linear-gradient(135deg, #ffd2e6 0%, #ffbad8 100%);
    border: 1px solid rgba(255, 255, 255, 0.45);
    border-radius: 999px;
    padding: 0.48rem 1rem;
    text-decoration: none;
    box-shadow: 0 6px 20px rgba(255, 149, 186, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.55);
    transition: transform 0.2s, box-shadow 0.2s, filter 0.2s;
  }
  .acs-site-link:hover {
    transform: translateY(-1px);
    filter: brightness(1.03);
    box-shadow: 0 10px 24px rgba(255, 149, 186, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.58);
  }
  .acs-site-link:active {
    transform: translateY(0);
    box-shadow: 0 5px 14px rgba(255, 149, 186, 0.34), inset 0 1px 0 rgba(255, 255, 255, 0.48);
  }
  .acs-head-links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    justify-content: center;
  }
  .acs-issue-link {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 0.82rem;
    font-weight: 700;
    color: #f6f8ff;
    background: rgba(255,255,255,0.1);
    border: 1px solid rgba(255,255,255,0.2);
    border-radius: 999px;
    padding: 0.44rem 1rem;
    text-decoration: none;
    transition: background 0.2s, transform 0.2s;
  }
  .acs-issue-link:hover {
    background: rgba(255,255,255,0.16);
    transform: translateY(-1px);
  }
  .acs-title {
    font-size: 1.95rem;
    font-weight: 800;
    color: #ffffff;
    margin: 0 0 0.15rem;
    line-height: 1.15;
  }
  .acs-subtitle-tag {
    font-size: 0.95rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: #d2dcff;
    margin: 0;
  }

  .acs-section-label {
     font-size: 1.08rem;
    font-weight: 800;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: #edf2ff;
     text-align: center;
    margin-bottom: 0.75rem;
  }
  .acs-section-label--compact {
    font-size: 0.96rem;
    margin-bottom: 0.6rem;
  }

  /* Overview cards */
  .acs-overview-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1.15rem;
    margin-bottom: 1.75rem;
    position: relative;
  }
  .acs-overview-grid::after {
    display: none;
  }
  .acs-info-card {
    padding: 0.22rem 0.4rem;
    background: rgba(255,255,255,0.03) !important;
    border: 1px solid rgba(255,255,255,0.2) !important;
    border-radius: 10px !important;
    box-shadow: none !important;
    transition: border-color 0.2s;
  }
  .acs-info-card:hover {
    border-color: rgba(255, 182, 193, 0.7) !important;
    box-shadow: 0 0 24px rgba(255, 182, 193, 0.45), inset 0 0 12px rgba(255, 182, 193, 0.15) !important;
  }
  .acs-info-card:first-child {
    border-right: none;
  }
  .acs-info-heading {
    font-size: 1.24rem;
    font-weight: 800;
    letter-spacing: 0.02em;
    text-transform: uppercase;
    color: #edf2ff;
    text-align: center;
    margin: 0 0 0.18rem;
  }
  .acs-info-text {
    font-size: 0.88rem;
    line-height: 1.55;
    color: #ffffff;
    margin: 0;
    text-align: center;
  }

  /* Benefits 5-square grid */
  .acs-benefits-grid {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    column-gap: 1.55rem;
    row-gap: 0.8rem;
    max-width: 1180px;
    margin: 0 auto 2rem;
    padding: 0;
  }
  .acs-benefit-card {
    border-radius: 14px;
    padding: 0.3rem 0.82rem;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    transition: transform 0.25s, box-shadow 0.3s;
  }
  .acs-benefit-card:hover {
    transform: translateY(-3px);
  }
  /* Ribbon colors from logo */
  .acs-benefit-card:nth-child(1) {
    background: rgba(255,255,255,0.02) !important;
    border: 2px solid rgba(200, 100, 255, 0.8);
    box-shadow: 0 0 20px rgba(200, 100, 255, 0.5);
  }
  .acs-benefit-card:nth-child(1):hover { box-shadow: 0 0 32px rgba(200, 100, 255, 0.7); }
  .acs-benefit-card:nth-child(2) {
    background: rgba(255,255,255,0.02) !important;
    border: 2px solid rgba(255, 100, 150, 0.8);
    box-shadow: 0 0 20px rgba(255, 100, 150, 0.5);
  }
  .acs-benefit-card:nth-child(2):hover { box-shadow: 0 0 32px rgba(255, 100, 150, 0.7); }
  .acs-benefit-card:nth-child(3) {
    background: rgba(255,255,255,0.02) !important;
    border: 2px solid rgba(100, 200, 255, 0.8);
    box-shadow: 0 0 20px rgba(100, 200, 255, 0.5);
  }
  .acs-benefit-card:nth-child(3):hover { box-shadow: 0 0 32px rgba(100, 200, 255, 0.7); }
  .acs-benefit-card:nth-child(4) {
    background: rgba(255,255,255,0.02) !important;
    border: 2px solid rgba(255, 200, 50, 0.8);
    box-shadow: 0 0 20px rgba(255, 200, 50, 0.5);
  }
  .acs-benefit-card:nth-child(4):hover { box-shadow: 0 0 32px rgba(255, 200, 50, 0.7); }
  .acs-benefit-card:nth-child(5) {
    background: rgba(255,255,255,0.02) !important;
    border: 2px solid rgba(100, 255, 150, 0.8);
    box-shadow: 0 0 20px rgba(100, 255, 150, 0.5);
  }
  .acs-benefit-card:nth-child(5):hover { box-shadow: 0 0 32px rgba(100, 255, 150, 0.7); }
  .acs-benefit-text {
    font-size: 0.76rem;
    font-weight: 500;
    color: #ffffff;
    line-height: 1.32;
    margin: 0;
  }
  .acs-benefit-label {
    display: block;
    font-size: 0.82rem;
    font-weight: 700;
    letter-spacing: 0.02em;
    text-transform: uppercase;
    color: #ffffff;
    margin-bottom: 0.36rem;
  }
  .acs-benefit-detail {
    display: block;
  }

  /* Features */
  .acs-features-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 438px));
    justify-content: center;
    column-gap: 2.9rem;
    row-gap: 1.6rem;
    max-width: 980px;
    margin: 0 auto;
    padding: 0 0 3rem;
  }
  .acs-feature-card {
    background: rgba(255,255,255,0.06);
    border: 1px solid rgba(255,255,255,0.16);
    border-radius: 14px;
    overflow: hidden;
    display: grid;
    grid-template-rows: 116px auto;
    transition: border-color 0.2s, transform 0.2s;
  }
  .acs-feature-card:hover {
    border-color: rgba(255,255,255,0.32);
    transform: translateY(-2px);
  }
  .acs-feature-card img {
    width: 100%;
    object-fit: cover;
    display: block;
  }
  .acs-feature-card--wide {
    grid-column: 1 / -1;
    grid-template-rows: 132px auto;
    width: min(100%, 560px);
    max-width: 560px;
    margin: 0 auto;
  }
  .acs-feature-card--wide img {
    box-sizing: fit-content;
    padding: 0.45rem 0.45rem 0;
    border-radius: 12px;
  }
  .acs-feature-body {
    padding: 12rem 0.78rem 0.76rem;
  }
  .acs-feature-card:not(.acs-feature-card--wide) .acs-feature-body {
    padding: 5rem 0.74rem 0.7rem;
    align-content: end;
  }
  .acs-feature-title {
    font-size: 0.68rem;
    font-weight: 600;
    color: #ffffff;
    margin: 0 0 0.3rem;
  }
  .acs-feature-desc {
    font-size: 0.82rem;
    color: #dee6ff;
    line-height: 1.48;
    margin: 0 0 0.62rem;
  }
  .acs-btn {
    display: inline-block;
    font-size: 0.76rem;
    font-weight: 600;
    color: #fff;
    background: rgba(255,255,255,0.14);
    border: 1px solid rgba(255,255,255,0.24);
    border-radius: 8px;
    padding: 0.34rem 0.72rem;
    text-decoration: none;
    transition: background 0.2s;
  }
  .acs-btn:hover {
    background: rgba(255,255,255,0.17);
    text-decoration: none;
  }

  @media (max-width: 820px) {
    .acs-title { font-size: 1.65rem; }
    .acs-subtitle-tag { font-size: 0.82rem; }
    .acs-overview-grid { grid-template-columns: 1fr; }
    .acs-overview-grid::after { display: none; }
    .acs-info-card { padding: 0.34rem 0.4rem; }
    .acs-info-card:first-child {
      border-right: none;
      border-bottom: 1px solid rgba(255,255,255,0.16);
      padding-bottom: 0.55rem;
      margin-bottom: 0.55rem;
    }
    .acs-benefits-grid { grid-template-columns: repeat(3, 1fr); column-gap: 1rem; row-gap: 0.9rem; }
    .acs-features-grid { grid-template-columns: minmax(0, 460px); max-width: 460px; row-gap: 1.2rem; }
    .acs-feature-card--wide { grid-column: 1; }
    .acs-feature-card { grid-template-rows: 124px auto; }
    .acs-feature-card--wide { grid-template-rows: 136px auto; max-width: 100%; width: 100%; }
  }
  @media (max-width: 520px) {
    .acs-logo { width: 140px; height: 140px; }
    .acs-tagline { font-size: 1.08rem; }
    .acs-site-link { font-size: 0.8rem; padding: 0.44rem 0.86rem; }
    .acs-title { font-size: 1.35rem; }
    .acs-section-label { font-size: 0.9rem; }
    .acs-info-card { padding: 0.22rem 0.28rem; }
    .acs-info-heading { font-size: 1.12rem; font-weight: 800; }
    .acs-info-text { font-size: 0.76rem; }
    .acs-benefits-grid { grid-template-columns: repeat(2, 1fr); column-gap: 0.85rem; row-gap: 0.75rem; }
    .acs-benefit-text { font-size: 0.7rem; }
    .acs-feature-title { font-size: 0.74rem; }
    .acs-feature-desc { font-size: 0.88rem; }
  }
</style>

  <div class="acs-infograph">

    <!-- HEADER: Logo + Title + Subtitle -->
    <div class="acs-header">
      <img src="{{ site.baseurl }}/images/{{ topic.image }}" alt="ACS Logo" class="acs-logo">
      <p class="acs-tagline">𝖮𝗇𝖾 𝖣𝗂𝖺𝗀𝗋𝖺𝗆. 𝖤𝗏𝖾𝗋𝗒 𝖢𝖺𝗇𝖼𝖾𝗋. 𝖨𝗇𝗌𝗍𝖺𝗇𝗍𝗅𝗒.</p>
      <div class="acs-head-links">
        <a href="https://acs.opencodingsociety.com/" target="_blank" rel="noopener noreferrer" class="acs-site-link">𝖵𝗂𝖾𝗐 ACS Prototype</a>
        <a href="https://github.com/ACS404/ACSmap_frontend/issues/4" target="_blank" rel="noopener noreferrer" class="acs-issue-link">Handover Issue</a>
      </div>
    </div>

    <div class="acs-overview-grid">
      <div class="acs-info-card">
        <div class="acs-info-heading">𝖶𝗁𝗈 𝖳𝗁𝖾𝗒 𝖠𝗋𝖾</div>
        <p class="acs-info-text">The American Cancer Society works to fight cancer through research funding, education, and patient support programs. It has helped contribute to a major decline in cancer death rates, by about 33% since 1991, through promoting early detection and better treatments. The organization also directly supports patients, providing millions of free rides to treatment and thousands of nights of lodging each year. By combining research, advocacy, and hands-on support, the American Cancer Society has made a significant impact on improving survival and quality of life for people facing cancer.</p>
      </div>
      <div class="acs-info-card">
        <div class="acs-info-heading">𝖮𝗎𝗋 𝖯𝗎𝗋𝗉𝗈𝗌𝖾</div>
        <p class="acs-info-text">This project redesigns how cancer information is discovered by creating an interactive platform for patients and loved ones to navigate and learn about cancer. By turning a long, link-heavy experience into one visual, intuitive entry point, it helps patients and families quickly find the exact cancer topic they need. Through integrated treatment tracking and community engagement features, it reduces confusion, stress, and time spent searching while improving overall quality of life.</p>
      </div>
    </div>

    <div class="acs-section-label acs-section-label--compact">Benefits</div>
    <div class="acs-benefits-grid">
      {% assign benefit_labels = "Concise Cancer Info|Low-Stress Navigation|Plain-Language Access|Visualized Body Map|Earlier Detection" | split: "|" %}
      {% for item in topic.impact %}
      <div class="acs-benefit-card">
        {% assign benefit_label = benefit_labels[forloop.index0] | default: "Resource Access" %}
        <p class="acs-benefit-text"><span class="acs-benefit-label">{{ benefit_label }}</span><span class="acs-benefit-detail">{{ item }}</span></p>
      </div>
      {% endfor %}
    </div>

    <!-- FEATURES: 2×2 grid + 1 wide -->
    <div class="acs-section-label">Features</div>
    <div class="acs-features-grid">

      <div class="acs-feature-card">
        <img src="{{ site.baseurl }}/images/capstone/acs/lab_acs.png" alt="Cell Cycle Lab">
        <div class="acs-feature-body">
          <div class="acs-feature-title">Cell Lab</div>
          <div class="acs-feature-desc">Interactive lab experience that walks users through each cell-cycle phase, demonstrates where regulatory checkpoints fail, and shows how DNA mutations can accumulate into cancer over time.</div>
          <a href="https://acs.opencodingsociety.com/celllab" target="_blank" rel="noopener noreferrer" class="acs-btn">Open Cell Lab →</a>
        </div>
      </div>

      <div class="acs-feature-card">
        <img src="{{ site.baseurl }}/images/capstone/acs/game_acs.png" alt="Cell Game">
        <div class="acs-feature-body">
          <div class="acs-feature-title">Cell Game</div>
          <div class="acs-feature-desc">Story-driven RPG module where players make decisions inside a cellular world, reinforcing core biology concepts and cancer mechanisms through quests, dialogue, and interactive checkpoints.</div>
          <a href="https://acs.opencodingsociety.com/cellgame" target="_blank" rel="noopener noreferrer" class="acs-btn">Open Cell Game →</a>
        </div>
      </div>

      <div class="acs-feature-card">
        <img src="{{ site.baseurl }}/images/capstone/acs/risk_acs.png" alt="Risk Calculator">
        <div class="acs-feature-body">
          <div class="acs-feature-title">Risk Calculator</div>
          <div class="acs-feature-desc">Machine-learning risk calculator that combines age, medical history, and lifestyle factors to generate personalized risk insights with follow-up recommendations in clear language.</div>
          <a href="https://acs.opencodingsociety.com/cancerrisk" target="_blank" rel="noopener noreferrer" class="acs-btn">Open Risk Calculator →</a>
        </div>
      </div>

      <div class="acs-feature-card">
        <img src="{{ site.baseurl }}/images/capstone/acs/map_acs.png" alt="Body Map">
        <div class="acs-feature-body">
          <div class="acs-feature-title">Body Map</div>
          <div class="acs-feature-desc">Interactive anatomical map that links each body region to related cancer types, symptoms, risk factors, and trusted ACS resources, with built-in AI support for plain-English guidance.</div>
          <a href="https://acs.opencodingsociety.com/map" target="_blank" rel="noopener noreferrer" class="acs-btn">Open Body Map →</a>
        </div>
      </div>

      <div class="acs-feature-card acs-feature-card--wide">
        <img src="{{ site.baseurl }}/images/capstone/acs/blog_acs.png" alt="Community Blog">
        <div class="acs-feature-body">
          <div class="acs-feature-title">Community Blog</div>
          <div class="acs-feature-desc">Community blog hub for updates, patient stories, awareness campaigns, and educational content that keeps families, learners, and supporters connected to ongoing ACS initiatives.</div>
          <a href="https://acs.opencodingsociety.com/blog/" target="_blank" rel="noopener noreferrer" class="acs-btn">Open Community Blog →</a>
        </div>
      </div>

    </div>

    <div class="acs-section-label">Demonstrations</div>
    <div class="acs-features-grid">

      <div class="acs-feature-card acs-feature-card--wide">
        <img src="{{ site.baseurl }}/images/capstone/acs/medication.gif" alt="Medication Tracker Demonstration">
        <div class="acs-feature-body">
          <div class="acs-feature-title">Medication Tracker</div>
          <div class="acs-feature-desc">Interactive demonstration of the medication tracking system. Users can log their medications, set reminders, and view detailed information about each drug's effects and potential interactions.</div>
        </div>
      </div>

      <div class="acs-feature-card acs-feature-card--wide">
        <img src="{{ site.baseurl }}/images/capstone/acs/map.gif" alt="Interactive Body Map Demonstration">
        <div class="acs-feature-body">
          <div class="acs-feature-title">Body Map Demo</div>
          <div class="acs-feature-desc">Visual exploration of the interactive body map showing how users can click on body regions to discover cancer types affecting that area. Includes descriptions, risk factors, and direct links to resources.</div>
        </div>
      </div>

      <div class="acs-feature-card acs-feature-card--wide">
        <img src="{{ site.baseurl }}/images/capstone/acs/blog.gif" alt="Community Forum Demonstration">
        <div class="acs-feature-body">
          <div class="acs-feature-title">Community Forum Demo</div>
          <div class="acs-feature-desc">Safe, moderated community space where patients, survivors, and caregivers connect. Features discussion categories for introductions, treatment experiences, advice seeking, research sharing, and resource access with built-in safety guidelines.</div>
        </div>
      </div>

      <div class="acs-feature-card acs-feature-card--wide">
        <img src="{{ site.baseurl }}/images/capstone/acs/medication_notes.gif" alt="Medication Tracker Demonstration">
        <div class="acs-feature-body">
          <div class="acs-feature-title">Med Notes Demo</div>
          <div class="acs-feature-desc">Patient-facing tool for managing treatment journeys. Log daily medications, track adherence patterns, monitor symptoms over time, and generate reports for doctor visits. Includes a digital notebook for recording side effects and observations.</div>
        </div>
      </div>
    </div>
<!-- markdownlint-restore -->