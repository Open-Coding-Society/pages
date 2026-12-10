---
layout: opencsplus
title: Grades
description: What is due soon, how your graded work is going, and every grading tool in one place.
permalink: /grades/
active_tab: grades-home
sidebar: grades_sidebar
sidebar_project: grades
opencsplus: true
comments: false
search_exclude: true
---

{% comment %}
  Grades landing page. The overview on top (stats, Coming up, Recent grades, By course)
  is filled by js/overview/grades-landing.js from Spring, Flask's course list and the
  assignment manifest; its text and settings are in data/grades_overview.yml. It only
  exists when the site has Spring. Coming up lists upcoming work only: missing or
  required work is not this page's job.

  Below it, the tools: links to the grading pages and tabs that already exist, grouped
  as Grade, Reflect and Submissions (data/grades_hub.yml). Each page checks the viewer's
  role itself, so the hub only labels the teacher and admin links instead of hiding them.
{% endcomment %}

<!-- markdownlint-capture -->
<!-- markdownlint-disable MD033 -->

{::nomarkdown}
<div class="ocs__container ocs__container--fill ocs__stack ocs__stack--wide">
  {% if site.spring != false %}
  {% assign overview = site.data.projects.grades.grades_overview %}
  <section class="ocs__stack" data-grades-overview aria-labelledby="grades-overview-title">
    <header>
      <h2 class="ocs__section-title" id="grades-overview-title">{{ overview.text.title }}</h2>
      <p>{{ overview.text.intro }}</p>
    </header>
    <p data-hook="status"><span class="ocs__spinner" aria-hidden="true"></span> {{ overview.text.loading }}</p>
    <div class="ocs__stack" data-hook="body" hidden>
      <div class="ocs__stats" data-hook="stats"></div>
      <div class="ocs__split ocs__split--aside-end">
        <section class="ocs__card" aria-labelledby="grades-upcoming-title">
          <h3 class="ocs__section-title" id="grades-upcoming-title">{{ overview.text.upcoming.title }}</h3>
          <p class="ocs__description">{{ overview.text.upcoming.hint }}</p>
          <div class="ocs__stack" data-hook="upcoming"></div>
        </section>
        <div class="ocs__stack">
          <section class="ocs__card" aria-labelledby="grades-recent-title">
            <h3 class="ocs__section-title" id="grades-recent-title">{{ overview.text.recent.title }}</h3>
            <div data-hook="recent"></div>
            <a class="ocs__btn small" href="{{ '/student/view-grades' | relative_url }}">{{ overview.text.recent.see_all }}</a>
          </section>
          <section class="ocs__card" aria-labelledby="grades-courses-title">
            <h3 class="ocs__section-title" id="grades-courses-title">{{ overview.text.courses.title }}</h3>
            <div data-hook="courses"></div>
          </section>
        </div>
      </div>
    </div>
  </section>
  <script id="gradesOverviewSettings" type="application/json">{{ overview | jsonify }}</script>
  <script id="gradesSchoolWeeks" type="application/json">{{ site.data.school_calendar.weeks | jsonify }}</script>
  {% endif %}
  <header>
    <h2 class="ocs__section-title">Grading tools</h2>
    <p>Choose Grade, Reflect, or Submissions to see the tools you need.</p>
  </header>
  {% for section in site.data.projects.grades.grades_hub %}
    <details class="ocs__card" name="grades-hub">
      <summary><strong>{{ section.title }}</strong> — {{ section.description }}</summary>
      <div class="ocs__hub-grid">
        {% for link in section.links %}
          {% if link.spring_path and site.spring == false %}{% continue %}{% endif %}
          {% if link.spring_path %}
        <a class="ocs__nav-card" href="#" data-spring-path="{{ link.spring_path }}" target="_blank" rel="noopener">
          {% else %}
        <a class="ocs__nav-card" href="{{ link.url | relative_url }}">
          {% endif %}
          {% if link.audience %}<small class="ocs__status-pill ocs__status-pill--neutral">{{ link.audience }}</small>{% endif %}
          <strong class="ocs__nav-card-title">{{ link.title }}</strong>
          <p>{{ link.description }}</p>
        </a>
        {% endfor %}
      </div>
    </details>
  {% endfor %}
</div>

<script type="module">
  // The Spring address depends on where the site runs, so config.js supplies it.
  import { javaURI } from '{{ site.baseurl }}/assets/js/api/config.js';
  document.querySelectorAll('[data-spring-path]').forEach((link) => {
    link.href = javaURI + link.dataset.springPath;
  });
</script>
{% if site.spring != false %}
<script type="module">
  import { javaURI, pythonURI, fetchOptions } from '{{ site.baseurl }}/assets/js/api/config.js';
  import { readSchoolWeeks } from '{{ site.baseurl }}/assets/js/projects/grades/overview/grades-data.js';
  import { startGradesLanding } from '{{ site.baseurl }}/assets/js/projects/grades/overview/grades-landing.js';

  startGradesLanding(document.querySelector('[data-grades-overview]'), {
    javaURI,
    pythonURI,
    fetchOptions,
    baseurl: {{ site.baseurl | jsonify }},
    manifestUrl: '{{ site.baseurl }}/assets/data/assignment-course-manifest.json',
    settings: JSON.parse(document.getElementById('gradesOverviewSettings').textContent),
    schoolWeeks: readSchoolWeeks(),
  });
</script>
{% endif %}
{:/}

<!-- markdownlint-restore -->
