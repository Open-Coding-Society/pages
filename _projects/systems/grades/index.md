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
<div class="ocs__container ocs__container--fill grades-hub">
  <div class="grades-hub__intro">
    <h2 class="grades-hub__title">Grading hub</h2>
    <p>Your work, feedback, and progress in one place.</p>
    <small>Choose Grade, Reflect, or Submissions to see the tools you need.</small>
  </div>
  <div class="grades-hub__categories">
    {% for section in site.data.projects.grades.grades_hub %}
      {% assign navigation_group = site.data.projects.grades.grades_sidebar | where: "id", section.id | first %}
      <details class="grades-category" name="grades-hub">
        <summary>
          <span class="grades-category__icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">{{ navigation_group.items.first.icon }}</svg></span>
          <span class="grades-category__heading">
            <strong class="grades-category__title">{{ section.title }}</strong>
            <span class="grades-category__description">{{ section.description }}</span>
          </span>
        </summary>
        <div class="grades-category__links">
          {% for link in section.links %}
            {% if link.spring_path and site.spring == false %}{% continue %}{% endif %}
            {% if link.spring_path %}
          <a class="grades-category__link" href="#" data-spring-path="{{ link.spring_path }}" target="_blank" rel="noopener">
            {% else %}
          <a class="grades-category__link" href="{{ link.url | relative_url }}">
            {% endif %}
            {% if link.audience %}<small class="ocs__status-pill ocs__status-pill--neutral">{{ link.audience }}</small>{% endif %}
            <strong>{{ link.title }}</strong>
            <p>{{ link.description }}</p>
          </a>
          {% endfor %}
        </div>
      </details>
    {% endfor %}
  </div>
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
