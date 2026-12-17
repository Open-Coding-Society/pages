---
layout: projects/calls/screen
title: Lap screen
permalink: /calls/lap/
search_exclude: true
---
{%- comment -%}
Every laptop is the screen: /calls/lap/?course=CSA or ?group=12 shows the screens on the room TV on a
laptop, read only (js/lap-screen.js, Galène only). Students watch when calls.watch.students-allowed is
on and the teacher opened it from the call; staff always. Words: data/display.yml lap. Without Spring,
or with calls off, the page says calls are off and loads nothing.
{%- endcomment -%}
{%- assign display_strings = site.data.projects.calls.display -%}
<main class="ocs__container ocs__stack" aria-labelledby="lap-title">
  <div class="ocs__card-header">
    <h2 class="ocs__section-title" id="lap-title">{{ display_strings.lap.title }}</h2>
  </div>
{%- if site.spring != false and site.calls.enabled == true %}
  <div class="ocs__stack" data-lap>
    <p class="ocs__text" role="status">{{ display_strings.lap.connecting }}</p>
  </div>
</main>
<script type="module">
  import { baseurl, javaURI, fetchOptions } from '{{ site.baseurl }}/assets/js/api/config.js';
  import { LapScreen } from '{{ site.baseurl }}/assets/js/projects/calls/lap-screen.js';
  import * as motion from '{{ site.baseurl }}/assets/js/motion/index.js';
  LapScreen.start({
    root: document.querySelector('[data-lap]'),
    baseurl,
    javaURI,
    fetchOptions,
    motion,
    words: {{ display_strings | jsonify }},
  });
</script>
{%- else %}
  <p class="ocs__text">{{ display_strings.tv.calls_off }}</p>
</main>
{%- endif %}
