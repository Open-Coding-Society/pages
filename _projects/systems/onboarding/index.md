---
layout: opencs
title: Onboarding Adventure
description: Explore the CS Pathway through games and hands-on challenges.
permalink: /onboarding/
full_width: true
hide: true
---

<!-- markdownlint-capture -->
<!-- markdownlint-disable MD033 -->

<section class="onboarding" data-onboarding data-baseurl="{{ site.baseurl | escape }}">
  <header>
    <h1 class="onboarding__title">Onboarding Adventure</h1>
    <p><a href="{{ '/cs-pathway' | relative_url }}">Open the original CS Pathway</a></p>
  </header>
  <p role="status" data-onboarding-status>Loading your journey...</p>
  <div data-onboarding-intro hidden>
    <h2>Start your course</h2>
    <p>Play a short game to open each course menu. Already know where you're going? Show all the links.</p>
    <div class="ocs__stack">
      <div class="ocs__links">
        <button type="button" class="ocs__btn medium" data-onboarding-show-all aria-pressed="false">Show all links</button>
      </div>
      <div class="ocs__stack" data-onboarding-courses></div>
    </div>
  </div>
  <h2>Play</h2>
  <p>Explore the CS Pathway one game at a time.</p>
  <div class="ocs__grid ocs__grid--card cols-3" data-onboarding-cards="play"></div>
  <h2>Build</h2>
  <p>Make your own games and pages.</p>
  <div class="ocs__grid ocs__grid--card cols-3" data-onboarding-cards="build"></div>
  <noscript><p>JavaScript is required to play the onboarding prototype.</p></noscript>
</section>
<!-- Every course whose data file lists onboarding_menus; a course without them has no menus here. -->
<script type="application/json" data-onboarding-course-data>[{% assign separator = "" %}{% for entry in site.data %}{% assign course = entry[1].course %}{% if course.onboarding_menus %}{{ separator }}{"code": {{ course.code | jsonify }}, "title": {{ course.title | jsonify }}, "menus": {{ course.onboarding_menus | jsonify }}}{% assign separator = "," %}{% endif %}{% endfor %}]</script>
<script type="module" src="{{ '/assets/js/projects/onboarding/onboarding-home.js' | relative_url }}"></script>

<!-- markdownlint-restore -->
