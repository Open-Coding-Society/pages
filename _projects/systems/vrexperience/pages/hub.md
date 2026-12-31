---
layout: opencs
title: OCS VR
description: Play the OCS VR game on your own computer, or open it in Godot and build your own.
permalink: /vrexperience/
---
{%- assign guides = site.posts | where: "vr_adventure", true | sort: "date" -%}
<div class="ocs__container ocs__stack">
  <h1 class="ocs__section-title">OCS VR</h1>
  <p class="ocs__text">OCS VR is a game about computers and networks, made by students in Godot. You build PCs and wire networks yourself. It goes with AP CSP Unit 4.</p>
  <section class="ocs__card ocs__stack">
    <h2 class="ocs__section-title">Play the game</h2>
    <p class="ocs__text">Get it on your own computer and log in with your OCS account. You don't need a headset.</p>
    <div class="ocs__links"><a class="ocs__btn accent fill" href="{{ '/godot/' | relative_url }}">Set up and play</a></div>
    {%- comment -%} The id is the address older links use. {%- endcomment %}
    <p class="ocs__text" id="adventures">Read about the levels: {% for guide in guides %}<a href="{{ guide.url | relative_url }}">{{ guide.title | escape }}</a>{% unless forloop.last %}, {% endunless %}{% endfor %}.</p>
  </section>
  <section class="ocs__card ocs__stack">
    <h2 class="ocs__section-title">Build your own</h2>
    <p class="ocs__text">Learn to use Godot, write your first script and make a small game.</p>
    <div class="ocs__links"><a class="ocs__btn accent fill" href="{{ '/godot/hello-world' | relative_url }}">Start with Hello World</a></div>
  </section>
  <section class="ocs__card ocs__stack">
    <h2 class="ocs__section-title">The lesson</h2>
    <p class="ocs__text"><strong>Unit 4: Build a PC</strong> is an OCS lesson that uses three levels of the game. You read a short guide, play the levels, answer questions and submit on OCS. It isn't open yet.</p>
  </section>
</div>
