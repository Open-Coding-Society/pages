---
layout: opencs
title: Mentor hours
description: A mentor's verified hours in team calls with a teacher present, and the teachers' queue to approve them.
permalink: /calls/mentor-hours/
search_exclude: true
sidebar: calls_sidebar
sidebar_project: calls
full_width: true
comments: false
---
{%- comment -%}
Mentor hours (js/mentor-hours.js, words in data/mentor_tools.yml): a mentor sees their ledger, totals and a
printable log (?log=<uid>); a teacher or admin sees the hours waiting for a decision, with Approve with
minutes and Reject with a note. Spring writes each hour when a call ends (docs/mentor-hours.md in Spring).
The plain opencs layout, as Screens uses, so a site without Spring or with calls off sends Spring nothing.
Full width, as Calls is, so the queue's four columns (day, mentor, call and minutes, Decide) don't wrap.
{%- endcomment -%}
{%- assign words = site.data.projects.calls.mentor_tools -%}
<div class="ocs__split ocs__split--aside">
  <nav class="ocs__card" aria-label="{{ words.title }}">
    <details open>
      <summary>{{ words.title }}</summary>
      {%- include aesthetihawk/sidebar.html -%}
    </details>
  </nav>
  <section class="ocs__card ocs__stack" aria-labelledby="mentor-hours-title">
    <div class="ocs__card-header">
      <h2 class="ocs__section-title ocs__section-title--page" id="mentor-hours-title">{{ words.title }}</h2>
    </div>
    <p class="ocs__text">{{ words.intro }}</p>
{%- if site.spring != false and site.calls.enabled == true %}
    <div class="ocs__stack" data-mentor-hours>
      <p class="ocs__text" role="status">{{ words.loading }}</p>
    </div>
  </section>
</div>
<script type="module">
  import { baseurl, javaURI, fetchOptions } from '{{ site.baseurl }}/assets/js/api/config.js';
  import { MentorHoursPage } from '{{ site.baseurl }}/assets/js/projects/calls/mentor-hours.js';
  import * as motion from '{{ site.baseurl }}/assets/js/motion/index.js';
  MentorHoursPage.start({
    root: document.querySelector('[data-mentor-hours]'),
    javaURI,
    fetchOptions,
    baseurl,
    motion,
    words: {{ words | jsonify }},
  });
</script>
{%- else %}
    <p class="ocs__text">{{ words.calls_off }}</p>
  </section>
</div>
{%- endif %}
