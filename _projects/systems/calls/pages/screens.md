---
layout: opencs
title: Room TVs
description: The room TVs you paired, whether each is online, with Renew, Change and Unpair.
permalink: /calls/screens/
search_exclude: true
sidebar: calls_sidebar
sidebar_project: calls
comments: false
---
{%- comment -%}
Room TVs: the TVs this teacher paired (every TV, for an admin), when each stops being
paired, how it is doing and Renew, Change and Unpair (js/call-screens.js), then Need help? (_includes/tv-help.html). Words:
data/display.yml screens and help. Without Spring, or with calls off, the page says calls are off and loads nothing.

The page uses the plain opencs layout with the Calls sidebar beside it, as the broadcast console does,
not opencsplus: opencsplus asks Spring who is signed in on every page, and a site without Spring
(site.spring false) must send nothing.
{%- endcomment -%}
{%- assign display_strings = site.data.projects.calls.display -%}
<div class="ocs__split ocs__split--aside">
  {%- include projects/calls/calls-menu.html -%}
  <section class="ocs__card ocs__stack" aria-labelledby="screens-title">
    <div class="ocs__card-header">
      <h2 class="ocs__section-title" id="screens-title">{{ display_strings.screens.title }}</h2>
    </div>
    <p class="ocs__text">{{ display_strings.screens.intro }}</p>
{%- if site.spring != false and site.calls.enabled == true %}
    <div class="ocs__stack" data-screens>
      <p class="ocs__text" role="status">{{ display_strings.screens.loading }}</p>
    </div>
    {%- include projects/calls/tv-help.html %}
  </section>
</div>
<script type="module">
  import { baseurl, javaURI, fetchOptions } from '{{ site.baseurl }}/assets/js/api/config.js';
  import { CallScreens } from '{{ site.baseurl }}/assets/js/projects/calls/call-screens.js';
  import * as motion from '{{ site.baseurl }}/assets/js/motion/index.js';
  CallScreens.start({
    root: document.querySelector('[data-screens]'),
    baseurl,
    javaURI,
    fetchOptions,
    motion,
    words: {{ display_strings | jsonify }},
  });
</script>
{%- else %}
    <p class="ocs__text">{{ display_strings.tv.calls_off }}</p>
  </section>
</div>
{%- endif %}
