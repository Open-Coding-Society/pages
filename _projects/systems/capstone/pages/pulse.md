---
layout: opencs
title: Team pulse
description: Every capstone team's light for today, blocked first, with the reason and On my way.
permalink: /capstone/pulse/
search_exclude: true
sidebar: calls_sidebar
sidebar_project: calls
comments: false
---
{%- comment -%}
The teachers' team pulse wall: every capstone team's light for today (Spring's GET /api/andon), blocked
first, with the reason, who set it, the team's room and On my way (js/pulse-wall.js). ?course=CSA shows
one class's teams. It reads again every capstone.andon.wall-refresh-seconds, also in a background tab,
where a new red light puts "● 1 red · " before the title and, on a device with sounds on, knocks.

Words: data/capstone_extras.yml (wall); the lights' words are the Team Room Pulse section's
(data/team_room_sections/pulse.yml). Each team's room is the newest capstone post that names its
team_group. The andon routes ride on the calls API, so without Spring, or with calls off, the page says
so and loads nothing. Like the calls tool pages it uses the plain opencs layout with the Calls sidebar
beside it: opencsplus asks Spring who is signed in on every page, and a Flask-only site must send nothing.
The Calls menu shows when the Calls system is installed (its plugins/calls_sidebar.rb makes the list);
the capstone system also builds without it, and then the wall stands alone at full width.
{%- endcomment -%}
{%- assign pulse_words = site.data.projects.capstone.capstone_extras.wall -%}
{%- assign pulse_lights = site.data.projects.capstone.team_room_sections.pulse.text -%}
{%- assign calls_menu = site.data.projects.calls.calls_sidebar -%}
{%- if calls_menu %}
<div class="ocs__split ocs__split--aside">
  <nav class="ocs__card" aria-label="{{ pulse_words.menu }}">
    <details open>
      <summary>{{ pulse_words.menu }}</summary>
      {%- include aesthetihawk/sidebar.html -%}
    </details>
  </nav>
{%- else %}
<div>
{%- endif %}
  <section class="ocs__card ocs__stack" aria-labelledby="pulse-title">
    <div class="ocs__card-header">
      <h2 class="ocs__section-title ocs__section-title--page" id="pulse-title">{{ pulse_words.title }}</h2>
    </div>
    <p class="ocs__text">{{ pulse_words.intro }}</p>
{%- if site.spring != false and site.calls.enabled == true %}
    <div class="ocs__stack" data-pulse-wall></div>
  </section>
</div>
<script type="module">
  import { baseurl, javaURI, fetchOptions } from '{{ site.baseurl }}/assets/js/api/config.js';
  import { PulseWall } from '{{ site.baseurl }}/assets/js/projects/capstone/pulse-wall.js';
  import * as motion from '{{ site.baseurl }}/assets/js/motion/index.js';
  PulseWall.start({
    root: document.querySelector('[data-pulse-wall]'),
    api: { javaURI, fetchOptions },
    baseurl,
    motion,
    words: {{ pulse_words | jsonify }},
    lights: {{ pulse_lights | jsonify }},
    teamPages: [
{%- assign pulse_first = true -%}
{%- for pulse_post in site.posts -%}
{%- assign pulse_group = pulse_post.capstone_project.team_group -%}
{%- if pulse_group -%}
{%- unless pulse_first %},{% endunless -%}
{%- assign pulse_first = false -%}
[{{ pulse_group | jsonify | replace: '</', '<\/' }},{{ pulse_post.url | jsonify | replace: '</', '<\/' }}]
{%- endif -%}
{%- endfor -%}
],
    course: PulseWall.course(new URLSearchParams(location.search).get('course')),
    showcase: {{ site.data.projects.capstone.github_showcase.wall | jsonify }},
  });
</script>
{%- else %}
    <p class="ocs__text">{{ pulse_words.calls_off }}</p>
  </section>
</div>
{%- endif %}
