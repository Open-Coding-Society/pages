---
layout: opencs
title: Call
description: A video call for a group, a direct message or a class.
permalink: /calls/
search_exclude: true
full_width: true
---
{%- comment -%}
/calls/?group=12, ?dm=34 or ?course=csa: that group's, conversation's or class's video call;
?call=41 a call that is live now; /calls/ alone is Calls home. Messages' Call link opens it
(CallLink in js/call-link.js). Everything on the page is the ocs__ grammar, built by
js/call-page.js; this system has no stylesheet. Its words are data/calls.yml, handed to the page
as JSON, with every system's registry entries (data/<kind>/ in each system, through
_includes/registry.html) and the motion kit (assets/js/motion/).

Calls need Spring (its calls.enabled=true), so the page only loads its scripts when this site
runs Spring and _config.yml's calls.enabled is true. Otherwise it says calls are off and sends
nothing. By default the browsers carry the video themselves (Spring's calls.media=mesh), with
Spring passing their connection messages over Messages' chat socket; Galène's client
(assets/js/vendor/galene-protocol.js) loads only when Spring says Galène carries it.
/events/upcoming.json and /capstone/teams.json are handed in only when those systems are built,
so a site without them never asks for either. See README.md in this system.
{%- endcomment -%}
{%- assign calls_strings = site.data.projects.calls.calls -%}
<div class="ocs__container ocs__container--fill" id="callPage" data-call="page">
  <h2 class="ocs__section-title ocs__section-title--page">{{ calls_strings.text.page_title }}</h2>
{%- if site.spring != false and site.calls.enabled == true %}
  <p class="ocs__callout" role="status">{{ calls_strings.text.loading }}</p>
</div>

<section class="ocs__toasts" popover="manual" aria-label="{{ calls_strings.text.toasts }}" data-dismiss-label="{{ calls_strings.text.dismiss }}">
  <ol role="status"></ol>
  <ol role="alert"></ol>
</section>

<script type="module">
  import { baseurl, javaURI, javaWebSocketURI, pythonURI, fetchOptions, springEnabled } from '{{ site.baseurl }}/assets/js/api/config.js';
  import * as richText from '{{ site.baseurl }}/assets/js/chat/rich-text.js';
  import * as embed from '{{ site.baseurl }}/assets/js/projects/messages/conversation-embed.js';
  import { createChatSocket } from '{{ site.baseurl }}/assets/js/projects/messages/chat-socket.js';
  import { RecordMarkers } from '{{ site.baseurl }}/assets/js/projects/messages/record-markers.js';
  import { AgendaNotes } from '{{ site.baseurl }}/assets/js/projects/messages/agenda-notes.js';
  import { GitHubLinks } from '{{ site.baseurl }}/assets/js/projects/messages/github-links.js';
  import { CallPage } from '{{ site.baseurl }}/assets/js/projects/calls/call-page.js';
  import { CallNotesLine } from '{{ site.baseurl }}/assets/js/projects/calls/call-notes-line.js';
  import { CallReviewLine } from '{{ site.baseurl }}/assets/js/projects/calls/call-review-line.js';
  import * as motion from '{{ site.baseurl }}/assets/js/motion/index.js';

  // A saved notes record's line in the chat beside the call links to its record: the kind is registered
  // before the call page, and so its chat, starts.
  CallNotesLine.register(RecordMarkers, { baseurl, label: {{ site.data.projects.calls.in_call.notes_line.label | jsonify }} });
  // A walkthrough's review note reads "Note on <file> line <n>", linking to that line on GitHub.
  CallReviewLine.register(RecordMarkers, {{ site.data.projects.calls.code_together.review_line | jsonify }});

  CallPage.start({
    root: document.getElementById('callPage'),
    strings: {{ calls_strings | jsonify }},
    config: { baseurl, javaURI, javaWebSocketURI, pythonURI, fetchOptions, springEnabled },
    richText,
    embed,
    createSocket: createChatSocket,
    records: { RecordMarkers, AgendaNotes, GitHubLinks },
    motion,
    registry: {
      call_panels: {% include projects/calls/registry.html kind="call_panels" %},
      person_actions: {% include projects/calls/registry.html kind="person_actions" %},
      person_badges: {% include projects/calls/registry.html kind="person_badges" %},
      calls_home: {% include projects/calls/registry.html kind="calls_home" %},
      reasons: {% include projects/calls/registry.html kind="reasons" %},
    },
    teamsUrl: {% if site.data.projects.capstone %}'{{ site.baseurl }}/capstone/teams.json'{% else %}null{% endif %},
    upcomingUrl: {% if site.data.projects.events %}'{{ site.baseurl }}/events/upcoming.json'{% else %}null{% endif %},
  });
</script>
{%- comment -%} The Board panel draws a team's board with Kanban's own module (createKanbanSection) from this
empty board and Kanban's defaults; a module script runs after the page is read, so they come after it. {%- endcomment %}
{% include ocs_kanban_board_data.html %}
{% include ocs_kanban_board.html template=true %}
{%- else %}
  <p class="ocs__callout">{{ calls_strings.text.turned_off }}</p>
</div>
{%- endif %}
