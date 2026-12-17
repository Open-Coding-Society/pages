---
layout: projects/calls/screen
title: Room TV
permalink: /calls/display/
search_exclude: true
---
{%- comment -%}
The room TV: a classroom TV's browser left on /calls/display/ pairs with a code a teacher claims on
their phone (/calls/display/claim/), then shows the room's board, and the screens people allowed onto
it during a call (Galène only). A teacher's own laptop can open /calls/display/?course=CSA or ?group=12
instead, through their sign-in. js/display-page.js does it all with every system's room TV modules
(data/display_modules/, through CallDisplayHost); the words are data/display.yml and each module's
own file. Without Spring, or with calls off, the page says calls are off and loads nothing. See
docs/room-display.md and docs/TV-STICKS.md.
{%- endcomment -%}
{%- assign display_strings = site.data.projects.calls.display -%}
<main class="ocs__screen ocs__screen--cover" data-screen data-display aria-labelledby="display-title">
  <div class="ocs__card-header">
    <h2 class="ocs__section-title" id="display-title">{{ site.title }}</h2>
    <time class="ocs__clock"></time>
  </div>
{%- if site.spring != false and site.calls.enabled == true %}
  <h3 data-display-status>{{ display_strings.tv.connecting }}</h3>
</main>
<script type="module">
  import { baseurl, javaURI, fetchOptions } from '{{ site.baseurl }}/assets/js/api/config.js';
  import { DisplayPage } from '{{ site.baseurl }}/assets/js/projects/calls/display-page.js';
  import * as motion from '{{ site.baseurl }}/assets/js/motion/index.js';
  DisplayPage.start({
    root: document.querySelector('[data-display]'),
    baseurl,
    javaURI,
    fetchOptions,
    motion,
    strings: {{ display_strings | jsonify }},
    siteTitle: {{ site.title | jsonify }},
    registry: {
      display_modules: {% include projects/calls/registry.html kind="display_modules" %},
    },
    upcomingUrl: {% if site.data.projects.events %}'{{ site.baseurl }}/events/upcoming.json'{% else %}null{% endif %},
  });
</script>
{%- else %}
  <p>{{ display_strings.tv.calls_off }}</p>
</main>
{%- endif %}
