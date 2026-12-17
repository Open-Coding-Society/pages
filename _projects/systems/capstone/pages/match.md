---
layout: opencs
title: Match night
description: Mentors and capstone teams rank each other for an event, and teachers confirm a fair match.
permalink: /capstone/match/
search_exclude: true
comments: false
---
{%- comment -%}
Match night (js/match-night.js, js/match-ranking.js, words in data/match_night.yml), opened from an event
page with match_night: true as /capstone/match/?event=<slug>. Mentors rank teams, a team's students rank
mentors, and a teacher sees Spring's stable match and confirms it (docs/match-night.md in Spring). The plain
opencs layout, so a site without Spring or with calls off sends Spring nothing.
{%- endcomment -%}
{%- assign words = site.data.projects.capstone.match_night -%}
<section class="ocs__card ocs__stack" aria-labelledby="match-title">
  <div class="ocs__card-header">
    <h2 class="ocs__section-title ocs__section-title--page" id="match-title">{{ words.title }}</h2>
  </div>
  <p class="ocs__text">{{ words.intro }}</p>
{%- if site.spring != false and site.calls.enabled == true %}
  <div class="ocs__stack" data-match-night>
    <p class="ocs__text" role="status">{{ words.loading }}</p>
  </div>
</section>
<script type="module">
  import { baseurl, javaURI, fetchOptions } from '{{ site.baseurl }}/assets/js/api/config.js';
  import { MatchNight } from '{{ site.baseurl }}/assets/js/projects/capstone/match-night.js';
  import * as motion from '{{ site.baseurl }}/assets/js/motion/index.js';
  MatchNight.start({
    root: document.querySelector('[data-match-night]'),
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
{%- endif %}
