---
layout: opencs
title: Tour
description: See how Open Coding Society fits together, or take the tour.
permalink: /tour/
full_width: true
hide: true
regenerate: true
---

<!-- markdownlint-capture -->
<!-- markdownlint-disable MD033 -->
{::nomarkdown}
{% assign tour = site.data.tour_route %}
{% if tour %}
<div class="ocs__container ocs__container--fill ocs__stack ocs__stack--wide" data-tour-map>
  <header class="ocs__stack">
    <h2 aria-level="1" data-tour-title>{{ tour.texts.title | escape }}</h2>
    <p class="ocs__text ocs__lead" data-tour-lead>{{ tour.texts.lead | escape }}</p>
    <div class="ocs__links" data-tour-actions></div>
  </header>

  <section aria-labelledby="tour-steps-title" data-tour-steps hidden>
    <h2 class="ocs__section-title" id="tour-steps-title">{{ tour.texts.steps_title | escape }}</h2>
    <div class="ocs__grid ocs__grid--card">
      {% for step in tour.first_steps %}
      <a class="ocs__nav-card" href="{{ step.url | relative_url }}"{% if step.link %} data-tour-course-link{% endif %}>
        <i class="fas {{ step.icon }}" aria-hidden="true"></i>
        <strong class="ocs__nav-card-title">{{ step.title | escape }}</strong>
        <p>{{ step.text | escape }}</p>
      </a>
      {% endfor %}
    </div>
  </section>

  <ol class="ocs__route" data-tour-route>
    {% for part in tour.parts %}
    <li class="ocs__route-part">
      <h2 class="ocs__route-name"><b class="ocs__route-mark"><i class="fas {{ part.icon }}" aria-hidden="true"></i></b> {{ part.title | escape }}</h2>
      <p class="ocs__route-line">{{ part.line | escape }}</p>
      <ol class="ocs__route-stops">
        {% for stop in part.stops %}
        <li class="ocs__route-stop" data-tour-stop="{{ stop.id | escape }}">
          <b class="ocs__route-mark"><i class="fas {{ stop.icon }}" aria-hidden="true"></i></b>
          <a class="ocs__route-link" href="{{ stop.url | relative_url }}"{% if stop.link %} data-tour-course-link{% endif %}>{{ stop.title | escape }}</a>
          <p class="ocs__route-text">{{ stop.text | escape }}</p>
        </li>
        {% endfor %}
      </ol>
    </li>
    {% endfor %}
    <li class="ocs__route-loop"><i class="fas fa-rotate-left" aria-hidden="true"></i> <b>{{ tour.texts.loop | escape }}</b></li>
  </ol>

  {% if tour.tips.size > 0 %}
  <section aria-labelledby="tour-tips-title">
    <h2 class="ocs__section-title" id="tour-tips-title">{{ tour.texts.tips_title | escape }}</h2>
    <ul>
      {% for tip in tour.tips %}
      <li>{% if tip.url %}<a href="{{ tip.url | relative_url }}">{{ tip.title | escape }}</a>{% else %}<b>{{ tip.title | escape }}</b>{% endif %}: {{ tip.text | escape }}</li>
      {% endfor %}
    </ul>
  </section>
  {% endif %}
</div>
{% endif %}
{:/nomarkdown}
<!-- markdownlint-restore -->
