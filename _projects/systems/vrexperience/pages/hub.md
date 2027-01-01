---
layout: opencs
title: OCS VR
description: Play the OCS VR game on your own computer, or learn Godot and build a game of your own.
permalink: /vrexperience/
---
{%- comment -%} Newest first, which is the order to play them in. {%- endcomment -%}
{%- assign guides = site.categories["OCS VR"] -%}
<div class="ocs__container ocs__stack">
  <h1 class="ocs__section-title ocs__section-title--page">OCS VR</h1>
  <p class="ocs__text">OCS VR is a game where you build PCs and wire up networks. Students made it in Godot, a free program for making games. It goes with AP CSP Unit 4.</p>
  <section class="ocs__card ocs__stack">
    <h2 class="ocs__section-title">Play the game</h2>
    <p class="ocs__text">You need a Windows, Mac or Linux computer, not a Chromebook or a phone. You don't need a headset. Setting it up takes about 30 minutes the first time. Then you sign in with your OCS account.</p>
    <div class="ocs__links"><a class="ocs__btn accent fill" href="{{ '/godot/' | relative_url }}">Set up and play</a></div>
    {%- comment -%} The id is the address older links use. {%- endcomment %}
    <p class="ocs__text" id="adventures">Once you're playing, these guides explain the levels: {% for guide in guides %}<a href="{{ guide.url | relative_url }}">{{ guide.title | escape }}</a>{% unless forloop.last %}, {% endunless %}{% endfor %}.</p>
  </section>
  <section class="ocs__card ocs__stack">
    <h2 class="ocs__section-title">Build your own game</h2>
    <p class="ocs__text">Learn to use Godot, write your first script and make a small game.</p>
    <div class="ocs__links"><a class="ocs__btn accent fill" href="{{ '/godot/hello-world' | relative_url }}">Start with Hello World</a></div>
  </section>
  <section class="ocs__card ocs__stack">
    <h2 class="ocs__section-title">The lesson</h2>
    <p class="ocs__text">In <strong>Unit 4: Build a PC</strong> you read a short guide, play three levels of the game, answer questions and submit your work.</p>
    <div class="ocs__links"><a class="ocs__btn accent fill" href="{{ '/csp/unit-4/build-a-pc' | relative_url }}">Open the lesson</a></div>
  </section>
</div>
