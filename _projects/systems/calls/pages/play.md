---
layout: projects/calls/screen
title: Quiz
permalink: /calls/play/
search_exclude: true
---
{%- comment -%}
A student's phone plays the room TV's quiz (/calls/play/?course=CSA): js/play-page.js finds the class's
call, reads its quiz every quiz.poll-ms with the last ETag, and answers on a pad of lettered, shaped
keys (touch, or keys 1-4 and A-D). It shows the right answer after the reveal and team totals at the
end, never anyone's name. Words: data/quiz.yml (play) and the glossary (data/calls.yml). Without
Spring, or with calls off, the page says calls are off and loads nothing. See docs/quiz.md.
{%- endcomment -%}
{%- assign calls_strings = site.data.projects.calls.calls -%}
{%- assign quiz_strings = site.data.projects.calls.quiz -%}
<main class="ocs__container ocs__stack" id="playPage" aria-labelledby="play-title">
  <h2 class="ocs__section-title" id="play-title">{{ quiz_strings.play.page_title }}</h2>
{%- if site.spring != false and site.calls.enabled == true %}
  <p class="ocs__callout" role="status">{{ quiz_strings.play.loading }}</p>
</main>
<script type="module">
  import { baseurl, javaURI, fetchOptions, springEnabled } from '{{ site.baseurl }}/assets/js/api/config.js';
  import { PlayPage } from '{{ site.baseurl }}/assets/js/projects/calls/play-page.js';
  import * as motion from '{{ site.baseurl }}/assets/js/motion/index.js';
  PlayPage.start({
    root: document.getElementById('playPage'),
    strings: {{ calls_strings | jsonify }},
    words: {{ quiz_strings | jsonify }},
    config: { baseurl, javaURI, fetchOptions, springEnabled },
    motion,
    registry: { reasons: {% include projects/calls/registry.html kind="reasons" %} },
  });
</script>
{%- else %}
  <p class="ocs__callout">{{ calls_strings.text.turned_off }}</p>
</main>
{%- endif %}
