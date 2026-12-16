---
layout: opencsplus
title: Help Desk
description: Ask classmates for help with a lesson or an assignment, or help someone else.
permalink: /help-desk/
active_tab: help_desk
opencsplus: true
search_exclude: true
---

<!-- markdownlint-capture -->
<!-- markdownlint-disable MD033 -->

{::nomarkdown}
{% comment %}
  The Help Desk across every lesson (_projects/systems/help-desk/). A lesson's own Help button, next to
  Microblog, is where a student asks about a part of that lesson; this page is for browsing every open
  request, following your own and keeping your helper profile.
{% endcomment %}
<div class="ocs__stack help-desk-page">
  <p>Stuck on a lesson or an assignment? Open the lesson and press <b>Help</b>, next to Microblog, to ask about the part you're on. Here you can browse every open request, volunteer to help, and say what you're good at. A match opens a private chat in <a href="{{ '/dm' | relative_url }}">Messages</a>.</p>
  {% if site.spring == false %}
  <p class="ocs__callout">The Help Desk needs the Spring backend, which this site doesn't run.</p>
  {% else %}
  <div data-help-desk-page>
    <div class="ocs__loading"><div class="ocs__spinner"></div><p class="ocs__text">Loading the Help Desk…</p></div>
  </div>
  <script type="module">
    import { javaURI, javaWebSocketURI, fetchOptions } from {{ '/assets/js/api/config.js' | relative_url | jsonify }};
    import { HelpDeskStart } from {{ '/assets/js/projects/help-desk/help-desk-start.js' | relative_url | jsonify }};
    HelpDeskStart.page(document.querySelector('[data-help-desk-page]'), {
      javaURI,
      fetchOptions,
      baseurl: {{ site.baseurl | jsonify }},
      // Live updates use Messages' socket; the page works without it.
      createSocket: () => import({{ '/assets/js/projects/messages/chat-socket.js' | relative_url | jsonify }})
        .then(module => module.createChatSocket(javaWebSocketURI, { onClose: () => {} })),
    });
  </script>
  {% endif %}
</div>
{:/nomarkdown}

<!-- markdownlint-restore -->
