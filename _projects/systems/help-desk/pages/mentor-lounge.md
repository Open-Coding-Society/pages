---
layout: opencs
title: Mentor lounge
description: A mentor's capstone teams, the help line with Visit, and the mentor's hours this month.
permalink: /help-desk/lounge/
search_exclude: true
comments: false
---
{%- comment -%}
The mentor lounge (js/mentor-lounge.js, words in data/lounge.yml): a mentor's capstone teams with
whether each call is on, their tickets on the help line with Visit, and the mentor's hours this month.
It uses the plain opencs layout, not opencsplus, so a site without Spring (site.spring false) or with
calls off sends Spring nothing: the page says so and loads no script. It is laid out like Calls home: the
title and intro on the page, then each part of the lounge in its own card. With capstone built, the
GitHub loop's Waiting on you and stack chips come in from capstone (its data/github_loop.yml and js),
handed to the lounge so its module imports nothing outside help-desk.
{%- endcomment -%}
{%- assign words = site.data.projects['help-desk'].lounge -%}
{%- assign github_loop = site.data.projects.capstone.github_loop -%}
<section class="ocs__stack" aria-labelledby="lounge-title">
  <h2 class="ocs__section-title ocs__section-title--page" id="lounge-title">{{ words.title }}</h2>
  <p class="ocs__text">{{ words.intro }}</p>
{%- if site.spring != false and site.calls.enabled == true %}
  <div class="ocs__stack" data-lounge>
    <p class="ocs__text" role="status">{{ words.loading }}</p>
  </div>
</section>
<script type="module">
  import { baseurl, javaURI, fetchOptions } from '{{ site.baseurl }}/assets/js/api/config.js';
  import { HelpDeskApi } from '{{ site.baseurl }}/assets/js/projects/help-desk/help-desk-api.js';
  import { MentorLounge } from '{{ site.baseurl }}/assets/js/projects/help-desk/mentor-lounge.js';
  import * as motion from '{{ site.baseurl }}/assets/js/motion/index.js';
{%- if github_loop %}
  import { GitHubRadar } from '{{ site.baseurl }}/assets/js/projects/capstone/github-radar.js';
  import { StackChips } from '{{ site.baseurl }}/assets/js/projects/capstone/stack-chips.js';
{%- endif %}
  MentorLounge.start({
    root: document.querySelector('[data-lounge]'),
    api: new HelpDeskApi({ javaURI, fetchOptions }),
    baseurl,
    teamsUrl: {{ '/capstone/teams.json' | relative_url | jsonify }},
    motion,
    words: {{ words | jsonify }},
{%- if github_loop %}
    github: {
      Radar: GitHubRadar,
      StackChips,
      connection: { javaURI: javaURI.replace(/\/+$/, ''), fetchOptions, fetch: (url, init) => fetch(url, init) },
      words: {{ github_loop | jsonify }},
    },
{%- endif %}
  });
</script>
{%- else %}
  <p class="ocs__text">{{ words.spring_off }}</p>
</section>
{%- endif %}
