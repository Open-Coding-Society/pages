---
microblog: true
toc: false
layout: post
title: OCS Assignments System
description: Students are making OCS grading faster, fairer, and cheaper to run. Submissions are graded by AI, first with each student's own key and then by the AI models hosted in the classroom, and a Grading Hub on the Pages frontend lets teachers, graders, and students do their work without the Spring admin views.
permalink: /capstone/submissions/
capstone_project:
  course: CSA
  school_year: "2026-2027"
  title: "OCS Assignments System"
  description: "Students are making OCS grading faster, fairer, and cheaper to run. Submissions are graded by AI, first with each student's own key and then by the AI models hosted in the classroom, and a Grading Hub on the Pages frontend lets teachers, graders, and students do their work without the Spring admin views."
  team: ["Katherine", "Aditya", "William", "Arnav", "Leon", "Akshaj", "Jacob", "Bridget", "Avantika", "Aaryav", "Nick", "Aneesh", "Rishabh"]
  product_owner: "Katherine"
  scrum_master: "Aditya"
  team_group: "OCS Grade Hub"
  links:
    frontend: https://github.com/Open-Coding-Society/pages
    backend: https://github.com/Open-Coding-Society/spring
---

<!-- markdownlint-capture -->
<!-- markdownlint-disable -->
{% assign data = site.data.projects.capstone.submissions_capstone_infograph %}
{% assign issue_base = "https://github.com/AAApages/AAApages/issues/" %}
{% comment %}
  Capstone page for /capstone/submissions/ (OCS Assignments System).
  Built only from shared ocs__ grammar (_sass/open-coding/elements): no page-specific classes or styles.
  All text lives in _projects/systems/capstone/data/submissions_capstone_infograph.yml.
{% endcomment %}
<div class="ocs__container">

<div class="ocs__card">
<a class="ocs__badge" href="{{ '/capstone/' | relative_url }}">{{ data.Badge }}</a>
<p class="ocs__lead">{{ data.Tagline }}</p>
<p>{{ data.Description }}</p>
<div class="ocs__links">
{% for link in data.Links %}<a class="ocs__btn medium{% if forloop.first %} accent fill{% endif %}" href="{{ link.url }}" target="_blank" rel="noopener noreferrer">{{ link.label }}</a>
{% endfor %}</div>
<div class="ocs__callout"><strong>{{ data.Group.name }}:</strong> {{ data.Group.internal }} · {{ data.Group.external }}. We grade with the models from <a href="{{ data.Group.partner.url | relative_url }}">{{ data.Group.partner.name }}</a>, which {{ data.Group.partner.note }}.</div>
<div class="ocs__stats">
<div class="ocs__stat"><span class="ocs__stat-value">{{ data.Team | size }}</span><span class="ocs__stat-label">team members</span></div>
<div class="ocs__stat"><span class="ocs__stat-value">{{ data.Focus | size }}</span><span class="ocs__stat-label">focus areas</span></div>
<div class="ocs__stat"><span class="ocs__stat-value">1</span><span class="ocs__stat-label">point per AI grade</span></div>
</div>
</div>

<div class="ocs__card">
<h2 class="ocs__section-title">Team</h2>
<ul class="ocs__entity-list">
{% for member in data.Team %}<li><strong>{{ member.name }}</strong>{% if member.role %} <span class="ocs__status-pill ocs__status-pill--good">{{ member.role }}</span>{% endif %}<br>{{ member.focus }}</li>
{% endfor %}</ul>
<div class="ocs__facts">
<div class="ocs__visual"><div class="ocs__team"><span class="ocs__team-label">Mentors</span><span class="ocs__team-name">{{ data.Mentorship.mentors | join: ", " }}</span></div></div>
<div class="ocs__visual"><div class="ocs__team"><span class="ocs__team-label">Former mentor</span><span class="ocs__team-name">{{ data.Mentorship.former_mentors | join: ", " }}</span></div></div>
<div class="ocs__visual"><div class="ocs__team"><span class="ocs__team-label">Past members</span><span class="ocs__team-name">{{ data.PastMembers | join: ", " }}</span></div></div>
</div>
<p class="ocs__text">{{ data.Mentorship.description }}</p>
</div>

{% for area in data.Focus %}
<div class="ocs__card">
<div class="ocs__card-header">
<h2 class="ocs__section-title">{{ forloop.index }}. {{ area.title }}</h2>
<span class="ocs__status">{{ area.team | join: " · " }}</span>
</div>
<p class="ocs__lead">{{ area.lead }}</p>
<div class="ocs__split ocs__split--aside-end">
<div class="ocs__keypoints">
{% for point in area.points %}<div class="ocs__keypoint"><span class="ocs__check">&#10003;</span><span>{{ point }}</span></div>
{% endfor %}</div>
<div class="ocs__visual">
<span class="ocs__team-label">On the board</span>
<ul class="ocs__entity-list">
{% for issue in area.issues %}{% case issue.status %}{% when "Done" %}{% assign pill = "ocs__status-pill--good" %}{% when "In progress", "In review" %}{% assign pill = "ocs__status-pill--warn" %}{% else %}{% assign pill = "ocs__status-pill--neutral" %}{% endcase %}<li><span class="ocs__status-pill {{ pill }}">{{ issue.status }}</span><br><a href="{{ issue_base }}{{ issue.number }}" target="_blank" rel="noopener noreferrer">#{{ issue.number }} {{ issue.title }}</a></li>
{% endfor %}</ul>
</div>
</div>
</div>
{% endfor %}

{% if data.Board %}
{% include ocs_kanban_board.html url=data.Board.url title=data.Board.title %}
{% endif %}

<div class="ocs__card">
<h2 class="ocs__section-title">Supporting work</h2>
<div class="ocs__grid ocs__grid--standard cols-2">
{% for item in data.Supporting %}<div class="ocs__grid-cell"><strong>{{ item.title }}</strong> <span class="ocs__status-pill">{{ item.team | join: ", " }}</span><br>{{ item.description }}<br>{% for n in item.issues %}<a href="{{ issue_base }}{{ n }}" target="_blank" rel="noopener noreferrer">#{{ n }}</a> {% endfor %}{% if item.link %}<a class="ocs__btn small" href="{{ item.link | relative_url }}">{{ item.linkLabel }}</a>{% endif %}</div>
{% endfor %}</div>
</div>

<div class="ocs__card">
<h2 class="ocs__section-title">Design notes</h2>
<div class="ocs__grid ocs__grid--standard">
{% for note in data.Notes %}<div class="ocs__grid-cell"><strong>{{ note.title }}</strong>
<div class="ocs__keypoints">
{% for item in note.items %}<div class="ocs__keypoint"><span class="ocs__check">&#10003;</span><span>{{ item }}</span></div>
{% endfor %}</div></div>
{% endfor %}</div>
<p class="ocs__text">Issue statuses as of {{ data.BoardSnapshot }}. The board above is live.</p>
</div>

</div>
<!-- markdownlint-restore -->

{% include projects/capstone/capstone-team-chat.html %}
