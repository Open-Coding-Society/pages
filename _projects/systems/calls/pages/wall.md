---
layout: opencs
title: Supervision wall
description: Watch your class's live calls at once, hear one of them, and join any of them.
permalink: /calls/wall/
search_exclude: true
sidebar: calls_sidebar
sidebar_project: calls
active_tab: calls-wall
comments: false
---
{%- comment -%}
The supervision wall (js/wall-page.js, UI-DIRECTION 6.8): a teacher picks up to calls.wall.max-rooms
live calls and watches them as muted tiles on watch passes of each call's own group, listens to one
at a time and joins any of them; under mesh it lists the live calls with Join. Staff only (Spring
refuses anyone else). Words: data/in_call.yml wall. Without Spring, or with calls off, the page says
calls are off and loads nothing. The plain opencs layout, not opencsplus, which asks Spring who is
signed in on every page.
{%- endcomment -%}
{%- assign words = site.data.projects.calls.in_call.wall -%}
<div class="ocs__split ocs__split--aside">
  <nav class="ocs__card" aria-label="{{ words.menu }}">
    <details open>
      <summary>{{ words.menu }}</summary>
      {%- include aesthetihawk/sidebar.html -%}
    </details>
  </nav>
  <section class="ocs__card ocs__stack" aria-labelledby="wall-title">
    <div class="ocs__card-header">
      <h2 class="ocs__section-title" id="wall-title">{{ words.title }}</h2>
    </div>
    <p class="ocs__text">{{ words.intro }}</p>
{%- if site.spring != false and site.calls.enabled == true %}
    <div class="ocs__stack" data-wall-page>
      <p class="ocs__text" role="status">{{ words.loading }}</p>
    </div>
  </section>
</div>
<script type="module">
  import { baseurl, javaURI, fetchOptions } from '{{ site.baseurl }}/assets/js/api/config.js';
  import { WallPage } from '{{ site.baseurl }}/assets/js/projects/calls/wall-page.js';
  WallPage.start({
    root: document.querySelector('[data-wall-page]'),
    baseurl,
    javaURI,
    fetchOptions,
    words: {{ words | jsonify }},
  });
</script>
{%- else %}
    <p class="ocs__text">{{ words.calls_off }}</p>
  </section>
</div>
{%- endif %}
