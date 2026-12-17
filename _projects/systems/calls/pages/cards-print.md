---
layout: projects/calls/screen
title: Answer cards
permalink: /calls/cards/print/
search_exclude: true
---
{%- comment -%}
The answer cards to print (/calls/cards/print/?course=CSA&count=30, js/answer-card-sheet.js): each
card's number, a letter on each edge and a QR code the reader's camera finds. It sends no request:
the class and count come from the address. The screen layout has no navbar or footer, so only the
cards print, two across on each page (the grammar's ocs__print). Words: data/quiz.yml cards. With
calls off, or without Spring, the page says calls are off and loads nothing. See docs/quiz.md.
{%- endcomment -%}
{%- assign calls_strings = site.data.projects.calls.calls -%}
{%- assign quiz_strings = site.data.projects.calls.quiz -%}
<main class="ocs__container ocs__stack" id="answerCardSheet" aria-labelledby="cards-print-title">
  <h2 class="ocs__section-title" id="cards-print-title">{{ quiz_strings.cards.page_title }}</h2>
{%- if site.spring != false and site.calls.enabled == true %}
</main>
<script type="module">
  import { baseurl } from '{{ site.baseurl }}/assets/js/api/config.js';
  import { AnswerCardSheet } from '{{ site.baseurl }}/assets/js/projects/calls/answer-card-sheet.js';
  AnswerCardSheet.start({
    root: document.getElementById('answerCardSheet'),
    words: {{ quiz_strings | jsonify }},
    config: { baseurl },
  });
</script>
{%- else %}
  <p class="ocs__callout">{{ calls_strings.text.turned_off }}</p>
</main>
{%- endif %}
