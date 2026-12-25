---
toc: false
layout: post
title: OCS VR, Story Progress Map
description: Pick a Story chapter and see where you really are in it, Done, Next or Locked, with the missions you've only practised in Free Play marked separately. Uses the OCS VR Flask backend (vr-backend).
permalink: /capstone/ocsvr/story-progress/
school_year: "2026-2027"
---

{% assign data = site.data.projects.capstone.ocsvr_infograph %}
<!-- This code was generated using Claude (Anthropic). The map itself is worked out by the student's
     merge_progress(story, free_play, chapter) in vr-backend model/story_progress.py. -->
<!-- markdownlint-capture -->
<!-- markdownlint-disable MD033 -->
<div class="ocs__stack">
  <div class="ocs__card">
    <div class="ocs__badge">OCS VR</div>
    <h2 class="ocs__section-title">Story Progress Map</h2>
    <p class="ocs__description">In OCS VR, Story Mode unlocks missions one at a time, in order, and Free Play lets you play any mission you like. Pick a Story chapter to see where you really are in it: what's Done, what's Next, and what's still Locked. Missions you've only played in Free Play are marked Practised. Practice doesn't count as Story progress and never unlocks the next mission.</p>
  </div>

  <div class="ocs__card" id="sp-message" hidden></div>

  <form class="ocs__card ocs__stack" id="sp-form" hidden>
    <div class="ocs__grid ocs__grid--col2">
      <div class="ocs__field">
        <label class="ocs__label" for="sp-chapter">Story chapter</label>
        <select class="ocs__input" id="sp-chapter">
          <option value="irl">IRL: from plugging in a PC to building rigs</option>
          <option value="cloud">Cloud: inside the internet</option>
        </select>
      </div>
      <div class="ocs__field">
        <span class="ocs__label">Free Play</span>
        <label><input type="checkbox" id="sp-show-practice" checked> Show missions I've practised in Free Play</label>
      </div>
    </div>
  </form>

  <div class="ocs__card" id="sp-summary" hidden>
    <div class="ocs__card-header">
      <h3 class="ocs__section-title" id="sp-summary-title">Progress</h3>
      <span class="ocs__status-pill" id="sp-summary-pill"></span>
    </div>
    <p class="ocs__text" id="sp-summary-text"></p>
    <progress id="sp-bar" max="1" value="0" style="width: 100%;"></progress>
  </div>

  <div class="ocs__card" id="sp-map" hidden>
    <h3 class="ocs__section-title">The chapter, in order</h3>
    <div class="ocs__table-wrap">
      <table class="ocs__table">
        <thead>
          <tr><th>#</th><th>Mission</th><th>Story</th><th class="sp-practice-col">Free Play</th></tr>
        </thead>
        <tbody id="sp-rows"></tbody>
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

  // How each state from merge_progress is shown.
  const STATES = {
    done: { text: "Done", pill: "ocs__status-pill--good" },
    next: { text: "Next", pill: "ocs__status-pill--neutral" },
    locked: { text: "Locked", pill: "ocs__status-pill--bad" },
  };

  // ── Messages ────────────────────────────────────────────────────────────────────────

  function showMessage(text, linkText, linkHref) {
    const box = el("sp-message");
    box.textContent = text + " ";
    if (linkText) {
      const a = document.createElement("a");
      a.href = linkHref;
      a.textContent = linkText;
      box.appendChild(a);
    }
    box.hidden = false;
  }

  function hideResults() {
    el("sp-summary").hidden = true;
    el("sp-map").hidden = true;
  }

  function explain(res, body) {
    hideResults();
    if (res.status === 401) return showMessage("Sign in with the same OCS account you use in the game to see your Story progress.", "Log in", `${baseurl}/login`);
    if (res.status === 403) return showMessage("Guest accounts can't use the Story Progress Map. Sign in with your own OCS account.");
    if (res.status === 404 && !(body && body.message)) return showMessage("The Story Progress API isn't on this server yet.");
    showMessage((body && body.message) || `The Story Progress API answered ${res.status}. Try again later.`);
  }

  // ── The map ─────────────────────────────────────────────────────────────────────────

  let last = null;   // the last answer from the API, so the Free Play switch can redraw without asking again

  function drawMap() {
    if (!last) return;
    const showPractice = el("sp-show-practice").checked;
    const chapterName = el("sp-chapter").selectedOptions[0].textContent.split(":")[0];

    // Summary: "6 of 22 Story missions done, 3 practised in Free Play"
    el("sp-summary-title").textContent = `${chapterName} chapter`;
    const pill = el("sp-summary-pill");
    const finished = last.total > 0 && last.done === last.total;
    pill.textContent = finished ? "Chapter complete" : `${last.done} of ${last.total}`;
    pill.className = "ocs__status-pill " + (finished ? "ocs__status-pill--good" : "ocs__status-pill--neutral");
    let summary = `${last.done} of ${last.total} Story missions done`;
    if (showPractice) summary += `, ${last.practised} practised in Free Play`;
    const next = last.tasks.find((t) => t.state === "next");
    summary += next ? `. Next up: ${missionName(next.mission)}.` : ".";
    el("sp-summary-text").textContent = summary;
    el("sp-bar").max = Math.max(last.total, 1);
    el("sp-bar").value = last.done;

    // One row per mission, in chapter order.
    document.querySelectorAll(".sp-practice-col").forEach((c) => { c.hidden = !showPractice; });
    el("sp-rows").replaceChildren(...last.tasks.map((task, i) => {
      const tr = document.createElement("tr");
      const look = STATES[task.state] || { text: task.state, pill: "ocs__status-pill--neutral" };

      const num = document.createElement("td");
      num.textContent = String(i + 1);

      const name = document.createElement("td");
      const strong = document.createElement("strong");
      strong.textContent = missionName(task.mission);
      name.appendChild(strong);

      const story = document.createElement("td");
      const statePill = document.createElement("span");
      statePill.className = "ocs__status-pill " + look.pill;
      statePill.textContent = look.text;
      story.appendChild(statePill);

      const practice = document.createElement("td");
      practice.hidden = !showPractice;
      practice.textContent = task.practised ? "Practised" : "";

      tr.append(num, name, story, practice);
      return tr;
    }));

    el("sp-message").hidden = true;
    el("sp-summary").hidden = false;
    el("sp-map").hidden = false;
  }

  async function loadChapter() {
    const chapter = el("sp-chapter").value;
    try {
      const res = await fetch(`${pythonURI}/api/story_progress/${encodeURIComponent(chapter)}`, fetchOptions);
      let body = null;
      try { body = await res.json(); } catch { body = null; }
      if (res.status !== 200) return explain(res, body);
      last = body;
      drawMap();
    } catch (err) {
      hideResults();
      showMessage("Can't reach the Story Progress API (the OCS VR backend) right now.");
    }
  }

  // ── Start ───────────────────────────────────────────────────────────────────────────

  el("sp-chapter").addEventListener("change", loadChapter);
  el("sp-show-practice").addEventListener("change", drawMap);
  el("sp-form").addEventListener("submit", (event) => event.preventDefault());
  el("sp-form").hidden = false;
  loadChapter();
</script>
