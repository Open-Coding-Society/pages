---
layout: opencs
title: Answer cards
description: Paper cards for answering the room TV's quiz without a phone.
permalink: /calls/cards/
search_exclude: true
sidebar: calls_sidebar
sidebar_project: calls
comments: false
---
{%- comment -%}
A class's paper answer cards (?course=CSA, js/answer-cards.js), for students without a phone: a
teacher reads the room during a question (js/card-scanner.js: the camera where the browser has
BarcodeDetector, taps everywhere), gives each student a card number and opens the cards to print
(/calls/cards/print/). Staff only. Without ?course= the page uses the teacher's class, or asks which.
Words: data/quiz.yml cards. Without Spring, or with calls off, the page says calls are off and loads
nothing. Like Quiz sets, it uses the plain opencs layout with the Calls sidebar. See docs/quiz.md.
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
  <section class="ocs__card ocs__stack" aria-labelledby="cards-title">
    <div class="ocs__card-header">
      <h2 class="ocs__section-title" id="cards-title">{{ quiz_strings.cards.page_title }}</h2>
    </div>
    <p class="ocs__text">{{ quiz_strings.cards.intro }}</p>
{%- if site.spring != false and site.calls.enabled == true %}
    <div class="ocs__stack" id="answerCards">
      <p class="ocs__text" role="status">{{ quiz_strings.cards.loading }}</p>
    </div>
  </section>
</div>
<script type="module">
  import { baseurl, javaURI, fetchOptions, springEnabled } from '{{ site.baseurl }}/assets/js/api/config.js';
  import { AnswerCardsPage } from '{{ site.baseurl }}/assets/js/projects/calls/answer-cards.js';
  import * as motion from '{{ site.baseurl }}/assets/js/motion/index.js';
  AnswerCardsPage.start({
    root: document.getElementById('answerCards'),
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
