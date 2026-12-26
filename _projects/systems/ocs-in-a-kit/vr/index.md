---
layout: opencs
title: Index
permalink: /
regenerate: true
---

{% assign destinations = site.pages | concat: site.posts %}
{% assign hub = destinations | where: "url", "/vrexperience/" | first %}
{% assign godot = destinations | where: "url", "/godot/" | first %}
{::nomarkdown}
<div class="ocs__container ocs__stack ocs__stack--wide">
  <header class="ocs__card">
    <h2>VR Classroom</h2>
    <p>Learn how computers and networks work by playing a game on your laptop or in a VR headset.</p>
    {% unless hub %}<p>The VR hub is not part of this build yet.</p>{% endunless %}
  </header>
  <div class="ocs__hub-grid">
    {% if hub %}<a class="ocs__nav-card" href="{{ hub.url | relative_url }}"><strong class="ocs__nav-card-title">OCS VR</strong><p>See your missions, classes, and adventures.</p></a>{% endif %}
    {% if godot %}<a class="ocs__nav-card" href="{{ godot.url | relative_url }}"><strong class="ocs__nav-card-title">Godot Lessons</strong><p>Build a game with the engine behind OCS VR.</p></a>{% endif %}
    <a class="ocs__nav-card" href="{{ '/topics/' | relative_url }}"><strong class="ocs__nav-card-title">Topics</strong><p>Search lessons and references.</p></a>
  </div>
</div>
{:/}
