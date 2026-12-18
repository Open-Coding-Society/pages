---
layout: opencs
title: Passport
description: Stamps for an event's booths, kept on this phone.
permalink: /events/passport/
regenerate: true
search_exclude: true
hide: true
sitemap: false
---
{%- comment -%}
The Night at the Museum passport (js/passport.js): a visitor's stamps for one event's booths, kept
only in this browser. The booths come from each event's booths: front matter at build time
(plugins/events.rb writes them with the words as script-safe JSON), so the page makes no request.
It works the same on a Flask-only site.
{%- endcomment -%}
<article class="ocs__container" data-passport aria-live="polite">
  <h2>{{ site.data.projects.events.event_registry.texts.passport.title | escape }}</h2>
</article>
<script type="application/json" data-passport-data>{{ site.data.events_passport_json }}</script>
<script type="module">
  import * as motion from '{{ site.baseurl }}/assets/js/motion/index.js';
  import { Passport } from '{{ site.baseurl }}/assets/js/projects/events/passport.js';

  Passport.start(document.querySelector('[data-passport]'), {
    data: JSON.parse(document.querySelector('script[data-passport-data]').textContent),
    storage: window.localStorage, motion, location: window.location, history: window.history, events: window, baseurl: '{{ site.baseurl }}',
  });
</script>
