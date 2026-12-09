---
microblog: true
toc: false
layout: post
title: OCS VR Projects
description: The OCS VR team's projects in one place, OCS Education VR, QIKR AI and ODIN Diagnostics, with links to each project's page.
permalink: /capstone/ocs-vr-projects/
capstone_project:
  course: CSH
  school_year: "2026-2027"
  title: "OCS VR Projects"
  description: "The OCS VR team's projects in one place: VR training for OCS Education, Qikr's AI in OCS learning, and the ODIN Diagnostics website."
  team: "Yash P"
---

<!-- markdownlint-capture -->
<!-- markdownlint-disable -->
{% assign data = site.data.projects.capstone.ocs_vr_projects_infograph %}
{% comment %}
  Capstone page body for /capstone/ocs-vr-projects/ (overview of the OCS VR team's projects).
  Built only from shared ocs__ grammar (_sass/open-coding/elements): no page-specific classes or styles.
  All text lives in _projects/systems/capstone/data/ocs_vr_projects_infograph.yml.
{% endcomment %}
<div class="ocs__container">

<div class="ocs__card">
<div class="ocs__badge">Capstone</div>
<p class="ocs__lead">{{ data.Tagline | escape }}</p>
<p>{{ data.Description | escape }}</p>
<div class="ocs__stats">
<div class="ocs__stat"><span class="ocs__stat-value">{{ data.Projects | size }}</span><span class="ocs__stat-label">projects</span></div>
<div class="ocs__stat"><span class="ocs__stat-value">{{ data.Team | size }}</span><span class="ocs__stat-label">team members</span></div>
</div>
<div class="ocs__visual"><div class="ocs__team"><span class="ocs__team-label">Team</span><span class="ocs__team-name">{{ data.Team | join: ", " }}</span></div></div>
</div>

{% for project in data.Projects %}
<div class="ocs__card">
<h2 class="ocs__section-title">{{ project.name | escape }} {% if project.status == "done" %}<span class="ocs__status-pill ocs__status-pill--good">Done</span>{% elsif project.status == "active" %}<span class="ocs__status-pill ocs__status-pill--warn">In progress</span>{% else %}<span class="ocs__status-pill ocs__status-pill--neutral">Planned</span>{% endif %}</h2>
<p class="ocs__lead">{{ project.summary | escape }}</p>
<p>{% for tech in project.stack %}<span class="ocs__status-pill">{{ tech }}</span> {% endfor %}</p>
{% if project.page or project.extras %}<div class="ocs__links">
{% if project.page %}<a class="ocs__btn medium alert-green fill" href="{{ project.page | relative_url }}">Project page</a>
{% endif %}{% for link in project.extras %}<a class="ocs__btn medium" href="{{ link.url | relative_url }}">{{ link.label | escape }}</a>
{% endfor %}</div>{% endif %}
</div>
{% endfor %}

</div>
<!-- markdownlint-restore -->
