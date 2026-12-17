---
layout: projects/calls/screen
title: Guest speaker
permalink: /calls/guest/
search_exclude: true
---
{%- comment -%}
A guest speaker's page, on a phone or a laptop: a teacher's invite link opens it with #invite=<token>
(a fragment, so the token never reaches a server log). js/guest-page.js reads the school's public
settings and the invite, checks the guest's camera and microphone, and joins once a teacher is in the
call; until then the guest waits in the lobby. A mesh call's messages come over Messages' chat socket.
Words: data/guests.yml (guest) and the glossary (data/calls.yml). Without Spring, or with calls off,
the page says calls are off and loads nothing. See docs/guests.md.
{%- endcomment -%}
{%- assign calls_strings = site.data.projects.calls.calls -%}
{%- assign guest_strings = site.data.projects.calls.guests -%}
<main class="ocs__container ocs__stack" id="guestPage" aria-labelledby="guest-title">
  <h2 class="ocs__section-title" id="guest-title">{{ guest_strings.guest.page_title }}</h2>
{%- if site.spring != false and site.calls.enabled == true %}
  <p class="ocs__callout" role="status">{{ guest_strings.guest.checking }}</p>
</main>
<script type="module">
  import { baseurl, javaURI, javaWebSocketURI, fetchOptions, springEnabled } from '{{ site.baseurl }}/assets/js/api/config.js';
  import { createChatSocket } from '{{ site.baseurl }}/assets/js/projects/messages/chat-socket.js';
  import { GuestPage } from '{{ site.baseurl }}/assets/js/projects/calls/guest-page.js';
  import * as motion from '{{ site.baseurl }}/assets/js/motion/index.js';
  GuestPage.start({
    root: document.getElementById('guestPage'),
    strings: {{ calls_strings | jsonify }},
    words: {{ guest_strings | jsonify }},
    config: { baseurl, javaURI, javaWebSocketURI, fetchOptions, springEnabled },
    createSocket: createChatSocket,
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
