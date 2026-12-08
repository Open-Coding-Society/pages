---
microblog: true
toc: false
layout: post
title: Assignment Resources Platform Capstone
description: A Design-Based Research capstone building an Assignment Resources platform — automatic CI-driven assignment creation from page frontmatter, URL and file submissions embedded in every lesson, a role-gated review dashboard with inline grading and edit/delete, and a student grade viewer showing grades, feedback, and status badges.
permalink: /capstone/assignment-submission/
sticky_rank: 1
capstone_project:
  course: CSA
  school_year: "2025-2026"
  title: "Assignment Resources Platform"
  image: "/images/capstone/database_defenders.png"
  description: "A full-stack assignment resource platform with assignment-scoped URL/file uploads, uploader metadata, auditing, and secure download links — integrated with spring-tracking assignment APIs."
  team: "Anvay Vahia, Mihir Bapat, Yash Parikh"
---

<!-- markdownlint-capture -->
<!-- markdownlint-disable -->
{% assign data = site.data.projects.capstone.assignment_tracker_infograph %}

<style>
  .ocs-ig *, .ocs-ig *::before, .ocs-ig *::after { box-sizing: border-box; }

  .ocs-ig {
    font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    width: 100vw;
    position: relative;
    left: 50%;
    margin-left: -50vw;
    background: #000;
    color: #f0f0f0;
    padding-bottom: 3rem;
  }

  .post-header { display: none !important; }

  .ocs-ig-inner {
    max-width: 1100px;
    margin: 0 auto;
    padding: 0 24px;
  }

  /* ── Top ─────────────────────────────────────────────────── */
  .ocs-ig-top {
    display: flex;
    align-items: flex-start;
    gap: 16px;
    padding: 1.5rem 0;
    flex-wrap: wrap;
  }

  .ocs-ig-top-logo {
    width: 64px; height: 64px;
    object-fit: cover;
    border-radius: 10px;
    flex-shrink: 0;
    border: 2px solid rgba(76,175,239,0.3);
  }

  .ocs-ig-top-text h2 {
    font-size: 1.4rem;
    font-weight: 700;
    color: #fff;
    margin: 0 0 4px;
    border: none;
  }

  .ocs-ig-top-text p {
    font-size: 0.88rem;
    color: #aaa;
    margin: 0 0 6px;
    line-height: 1.5;
  }

  .ocs-ig-top-meta {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
    font-size: 0.78rem;
    color: #888;
  }

  .ocs-ig-badge {
    display: inline-block;
    padding: 3px 10px;
    border-radius: 999px;
    border: 1px solid rgba(76,175,239,0.4);
    background: rgba(76,175,239,0.08);
    color: #4CAFEF;
    font-size: 0.68rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.1em;
  }

  .ocs-ig-status-live {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 3px 10px;
    border-radius: 999px;
    background: rgba(74,222,128,0.1);
    border: 1px solid rgba(74,222,128,0.3);
    color: #4ade80;
    font-size: 0.72rem;
    font-weight: 700;
  }

  .ocs-ig-status-live::before {
    content: '';
    display: inline-block;
    width: 6px; height: 6px;
    border-radius: 50%;
    background: #4ade80;
    box-shadow: 0 0 5px #4ade80;
  }

  /* ── Main card ───────────────────────────────────────────── */
  .ocs-ig-card {
    background: rgba(255,255,255,0.03);
    border: 1px solid rgba(255,255,255,0.1);
    border-top: 4px solid #4CAFEF;
    border-radius: 8px;
    box-shadow: 0 4px 20px rgba(0,0,0,0.4);
    margin-top: 1.5rem;
    overflow: hidden;
  }

  .ocs-ig-card-grid {
    display: grid;
    grid-template-columns: 200px 1fr 1fr;
  }

  @media (max-width: 860px) { .ocs-ig-card-grid { grid-template-columns: 1fr; } }

  .ocs-ig-visual {
    background: rgba(76,175,239,0.05);
    padding: 24px 16px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
    border-right: 1px solid rgba(255,255,255,0.08);
  }

  .ocs-ig-img {
    width: 120px; height: 120px;
    border-radius: 10px;
    object-fit: cover;
    border: 2px solid rgba(76,175,239,0.3);
  }

  .ocs-ig-status-tag {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    background: rgba(74,222,128,0.1);
    border: 1px solid rgba(74,222,128,0.3);
    color: #4ade80;
    border-radius: 999px;
    padding: 3px 10px;
    font-size: 0.74rem;
    font-weight: 700;
  }

  .ocs-ig-status-tag::before {
    content: '';
    width: 6px; height: 6px;
    border-radius: 50%;
    background: #4ade80;
    box-shadow: 0 0 5px #4ade80;
  }

  .ocs-ig-team {
    text-align: center;
    color: #aaa;
    font-size: 0.78rem;
    line-height: 1.6;
  }

  .ocs-ig-team-label {
    display: block;
    font-size: 0.66rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    opacity: 0.6;
    margin-bottom: 3px;
  }

  .ocs-ig-links { display: flex; flex-direction: column; gap: 7px; width: 100%; }

  .ocs-ig-link-btn {
    display: block;
    text-align: center;
    padding: 7px 10px;
    border-radius: 6px;
    font-size: 0.76rem;
    font-weight: 700;
    text-decoration: none;
    background: rgba(76,175,239,0.08);
    color: #4CAFEF;
    border: 1px solid rgba(76,175,239,0.25);
  }

  .ocs-ig-link-btn:hover { background: rgba(76,175,239,0.18); }

  .ocs-ig-center {
    padding: 24px;
    border-right: 1px solid rgba(255,255,255,0.08);
  }

  .ocs-ig-right { padding: 24px; }

  .ocs-ig-project-title {
    font-size: 1.1rem;
    font-weight: 700;
    color: #fff;
    margin: 0 0 3px;
    border: none;
  }

  .ocs-ig-subtitle {
    font-size: 0.83rem;
    color: #888;
    margin: 0 0 14px;
    font-style: italic;
  }

  .ocs-ig-section-label {
    font-size: 0.66rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.12em;
    color: #4CAFEF;
    border-bottom: 1px solid rgba(76,175,239,0.2);
    padding-bottom: 3px;
    margin: 0 0 10px;
  }

  .ocs-ig-keypoints { list-style: none; padding: 0; margin: 0 0 16px; }

  .ocs-ig-keypoints li {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    font-size: 0.83rem;
    line-height: 1.5;
    color: #d0d0d0;
    padding: 4px 0;
    border-bottom: 1px solid rgba(255,255,255,0.06);
  }

  .ocs-ig-keypoints li:last-child { border-bottom: none; }

  .ocs-ig-check {
    flex-shrink: 0;
    width: 16px; height: 16px;
    background: #4CAFEF;
    color: #000;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 0.55rem;
    font-weight: 900;
    margin-top: 2px;
  }

  .ocs-ig-tech-stack { display: flex; flex-wrap: wrap; gap: 5px; }

  .ocs-ig-tech-tag {
    padding: 2px 8px;
    background: rgba(76,175,239,0.08);
    color: #4CAFEF;
    border: 1px solid rgba(76,175,239,0.2);
    border-radius: 4px;
    font-size: 0.7rem;
    font-weight: 600;
  }

  .ocs-ig-impact-list { list-style: none; padding: 0; margin: 0; }

  .ocs-ig-impact-item {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    font-size: 0.82rem;
    line-height: 1.45;
    padding: 5px 0;
    border-bottom: 1px solid rgba(255,255,255,0.06);
    color: #d0d0d0;
  }

  .ocs-ig-impact-item:last-child { border-bottom: none; }

  .ocs-ig-impact-dot {
    flex-shrink: 0;
    width: 5px; height: 5px;
    border-radius: 50%;
    background: #4CAFEF;
    margin-top: 7px;
  }

  /* ── Section header ──────────────────────────────────────── */
  .ocs-ig-section-header {
    font-size: 1rem;
    font-weight: 700;
    color: #fff;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    margin: 2rem 0 1rem;
    border: none;
    border-left: 4px solid #4CAFEF;
    padding: 2px 0 2px 14px;
  }

  /* ── Features grid ───────────────────────────────────────── */
  .ocs-ig-features-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    grid-auto-rows: minmax(80px, auto);
    gap: 10px;
  }

  @media (max-width: 860px) { .ocs-ig-features-grid { grid-template-columns: repeat(2, 1fr); } }
  @media (max-width: 480px) { .ocs-ig-features-grid { grid-template-columns: 1fr; } }

  .ocs-ig-feature-card {
    background: rgba(255,255,255,0.03);
    border: 1px solid rgba(76,175,239,0.2);
    border-top: 3px solid #4CAFEF;
    border-radius: 6px;
    padding: 12px;
    height: 100%;
  }

  .ocs-ig-feature-title {
    font-size: 0.72rem;
    font-weight: 700;
    color: #fff;
    margin: 0 0 4px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .ocs-ig-feature-desc {
    font-size: 0.72rem;
    line-height: 1.4;
    color: #aaa;
    margin: 0;
  }

  /* ── Planned badge ───────────────────────────────────────── */
  .ocs-ig-planned-badge {
    display: inline-block;
    font-size: 0.66rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    color: #007ACC;
    background: rgba(0,122,204,0.1);
    border: 1px solid rgba(0,122,204,0.4);
    border-radius: 3px;
    padding: 2px 7px;
    margin-bottom: 7px;
  }

  /* ── Footer ──────────────────────────────────────────────── */
  .ocs-ig-footer {
    background: rgba(255,255,255,0.03);
    border-top: 1px solid rgba(255,255,255,0.08);
    color: #888;
    text-align: center;
    padding: 20px 24px;
    margin-top: 2.5rem;
    font-size: 0.82rem;
    width: 100vw;
    position: relative;
    left: 50%;
    margin-left: -50vw;
  }

  .ocs-ig-footer a { color: #4CAFEF; text-decoration: none; }
  .ocs-ig-footer a:hover { color: #fff; }
</style>

<div class="ocs-ig">
  <div class="ocs-ig-inner">

    <!-- Top: logo + title + meta -->
    <div class="ocs-ig-top">
      <img src="/images/backendboyzgcpiccc.png" alt="Backend Boyz" class="ocs-ig-top-logo">
      <div class="ocs-ig-top-text">
        <h2>{{ data.Title }}</h2>
        <p>{{ data.Description }}</p>
        <div class="ocs-ig-top-meta">
          <span class="ocs-ig-badge">CSA Capstone · Spring Boot + Jekyll</span>
          <span>Team: Backend Boyz · Shayan B, Darshan S, Rudra J, Dhyan S, Harrish A, Lucas M, Zhengli L, Jacob C, Arnav P</span>
        </div>
      </div>
    </div>

    <!-- Main card: first feature expanded -->
    <div class="ocs-ig-card">
      <div class="ocs-ig-card-grid">

        <!-- Left -->
        <div class="ocs-ig-visual">
          <img src="/images/backendboyzgcpiccc.png" alt="Backend Boyz" class="ocs-ig-img">
          <div class="ocs-ig-team">
            <span class="ocs-ig-team-label">Team</span>
            Backend Boyz
          </div>
        </div>

        <!-- Center: Mentor Auth key points -->
        <div class="ocs-ig-center">
          <h2 class="ocs-ig-project-title">Mentor Auth</h2>
          <p class="ocs-ig-subtitle">Google OAuth-verified signup with role-based access between student and admin</p>
          <div class="ocs-ig-section-label">Key Points</div>
          <ul class="ocs-ig-keypoints">
            <li><span class="ocs-ig-check">✓</span><span>ROLE_MENTOR added to Spring Security between ROLE_TEACHER and ROLE_ADMIN</span></li>
            <li><span class="ocs-ig-check">✓</span><span>Google OAuth signup — PUSD emails get immediate access, others await admin approval</span></li>
            <li><span class="ocs-ig-check">✓</span><span>GitHub student ID validated before mentor account is activated</span></li>
            <li><span class="ocs-ig-check">✓</span><span>Scoped capstone project dashboard visible only to mentors and above</span></li>
            <li><span class="ocs-ig-check">✓</span><span>Real-time team chat via SockJS/STOMP WebSocket per capstone group</span></li>
          </ul>
          <div class="ocs-ig-tech-stack">
            <span class="ocs-ig-tech-tag">Spring Security</span>
            <span class="ocs-ig-tech-tag">Google OAuth2</span>
            <span class="ocs-ig-tech-tag">SockJS / STOMP</span>
            <span class="ocs-ig-tech-tag">JWT</span>
            <span class="ocs-ig-tech-tag">GitHub API</span>
          </div>
        </div>

        <!-- Right: security from spring commits -->
        <div class="ocs-ig-right">
          <div class="ocs-ig-section-label">Security</div>
          <ul class="ocs-ig-impact-list" style="margin-bottom:14px;">
            <li class="ocs-ig-impact-item"><span class="ocs-ig-impact-dot"></span><span>JWTs invalidated immediately on password change — no stale tokens</span></li>
            <li class="ocs-ig-impact-item"><span class="ocs-ig-impact-dot"></span><span>Reset tickets rate-limited per IP to block brute-force abuse</span></li>
            <li class="ocs-ig-impact-item"><span class="ocs-ig-impact-dot"></span><span>POST /mvc/person/reset/ticket is permitAll — fixed auth requirement that blocked unauthenticated resets</span></li>
            <li class="ocs-ig-impact-item"><span class="ocs-ig-impact-dot"></span><span>Plaintext password sync to Flask refused over non-loopback, non-TLS URIs</span></li>
            <li class="ocs-ig-impact-item"><span class="ocs-ig-impact-dot"></span><span>OAuth + student ID double-verification before password reset is issued</span></li>
          </ul>
          <div class="ocs-ig-section-label">Endpoints</div>
          <ul class="ocs-ig-impact-list">
            <li class="ocs-ig-impact-item"><span class="ocs-ig-impact-dot" style="background:#007ACC;"></span><span style="font-family:monospace;font-size:0.75rem;">POST /api/authenticate/mentor</span></li>
            <li class="ocs-ig-impact-item"><span class="ocs-ig-impact-dot" style="background:#007ACC;"></span><span style="font-family:monospace;font-size:0.75rem;">POST /mvc/person/reset/ticket</span></li>
            <li class="ocs-ig-impact-item"><span class="ocs-ig-impact-dot" style="background:#007ACC;"></span><span style="font-family:monospace;font-size:0.75rem;">GET /api/person/mentor/projects</span></li>
          </ul>
        </div>

      </div>
    </div>

    <!-- Live Features grid -->
    <h2 class="ocs-ig-section-header">Live Features</h2>
    <div class="ocs-ig-features-grid">

      <div class="ocs-ig-feature-card">
        <h3 class="ocs-ig-feature-title">Password Reset</h3>
        <p class="ocs-ig-feature-desc">OAuth + student ID verified reset flow with rate-limited tickets and JWT invalidation</p>
        <ul style="list-style:none;padding:0;margin:8px 0 0;">
          <li style="display:flex;gap:6px;font-size:0.7rem;color:#ccc;padding:3px 0;border-bottom:1px solid rgba(255,255,255,0.05);"><span style="color:#4CAFEF;flex-shrink:0;">✓</span><span>Reset ticket issued after Google OAuth + GitHub ID verification</span></li>
          <li style="display:flex;gap:6px;font-size:0.7rem;color:#ccc;padding:3px 0;border-bottom:1px solid rgba(255,255,255,0.05);"><span style="color:#4CAFEF;flex-shrink:0;">✓</span><span>Per-IP rate limiting blocks brute-force requests</span></li>
          <li style="display:flex;gap:6px;font-size:0.7rem;color:#ccc;padding:3px 0;"><span style="color:#4CAFEF;flex-shrink:0;">✓</span><span>All active JWTs invalidated on password change</span></li>
        </ul>
        <div class="ocs-ig-tech-stack" style="margin-top:8px;">
          <span class="ocs-ig-tech-tag">Google OAuth2</span><span class="ocs-ig-tech-tag">JWT</span><span class="ocs-ig-tech-tag">Rate Limiting</span>
        </div>
      </div>

      <div class="ocs-ig-feature-card">
        <h3 class="ocs-ig-feature-title">Mentor Role & Verification</h3>
        <p class="ocs-ig-feature-desc">ROLE_MENTOR added to Spring Security between teacher and admin with scoped dashboard access</p>
        <ul style="list-style:none;padding:0;margin:8px 0 0;">
          <li style="display:flex;gap:6px;font-size:0.7rem;color:#ccc;padding:3px 0;border-bottom:1px solid rgba(255,255,255,0.05);"><span style="color:#4CAFEF;flex-shrink:0;">✓</span><span>New role between ROLE_TEACHER and ROLE_ADMIN</span></li>
          <li style="display:flex;gap:6px;font-size:0.7rem;color:#ccc;padding:3px 0;border-bottom:1px solid rgba(255,255,255,0.05);"><span style="color:#4CAFEF;flex-shrink:0;">✓</span><span>GitHub student ID validated before account activates</span></li>
          <li style="display:flex;gap:6px;font-size:0.7rem;color:#ccc;padding:3px 0;"><span style="color:#4CAFEF;flex-shrink:0;">✓</span><span>Scoped capstone dashboard — mentors see only their groups</span></li>
        </ul>
        <div class="ocs-ig-tech-stack" style="margin-top:8px;">
          <span class="ocs-ig-tech-tag">Spring Security</span><span class="ocs-ig-tech-tag">GitHub API</span><span class="ocs-ig-tech-tag">JWT</span>
        </div>
      </div>

      <div class="ocs-ig-feature-card">
        <h3 class="ocs-ig-feature-title">Mentor Login</h3>
        <p class="ocs-ig-feature-desc">Google OAuth signup — PUSD emails get immediate access, others await admin approval</p>
        <ul style="list-style:none;padding:0;margin:8px 0 0;">
          <li style="display:flex;gap:6px;font-size:0.7rem;color:#ccc;padding:3px 0;border-bottom:1px solid rgba(255,255,255,0.05);"><span style="color:#4CAFEF;flex-shrink:0;">✓</span><span>Sign in via Google — no separate password needed</span></li>
          <li style="display:flex;gap:6px;font-size:0.7rem;color:#ccc;padding:3px 0;border-bottom:1px solid rgba(255,255,255,0.05);"><span style="color:#4CAFEF;flex-shrink:0;">✓</span><span>PUSD domain auto-approved, external emails admin-reviewed</span></li>
          <li style="display:flex;gap:6px;font-size:0.7rem;color:#ccc;padding:3px 0;"><span style="color:#4CAFEF;flex-shrink:0;">✓</span><span>Real-time team chat per capstone group via WebSocket</span></li>
        </ul>
        <div class="ocs-ig-tech-stack" style="margin-top:8px;">
          <span class="ocs-ig-tech-tag">Google OAuth2</span><span class="ocs-ig-tech-tag">SockJS</span><span class="ocs-ig-tech-tag">STOMP</span>
        </div>
      </div>

      <div class="ocs-ig-feature-card">
        <h3 class="ocs-ig-feature-title">General Security</h3>
        <p class="ocs-ig-feature-desc">Password complexity enforced on frontend and backend — bypassing the UI still gets rejected</p>
        <ul style="list-style:none;padding:0;margin:8px 0 0;">
          <li style="display:flex;gap:6px;font-size:0.7rem;color:#ccc;padding:3px 0;border-bottom:1px solid rgba(255,255,255,0.05);"><span style="color:#4CAFEF;flex-shrink:0;">✓</span><span>Password complexity required at account creation</span></li>
          <li style="display:flex;gap:6px;font-size:0.7rem;color:#ccc;padding:3px 0;border-bottom:1px solid rgba(255,255,255,0.05);"><span style="color:#4CAFEF;flex-shrink:0;">✓</span><span>Spring and Flask both reject weak passwords on direct API calls</span></li>
          <li style="display:flex;gap:6px;font-size:0.7rem;color:#ccc;padding:3px 0;"><span style="color:#4CAFEF;flex-shrink:0;">✓</span><span>Plaintext password sync blocked over non-TLS connections</span></li>
        </ul>
        <div class="ocs-ig-tech-stack" style="margin-top:8px;">
          <span class="ocs-ig-tech-tag">Spring Boot</span><span class="ocs-ig-tech-tag">Flask</span><span class="ocs-ig-tech-tag">TLS</span>
        </div>
      </div>

    </div>

    <!-- Planned Features -->
    <h2 class="ocs-ig-section-header" style="border-left-color:#007ACC;">Planned Features</h2>
    <div class="ocs-ig-features-grid">
      <div class="ocs-ig-feature-card" style="border-top-color:#007ACC;">
        <span class="ocs-ig-planned-badge">Planned</span>
        <h3 class="ocs-ig-feature-title">Mentor Dashboard</h3>
        <p class="ocs-ig-feature-desc">Centralized view for mentors to track assigned capstone groups, student progress, and session notes in one place.</p>
      </div>
      <div class="ocs-ig-feature-card" style="border-top-color:#007ACC;">
        <span class="ocs-ig-planned-badge">Planned</span>
        <h3 class="ocs-ig-feature-title">Guest Role</h3>
        <p class="ocs-ig-feature-desc">Read-only access for visitors to browse public OCS content without requiring a full account.</p>
      </div>
    </div>

  </div>
</div>

<div class="ocs-ig-footer">
  <strong>Los Chuds · OCS Assignment Tracker Capstone</strong><br>
  <a href="https://github.com/Open-Coding-Society/pages" target="_blank" rel="noopener">Frontend Repo</a>
  &nbsp;·&nbsp;
  <a href="https://github.com/Open-Coding-Society/spring" target="_blank" rel="noopener">Backend Repo</a>
  &nbsp;·&nbsp;
  Open Coding Society
</div>
<!-- markdownlint-restore -->
