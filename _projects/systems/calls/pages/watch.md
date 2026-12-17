---
layout: projects/calls/screen
title: Demo Night
permalink: /calls/watch/
search_exclude: true
---
{%- comment -%}
Silent Demo Night's booth guests, on a phone or a laptop: a teacher at the door hands out a link
(/calls/watch/?event=<slug>#code=<code>) or the code itself. js/watch-page.js reads the school's public
settings, lists the event's booths with the code as its key (a fragment, so the code never reaches a
server log), and shows a booth's shared screens with no sound while a teacher is there. Words:
data/guests.yml (watch) and the glossary (data/calls.yml). Without Spring, or with calls off, the page
says calls are off and loads nothing. See docs/guests.md.
{%- endcomment -%}
{%- assign calls_strings = site.data.projects.calls.calls -%}
{%- assign guest_strings = site.data.projects.calls.guests -%}
<main class="ocs__container ocs__stack" id="watchPage" aria-labelledby="watch-title">
  <h2 class="ocs__section-title" id="watch-title">{{ guest_strings.watch.page_title }}</h2>
{%- if site.spring != false and site.calls.enabled == true %}
  <p class="ocs__callout" role="status">{{ guest_strings.watch.checking }}</p>
</main>
<script type="module">
  import { baseurl, javaURI, fetchOptions, springEnabled } from '{{ site.baseurl }}/assets/js/api/config.js';
  import { WatchPage } from '{{ site.baseurl }}/assets/js/projects/calls/watch-page.js';
  import * as motion from '{{ site.baseurl }}/assets/js/motion/index.js';
  WatchPage.start({
    root: document.getElementById('watchPage'),
    strings: {{ calls_strings | jsonify }},
    words: {{ guest_strings | jsonify }},
    config: { baseurl, javaURI, fetchOptions, springEnabled },
    motion,
    registry: { reasons: {% include projects/calls/registry.html kind="reasons" %} },
  });
</script>
<footer class="ocs__container">
  <p class="ocs__text"><a href="{{ site.baseurl }}/calls/privacy/">{{ site.data.projects.calls.privacy.link }}</a></p>
</footer>
{%- else %}
  <p class="ocs__callout">{{ calls_strings.text.turned_off }}</p>
</main>
{%- endif %}
