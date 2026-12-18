---
layout: projects/calls/screen
title: Pair a room TV
permalink: /calls/display/claim/
search_exclude: true
---
{%- comment -%}
Claim a Screen: a teacher's phone pairs the room TV in front of them. The TV's QR opens this page with
#code=<code> (a fragment, so the code never reaches a server log); js/call-claim.js reads it, lists the
rooms the teacher moderates and posts the claim. Words: data/display.yml claim. Without Spring, or with
calls off, the page says calls are off and loads nothing. See docs/room-display.md.
{%- endcomment -%}
{%- assign display_strings = site.data.projects.calls.display -%}
<main class="ocs__container" aria-labelledby="claim-title">
  <section class="ocs__card ocs__stack">
    <div class="ocs__card-header">
      <h2 class="ocs__section-title" id="claim-title">{{ display_strings.claim.title }}</h2>
    </div>
{%- if site.spring != false and site.calls.enabled == true %}
    <div class="ocs__stack" data-claim>
      <p class="ocs__text" role="status">{{ display_strings.claim.loading }}</p>
    </div>
    {%- include projects/calls/tv-help.html %}
  </section>
</main>
<script type="module">
  import { baseurl, javaURI, fetchOptions } from '{{ site.baseurl }}/assets/js/api/config.js';
  import { CallClaim } from '{{ site.baseurl }}/assets/js/projects/calls/call-claim.js';
  import * as motion from '{{ site.baseurl }}/assets/js/motion/index.js';
  CallClaim.start({
    root: document.querySelector('[data-claim]'),
    baseurl,
    javaURI,
    fetchOptions,
    motion,
    words: {{ display_strings | jsonify }},
  });
</script>
<footer class="ocs__container">
  <p class="ocs__text"><a href="{{ site.baseurl }}/calls/privacy/">{{ site.data.projects.calls.privacy.link }}</a></p>
</footer>
{%- else %}
    <p class="ocs__text">{{ display_strings.tv.calls_off }}</p>
  </section>
</main>
{%- endif %}
