---
microblog: true
toc: false
layout: post
title: OCS Education
description: Making OCS lessons and builders engaging with Socratic education, gamification, AI grading, communication and help.
permalink: /capstone/ocs-education/
capstone_project:
  course: CSH
  school_year: "2026-2027"
  title: "OCS Education"
  description: "Making OCS lessons and builders engaging: Socratic and AI-infused lessons, builder templates, a new home page and Builder menu, and the Identity Forge, Toolchain Trail and Wayfinding World vision."
  team: "Yash P"
---

<!-- markdownlint-capture -->
<!-- markdownlint-disable -->
{% assign data = site.data.projects.capstone.ocs_education_infograph %}
{% comment %}
  Capstone page body for /capstone/ocs-education/.
  Built only from shared ocs__ grammar (_sass/open-coding/elements): no page-specific classes or styles.
  All text lives in _projects/systems/capstone/data/ocs_education_infograph.yml.
{% endcomment %}
<div class="ocs__container">

<div class="ocs__card">
<div class="ocs__badge">Capstone</div>
<p class="ocs__lead">{{ data.Tagline | escape }}</p>
<p>{{ data.Description | escape }}</p>
<div class="ocs__stats">
<div class="ocs__stat"><span class="ocs__stat-value">{{ data.Workstreams | size }}</span><span class="ocs__stat-label">workstreams</span></div>
<div class="ocs__stat"><span class="ocs__stat-value">{{ data.Themes | size }}</span><span class="ocs__stat-label">themes</span></div>
<div class="ocs__stat"><span class="ocs__stat-value">{{ data.Team | size }}</span><span class="ocs__stat-label">team members</span></div>
</div>
<div class="ocs__split">
<div class="ocs__visual"><div class="ocs__team"><span class="ocs__team-label">Team</span><span class="ocs__team-name">{{ data.Team | join: ", " }}</span></div></div>
<div class="ocs__visual"><div class="ocs__team"><span class="ocs__team-label">Themes</span><span class="ocs__team-name">{% for theme in data.Themes %}<span class="ocs__status-pill">{{ theme }}</span> {% endfor %}</span></div></div>
</div>
</div>

{% for stream in data.Workstreams %}
<div class="ocs__card">
<h2 class="ocs__section-title">{{ forloop.index }}. {{ stream.name | escape }} {% if stream.status == "started" %}<span class="ocs__status-pill ocs__status-pill--good">Started</span>{% elsif stream.status == "exists" %}<span class="ocs__status-pill ocs__status-pill--warn">Exists, needs work</span>{% elsif stream.status == "prototype" %}<span class="ocs__status-pill ocs__status-pill--warn">Prototype</span>{% else %}<span class="ocs__status-pill ocs__status-pill--neutral">Idea</span>{% endif %}</h2>
<div class="ocs__callout"><strong>Now:</strong> {{ stream.problem | escape }}</div>
<p class="ocs__lead">{{ stream.goal | escape }}</p>
{% if stream.links %}<div class="ocs__links">
{% for link in stream.links %}<a class="ocs__btn medium{% if forloop.first %} alert-green fill{% endif %}" href="{{ link.url | relative_url }}">{{ link.label | escape }}</a>
{% endfor %}</div>{% endif %}
</div>
{% endfor %}

<div class="ocs__card">
<h2 class="ocs__section-title">Related</h2>
<div class="ocs__links">
{% for link in data.Related %}<a class="ocs__btn medium" href="{{ link.url | relative_url }}">{{ link.label | escape }}</a>
{% endfor %}</div>
</div>

</div>
<!-- markdownlint-restore -->
