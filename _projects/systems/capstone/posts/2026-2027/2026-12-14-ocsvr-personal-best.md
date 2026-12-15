---
toc: false
layout: post
title: OCS VR, Personal Best
description: Pick a mission you've finished in OCS VR and see your personal best on it, runs, best score, fastest time and how much you've improved since your first run. Uses the OCS VR Flask backend (vr-backend).
permalink: /capstone/ocsvr/personal-best/
school_year: "2026-2027"
---

{% assign data = site.data.projects.capstone.ocsvr_infograph %}
<!-- This code was generated using Claude (Anthropic). The personal best itself is worked out by the
     student's best_by_mission(attempts, mission_id) in vr-backend model/personal_best.py. -->
<!-- markdownlint-capture -->
<!-- markdownlint-disable MD033 -->
<div class="ocs__stack">
  <div class="ocs__card">
    <div class="ocs__badge">OCS VR</div>
    <h2 class="ocs__section-title">Personal Best</h2>
    <p class="ocs__description">Every time you finish a mission in OCS VR, your score and time are saved. Pick a mission you've finished to see your personal best on it: how many runs you've done, your best score, your fastest time, and how much you've improved since your first run.</p>
  </div>

  <div class="ocs__card" id="pb-message" hidden></div>

  <form class="ocs__card" id="pb-form" hidden>
    <div class="ocs__field">
      <label class="ocs__label" for="pb-mission">Mission</label>
      <select class="ocs__input" id="pb-mission"></select>
    </div>
  </form>

  <div class="ocs__card" id="pb-result" hidden>
    <div class="ocs__card-header">
      <h3 class="ocs__section-title" id="pb-title">Personal best</h3>
      <span class="ocs__status-pill" id="pb-pill"></span>
    </div>
    <p class="ocs__text" id="pb-summary"></p>
    <div class="ocs__table-wrap">
      <table class="ocs__table">
        <tbody>
          <tr><th>Runs</th><td id="pb-runs"></td></tr>
          <tr><th>Best score</th><td id="pb-best"></td></tr>
          <tr><th>Fastest time</th><td id="pb-fastest"></td></tr>
          <tr><th>Improvement since your first run</th><td id="pb-improvement"></td></tr>
        </tbody>
      </table>
    </div>
  </div>
</div>
<!-- markdownlint-restore -->

<script type="module">
  // This code was generated using Claude (Anthropic).
  import { baseurl, pythonURI, fetchOptions } from '{{site.baseurl}}/assets/js/api/config.js';

  const el = (id) => document.getElementById(id);

  // Mission names from the OCS VR data file; any mission not listed there gets a name made from its id.
  const NAMES = {
    {% for module in data.Modules %}{% for mission in module.missions %}"{{ mission.id }}": {{ mission.name | jsonify }},
    {% endfor %}{% endfor %}
  };
  function missionName(id) {
    if (NAMES[id]) return NAMES[id];
    const short = String(id).split(".").pop().replace(/_/g, " ");
    return short.charAt(0).toUpperCase() + short.slice(1);
  }

  // 75 -> "1:15"
  function clock(seconds) {
    if (seconds == null) return "None yet";
    const s = Math.round(Number(seconds));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }

  // ── Messages ────────────────────────────────────────────────────────────────────────

  function showMessage(text, linkText, linkHref) {
    const box = el("pb-message");
    box.textContent = text + " ";
    if (linkText) {
      const a = document.createElement("a");
      a.href = linkHref;
      a.textContent = linkText;
      box.appendChild(a);
    }
    box.hidden = false;
  }

  function explain(res, body) {
    el("pb-result").hidden = true;
    if (res.status === 401) return showMessage("Sign in with the same OCS account you use in the game to see your personal bests.", "Log in", `${baseurl}/login`);
    if (res.status === 403) return showMessage("Guest accounts can't use Personal Best. Sign in with your own OCS account.");
    if (res.status === 404 && !(body && body.message)) return showMessage("The Personal Best API isn't on this server yet.");
    showMessage((body && body.message) || `The Personal Best API answered ${res.status}. Try again later.`);
  }

  async function getJson(path) {
    const res = await fetch(`${pythonURI}/api/personalbest${path}`, fetchOptions);
    let body = null;
    try { body = await res.json(); } catch { body = null; }
    return { res, body };
  }

  // ── The result ──────────────────────────────────────────────────────────────────────

  function showResult(best) {
    el("pb-title").textContent = missionName(best.mission);
    const pill = el("pb-pill");
    const summary = el("pb-summary");

    if (!best.runs) {
      pill.textContent = "Not played";
      pill.className = "ocs__status-pill ocs__status-pill--neutral";
      summary.textContent = "You haven't finished this mission yet.";
    } else {
      pill.textContent = best.runs === 1 ? "1 run" : `${best.runs} runs`;
      pill.className = "ocs__status-pill " + (best.improvement > 0 ? "ocs__status-pill--good" : "ocs__status-pill--neutral");
      let change;
      if (best.runs === 1) change = "this was your first run";
      else if (best.improvement > 0) change = `up ${best.improvement} points since your first run`;
      else change = "your first run is still your best";
      summary.textContent = `Best ${best.best_score} · fastest ${clock(best.fastest_s)} · ${change}.`;
    }

    el("pb-runs").textContent = String(best.runs ?? 0);
    el("pb-best").textContent = best.best_score == null ? "None yet" : `${best.best_score}`;
    el("pb-fastest").textContent = clock(best.fastest_s);
    el("pb-improvement").textContent = best.runs ? `${best.improvement > 0 ? "+" : ""}${best.improvement} points` : "None yet";

    el("pb-message").hidden = true;
    el("pb-result").hidden = false;
  }

  async function loadBest() {
    const mission = el("pb-mission").value;
    if (!mission) return;
    try {
      const { res, body } = await getJson(`/${encodeURIComponent(mission)}`);
      if (res.status !== 200) return explain(res, body);
      showResult(body);
    } catch (err) {
      el("pb-result").hidden = true;
      showMessage("Can't reach the Personal Best API (the OCS VR backend) right now.");
    }
  }

  // ── Start: fill the menu with the missions this learner has finished ────────────────

  async function start() {
    try {
      const { res, body } = await getJson("/missions");
      if (res.status !== 200) return explain(res, body);
      const missions = Array.isArray(body && body.missions) ? body.missions : [];
      if (!missions.length) {
        return showMessage("You haven't finished any missions yet. Finish one in OCS VR, then come back to see your personal best.");
      }
      el("pb-mission").replaceChildren(...missions.map((id) => {
        const option = document.createElement("option");
        option.value = id;
        option.textContent = missionName(id);
        return option;
      }));
      el("pb-form").hidden = false;
      loadBest();
    } catch (err) {
      showMessage("Can't reach the Personal Best API (the OCS VR backend) right now.");
    }
  }

  el("pb-mission").addEventListener("change", loadBest);
  el("pb-form").addEventListener("submit", (event) => event.preventDefault());
  start();
</script>
