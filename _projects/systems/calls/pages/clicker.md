---
layout: projects/calls/screen
title: Clicker
description: Run a call's show from a phone.
permalink: /calls/clicker/
search_exclude: true
---
{%- comment -%}
/calls/clicker/?group=12 (or ?course=CSA, ?dm=34, ?call=41): a teacher runs a call's stage from a
phone or a second laptop. The Lineup panel in the call links here, with a QR to scan. It uses the
screen layout (no site header or footer; data-screen turns on the grammar's screen rules and its
press), so the keys and the ring read at room scale. Everything is the ocs__ grammar, built by
js/call-clicker.js; its words are data/stage.yml. Like the call page, it loads its script only
when this site runs Spring and _config.yml's calls.enabled is true, and otherwise sends nothing.
See docs/stage.md in this system.
{%- endcomment -%}
{%- assign stage_words = site.data.projects.calls.stage -%}
{%- assign calls_strings = site.data.projects.calls.calls -%}
<main class="ocs__screen" id="callClicker" data-call="clicker">
  <div class="ocs__card-header">
    <h2 class="ocs__section-title">{{ stage_words.text.page_title }}</h2>
  </div>
{%- if site.spring != false and site.calls.enabled == true %}
  <p class="ocs__callout" role="status">{{ calls_strings.text.loading }}</p>
</main>

<script type="module">
  import { baseurl, javaURI, fetchOptions, springEnabled } from '{{ site.baseurl }}/assets/js/api/config.js';
  import { CallClicker } from '{{ site.baseurl }}/assets/js/projects/calls/call-clicker.js';
  import * as motion from '{{ site.baseurl }}/assets/js/motion/index.js';

  CallClicker.start({
    root: document.getElementById('callClicker'),
    stage: {{ stage_words | jsonify }},
    strings: {{ calls_strings | jsonify }},
    config: { baseurl, javaURI, fetchOptions, springEnabled },
    motion,
    registry: { reasons: {% include projects/calls/registry.html kind="reasons" %} },
  });
</script>
{%- else %}
  <p class="ocs__callout">{{ calls_strings.text.turned_off }}</p>
</main>
{%- endif %}
