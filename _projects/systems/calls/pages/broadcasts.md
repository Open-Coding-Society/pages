---
layout: opencs
title: Broadcasts
description: Put an announcement, your screen, a camera or an encoder on the school's paired TVs.
permalink: /calls/broadcasts/
search_exclude: true
sidebar: calls_sidebar
sidebar_project: calls
active_tab: calls-broadcasts
comments: false
---
{%- comment -%}
The broadcast console (UI-DIRECTION 6.17): a teacher picks a source (a card, their screen, their
camera or an encoder), writes its title beside a preview of exactly what the TVs will show, picks the
screens by room and goes live on Spring's beat, with Cancel until two seconds before it. The student
TV station's waiting segments are approved or declined here too. Everything on the page is the ocs__
grammar, built by js/broadcast-console.js; its words are data/broadcasts.yml, handed in as JSON with
the reasons registry. The staff sidebar lists every Calls tool (plugins/calls_sidebar.rb).

The page uses the plain opencs layout with the sidebar beside it, not opencsplus: opencsplus asks
Spring who is signed in on every page, and a site without Spring (site.spring false) must send
nothing. Without Spring, or with calls off, the page says so and loads no script.
{%- endcomment -%}
{%- assign broadcast_words = site.data.projects.calls.broadcasts -%}
<div class="ocs__split ocs__split--aside">
  <nav class="ocs__card" aria-label="{{ broadcast_words.text.menu }}">
    <details open>
      <summary>{{ broadcast_words.text.menu }}</summary>
      {%- include aesthetihawk/sidebar.html -%}
    </details>
  </nav>
  <div class="ocs__container ocs__container--fill" id="broadcastConsole" data-broadcast="page">
    <h2 class="ocs__section-title ocs__section-title--page">{{ broadcast_words.text.page_title }}</h2>
{%- if site.spring != false and site.calls.enabled == true %}
    <p class="ocs__callout" role="status">{{ broadcast_words.text.loading }}</p>
  </div>
</div>

<section class="ocs__toasts" popover="manual" aria-label="{{ broadcast_words.text.toasts }}" data-dismiss-label="{{ broadcast_words.text.dismiss }}">
  <ol role="status"></ol>
  <ol role="alert"></ol>
</section>

<script type="module">
  import { baseurl, javaURI, fetchOptions } from '{{ site.baseurl }}/assets/js/api/config.js';
  import { BroadcastConsole } from '{{ site.baseurl }}/assets/js/projects/calls/broadcast-console.js';
  import * as motion from '{{ site.baseurl }}/assets/js/motion/index.js';

  BroadcastConsole.start({
    root: document.getElementById('broadcastConsole'),
    words: {{ broadcast_words | jsonify }},
    config: { baseurl, javaURI, fetchOptions },
    motion,
    registry: { reasons: {% include projects/calls/registry.html kind="reasons" %} },
  });
</script>
{%- else %}
    <p class="ocs__callout">{{ broadcast_words.text.turned_off }}</p>
  </div>
</div>
{%- endif %}
