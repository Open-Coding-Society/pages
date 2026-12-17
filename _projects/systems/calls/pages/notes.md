---
layout: opencs
title: Room notes
description: A call's room notes, with the stills its presenter said OK to and the teacher's headings.
permalink: /calls/notes/
search_exclude: true
sidebar: calls_sidebar
sidebar_project: calls
active_tab: calls-notes
comments: false
---
{%- comment -%}
One saved record of a call's room notes (js/room-notes-page.js): its title, when it was saved, the
teacher's headings and the stills in order, with Delete for the teacher who saved it or an admin.
Spring writes each record's [[notes|<id>]] line into the call's chat, which links here with
?record=<id>. Words: data/in_call.yml notes_page. Without Spring, or with calls off, the page says
calls are off and loads nothing. The plain opencs layout, not opencsplus, which asks Spring who is
signed in on every page.
{%- endcomment -%}
{%- assign words = site.data.projects.calls.in_call.notes_page -%}
<div class="ocs__split ocs__split--aside">
  <nav class="ocs__card" aria-label="{{ words.menu }}">
    <details open>
      <summary>{{ words.menu }}</summary>
      {%- include aesthetihawk/sidebar.html -%}
    </details>
  </nav>
  <section class="ocs__card ocs__stack" aria-labelledby="notes-title">
    <div class="ocs__card-header">
      <h2 class="ocs__section-title" id="notes-title">{{ words.title }}</h2>
    </div>
    <p class="ocs__text">{{ words.intro }}</p>
{%- if site.spring != false and site.calls.enabled == true %}
    <div class="ocs__stack" data-room-notes>
      <p class="ocs__text" role="status">{{ words.loading }}</p>
    </div>
  </section>
</div>
<script type="module">
  import { javaURI, fetchOptions } from '{{ site.baseurl }}/assets/js/api/config.js';
  import { RoomNotesPage } from '{{ site.baseurl }}/assets/js/projects/calls/room-notes-page.js';
  RoomNotesPage.start({
    root: document.querySelector('[data-room-notes]'),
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
