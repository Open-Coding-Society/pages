---
layout: post
microblog: true
toc: false
title: Qikr AI Education Incubation
description: Exploring how Open Coding Society can support Qikr AI's education incubation.
permalink: /capstone/vr-team-1/
capstone_project:
  course: CSP
  school_year: "2026-2027"
  team: "Aryan, Aaditya, Kashyap, Jake"
  product_owner: "Aryan"
  scrum_master: "Aaditya"
  team_group: "Qikr"
  image: "/images/capstone/qikr-heart-lesson.jpg"
  links:
    frontend: https://github.com/Open-Coding-Society/Qikr-AI
---

{% include projects/capstone/capstone-team-chat.html calendar_first=true %}
{% include projects/capstone/ocs-vr-projects.html %}

## Qikr AI Education Incubation

The team is exploring how to share Open Coding Society's educational
tools and experience with Qikr AI's education incubation. The collaboration
and its specific scope are still being discussed.

[Visit Qikr AI](https://www.qikr.ai/).

<!-- markdownlint-capture -->
<!-- markdownlint-disable -->
{% assign data = site.data.projects.capstone.qikr_infograph %}
{% comment %}
  Customer progress for /capstone/vr-team-1/ (Qikr AI demo).
  Built only from shared ocs__ grammar (_sass/open-coding/elements): no page-specific classes or styles.
  All text lives in _projects/systems/capstone/data/qikr_infograph.yml.
{% endcomment %}
<div class="ocs__container">

<div class="ocs__card">
<div class="ocs__badge">Customer demo</div>
<p class="ocs__lead">{{ data.Tagline | escape }}</p>
<p>{{ data.Description | escape }}</p>
<div class="ocs__links">
{% for link in data.Links %}<a class="ocs__btn medium{% if forloop.first %} alert-green fill{% endif %}" href="{{ link.url }}" target="_blank" rel="noopener noreferrer">{{ link.label | escape }}</a>
{% endfor %}</div>
<div class="ocs__stats">
{% for stat in data.Stats %}<div class="ocs__stat"><span class="ocs__stat-value">{{ stat.value | escape }}</span><span class="ocs__stat-label">{{ stat.label | escape }}</span></div>
{% endfor %}</div>
<div class="ocs__visual"><div class="ocs__team"><span class="ocs__team-label">Built with</span><span class="ocs__team-name">{% for tech in data.Stack %}<span class="ocs__status-pill">{{ tech | escape }}</span> {% endfor %}</span></div></div>
</div>

<div class="ocs__card">
<h2 class="ocs__section-title">In the headset</h2>
<div class="ocs__split">
{% for image in data.Images %}<div class="ocs__visual">
<img class="ocs__image-frame" src="{{ image.src | relative_url }}" alt="{{ image.alt | escape }}" loading="lazy">
<p>{{ image.caption | escape }}</p>
</div>
{% endfor %}</div>
</div>

<div class="ocs__card">
<h2 class="ocs__section-title">{{ data.Lesson.title | escape }}</h2>
<p class="ocs__lead">{{ data.Lesson.lead | escape }}</p>
<div class="ocs__grid ocs__grid--standard">
{% for step in data.Lesson.steps %}<div class="ocs__grid-cell"><strong>{{ step.name | escape }}</strong><br>{{ step.goal | escape }}</div>
{% endfor %}</div>
</div>

<div class="ocs__card">
<h2 class="ocs__section-title">What the demo does</h2>
<div class="ocs__grid ocs__grid--standard">
{% for feature in data.Features %}<div class="ocs__grid-cell"><strong>{{ feature.name | escape }}</strong><br>{{ feature.goal | escape }}</div>
{% endfor %}</div>
</div>

<div class="ocs__card">
<h2 class="ocs__section-title">Customer progress</h2>
<div class="ocs__table-wrap">
<table class="ocs__table">
<thead><tr><th>Date</th><th>What happened</th></tr></thead>
<tbody>
{% for row in data.Progress %}<tr><td>{{ row.date | escape }}</td><td>{{ row.event | escape }}</td></tr>
{% endfor %}</tbody>
</table>
</div>
</div>

<div class="ocs__card">
<h2 class="ocs__section-title">Sprints with Qikr</h2>
<p>Four sprints on the OCS business path, with a client demo and issues review at the end of each one.</p>
<div class="ocs__table-wrap">
<table class="ocs__table">
<thead><tr><th>Sprint</th><th>When</th><th>Focus</th></tr></thead>
<tbody>
{% for sprint in data.Sprints %}<tr><td>{{ sprint.name | escape }}</td><td>{{ sprint.when | escape }}</td><td>{{ sprint.focus | escape }}</td></tr>
{% endfor %}</tbody>
</table>
</div>
</div>

<div class="ocs__card">
<h2 class="ocs__section-title">Next</h2>
<ul>
{% for item in data.Next %}<li>{{ item | escape }}</li>
{% endfor %}</ul>
</div>

</div>
<!-- markdownlint-restore -->
