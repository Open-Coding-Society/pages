---
layout: opencs
title: Room display
description: A classroom screen that shows the shared screen a teacher picks in a call.
permalink: /calls/display/
search_exclude: true
full_width: true
---
{%- comment -%}
/calls/display/?group=12 or ?course=CSA: the room display of that group's or class's call, for a
classroom TV signed in as a teacher. A teacher opens it from the call's People list
(CallLink.forDisplay in js/call-link.js). It joins with a pass that may only watch, shows the
shared screen a teacher picks in the call, and while nothing is picked, the course's Coming up bar:
the Courses system's ocs_calendar_ticker.html, which reads the course from ?course= and shows no
bar for a group. js/call-display.js builds it in the ocs__screen grammar; this system has no
stylesheet. Its words are data/calls.yml, handed to the page as JSON.

The same gate as /calls/: the scripts and the bar load only when this site runs Spring and
_config.yml's calls.enabled is true. Otherwise the page says calls are off and sends nothing.
{%- endcomment -%}
{%- assign calls_strings = site.data.projects.calls.calls -%}
{%- if site.spring != false and site.calls.enabled == true %}
<section class="ocs__screen" id="callDisplay">
  <p class="ocs__callout" role="status">{{ calls_strings.text.loading }}</p>
</section>
<div id="callDisplayTicker" hidden>
{% include ocs_calendar_ticker.html course_param="course" %}
</div>

<script type="module">
  import { baseurl, javaURI, fetchOptions, springEnabled } from '{{ site.baseurl }}/assets/js/api/config.js';
  import { CallDisplay } from '{{ site.baseurl }}/assets/js/projects/calls/call-display.js';

  CallDisplay.start({
    root: document.getElementById('callDisplay'),
    ticker: document.getElementById('callDisplayTicker'),
    strings: {{ calls_strings | jsonify }},
    config: { baseurl, javaURI, fetchOptions, springEnabled },
  });
</script>
{%- else %}
<div class="ocs__container ocs__container--fill" id="callDisplay">
  <p class="ocs__callout">{{ calls_strings.text.turned_off }}</p>
</div>
{%- endif %}
