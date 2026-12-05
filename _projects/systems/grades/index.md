---
layout: opencsplus
title: Grades
description: Every grading page in one place, to see, predict and reflect on grades and to manage submissions.
permalink: /grades/
active_tab: grades-home
sidebar: grades_sidebar
sidebar_project: grades
opencsplus: true
comments: false
search_exclude: true
---

{% comment %}
  Grades hub: links to the grading pages and tabs that already exist, grouped
  as Grade, Reflect and Submissions. The links live in the Grades project data.
  Each page checks the viewer's role itself, so the hub only labels the
  teacher and admin links instead of hiding them.
{% endcomment %}

<!-- markdownlint-capture -->
<!-- markdownlint-disable MD033 -->

{::nomarkdown}
<div class="ocs__container ocs__container--fill ocs__stack ocs__stack--wide">
  <header>
    <h2 class="ocs__section-title">Grading hub</h2>
    <p>Your work, feedback, and progress in one place.</p>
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
{:/}

<!-- markdownlint-restore -->
