---
layout: opencs
title: What calls keep
description: The calls data sheet. What calls, room TVs, events and the capstone tools keep, and what they read from a team's GitHub repo, where, for how long, who can see it and how it is deleted.
permalink: /calls/privacy/
search_exclude: true
sidebar: calls_sidebar
sidebar_project: calls
active_tab: calls-privacy
full_width: true
comments: false
---
{%- comment -%}
The calls data sheet (js/privacy-page.js, words in data/privacy.yml). Spring serves the sheet to anyone at
GET /api/calls/privacy from its docs/data-inventory.yml, which DataInventoryTest holds against the code;
the page also reads GET /api/calls/settings/public to say which switches this school turned on. Without
Spring, or with calls off, the page says the sheet comes from the calls server and loads nothing. The plain
opencs layout, not opencsplus, which asks Spring who is signed in on every page. Full width, as Calls is, so
the entries sit two to a row. The whole page is ocs__print, so a dark theme prints dark ink on paper.
{%- endcomment -%}
{%- assign words = site.data.projects.calls.privacy -%}
<div class="ocs__split ocs__split--aside ocs__print">
  <nav class="ocs__card" aria-label="{{ words.menu }}">
    <details open>
      <summary>{{ words.menu }}</summary>
      {%- include aesthetihawk/sidebar.html -%}
    </details>
  </nav>
  <section class="ocs__card ocs__stack" aria-labelledby="privacy-title">
    <div class="ocs__card-header">
      <h2 class="ocs__section-title ocs__section-title--page" id="privacy-title">{{ words.title }}</h2>
    </div>
    <p class="ocs__text">{{ words.intro }}</p>
{%- if site.spring != false and site.calls.enabled == true %}
    <div class="ocs__stack" data-privacy-sheet>
      <p class="ocs__text" role="status">{{ words.loading }}</p>
    </div>
  </section>
</div>
<script type="module">
  import { javaURI, fetchOptions } from '{{ site.baseurl }}/assets/js/api/config.js';
  import { PrivacyPage } from '{{ site.baseurl }}/assets/js/projects/calls/privacy-page.js';
  PrivacyPage.start({
    root: document.querySelector('[data-privacy-sheet]'),
    javaURI,
    fetchOptions,
    words: {{ words | jsonify }},
  });
</script>
{%- else %}
    <p class="ocs__text">{{ words.unavailable }}</p>
  </section>
</div>
{%- endif %}
