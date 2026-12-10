---
layout: opencsplus
active_tab: grades
sidebar: grades_sidebar
sidebar_project: grades
opencsplus: true
title: Viewing Grades
permalink: /student/view-grades
comments: false
---

{% comment %}
  View Grades: the signed-in person's grade for each assignment, with the same stats as the
  Grades landing page, a course filter, and a Total of points earned over points possible.
  js/overview/view-grades.js fills it; text is in data/grades_overview.yml (text.gradebook).
{% endcomment %}

<!-- markdownlint-capture -->
<!-- markdownlint-disable MD033 -->

{::nomarkdown}
{% assign overview = site.data.projects.grades.grades_overview %}
<div class="ocs__view-grades-page">
  <section class="ocs__card ocs__stack" data-view-grades aria-labelledby="view-grades-title">
    <h2 class="ocs__section-title" id="view-grades-title">{{ overview.text.gradebook.title }}</h2>
    <p data-hook="status"><span class="ocs__spinner" aria-hidden="true"></span> {{ overview.text.loading }}</p>
    <div class="ocs__stack" data-hook="body" hidden>
      <div class="ocs__stats" data-hook="stats"></div>
      <div role="group" aria-label="{{ overview.text.gradebook.filter_label }}">
        <div class="ocs__links" data-hook="filter"></div>
      </div>
      <div class="ocs__table-wrap">
        <table class="ocs__table" data-hook="table">
          <thead>
            <tr>
              <th scope="col">{{ overview.text.gradebook.assignment }}</th>
              <th scope="col">{{ overview.text.gradebook.course }}</th>
              <th scope="col">{{ overview.text.gradebook.grade }}</th>
              <th scope="col">{{ overview.text.gradebook.source }}</th>
              <th scope="col">{{ overview.text.gradebook.feedback }}</th>
              <th scope="col">{{ overview.text.gradebook.actions }}</th>
            </tr>
          </thead>
          <tbody></tbody>
          <tfoot></tfoot>
        </table>
      </div>
    </div>
  </section>
</div>
<script id="gradesOverviewSettings" type="application/json">{{ overview | jsonify }}</script>

<script type="module">
  import { javaURI, fetchOptions } from '{{ site.baseurl }}/assets/js/api/config.js';
  import { startViewGrades } from '{{ site.baseurl }}/assets/js/projects/grades/overview/view-grades.js';

  startViewGrades(document.querySelector('[data-view-grades]'), {
    javaURI,
    fetchOptions,
    baseurl: {{ site.baseurl | jsonify }},
    settings: JSON.parse(document.getElementById('gradesOverviewSettings').textContent),
  });
</script>
{:/}

<!-- markdownlint-restore -->
