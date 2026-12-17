---
layout: opencs
title: Quiz sets
description: The questions a class answers on phones or paper cards while the room TV shows them.
permalink: /calls/quiz-sets/
search_exclude: true
sidebar: calls_sidebar
sidebar_project: calls
comments: false
---
{%- comment -%}
A class's quiz sets (?course=CSA): teachers make, edit and approve them; students propose them
(js/quiz-sets.js). Without ?course= the page uses the person's class, or asks which. Words:
data/quiz.yml sets. Without Spring, or with calls off, the page says calls are off and loads nothing.
Like Screens, it uses the plain opencs layout with the Calls sidebar: opencsplus asks Spring who is
signed in on every page, and a site without Spring must send nothing. See docs/quiz.md.
{%- endcomment -%}
{%- assign calls_strings = site.data.projects.calls.calls -%}
{%- assign quiz_strings = site.data.projects.calls.quiz -%}
<div class="ocs__split ocs__split--aside">
  <nav class="ocs__card" aria-label="{{ calls_strings.text.home_title }}">
    <details open>
      <summary>{{ calls_strings.text.home_title }}</summary>
      {%- include aesthetihawk/sidebar.html -%}
    </details>
  </nav>
  <section class="ocs__card ocs__stack" aria-labelledby="quiz-sets-title">
    <div class="ocs__card-header">
      <h2 class="ocs__section-title" id="quiz-sets-title">{{ quiz_strings.sets.page_title }}</h2>
    </div>
    <p class="ocs__text">{{ quiz_strings.sets.intro }}</p>
{%- if site.spring != false and site.calls.enabled == true %}
    <div class="ocs__stack" id="quizSets">
      <p class="ocs__text" role="status">{{ quiz_strings.sets.loading }}</p>
    </div>
  </section>
</div>
<script type="module">
  import { baseurl, javaURI, fetchOptions, springEnabled } from '{{ site.baseurl }}/assets/js/api/config.js';
  import { QuizSetsPage } from '{{ site.baseurl }}/assets/js/projects/calls/quiz-sets.js';
  import * as motion from '{{ site.baseurl }}/assets/js/motion/index.js';
  QuizSetsPage.start({
    root: document.getElementById('quizSets'),
    strings: {{ calls_strings | jsonify }},
    words: {{ quiz_strings | jsonify }},
    config: { baseurl, javaURI, fetchOptions, springEnabled },
    motion,
    registry: { reasons: {% include projects/calls/registry.html kind="reasons" %} },
  });
</script>
{%- else %}
    <p class="ocs__callout">{{ calls_strings.text.turned_off }}</p>
  </section>
</div>
{%- endif %}
