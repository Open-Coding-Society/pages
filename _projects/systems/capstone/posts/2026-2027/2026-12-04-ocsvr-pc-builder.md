---
toc: false
layout: post
title: OCS VR, PC Build Checker
description: Pick a CPU, motherboard, RAM, graphics card, storage and power supply, and the Flask API checks that the parts work together.
permalink: /capstone/ocsvr/pc-builder/
school_year: "2026-2027"
---

<!-- This code was generated using Claude (Anthropic). -->
<!-- markdownlint-disable MD033 -->
<div class="ocs__stack">
  <div class="ocs__card">
    <div class="ocs__badge">OCS VR</div>
    <h2 class="ocs__section-title">PC Build Checker</h2>
    <p class="ocs__description">Pick parts that work together. The checker scores your build, adds up the power it needs and lists anything that does not fit.</p>
  </div>

  <div class="ocs__card" id="pc-message" hidden></div>
  <div class="ocs__card" id="pc-signin" hidden></div>

  <form class="ocs__card ocs__stack" id="pc-form">
    <h3 class="ocs__section-title">Build a PC</h3>
    <div class="ocs__field">
      <label class="ocs__label" for="pc-name">Build name</label>
      <input class="ocs__input" id="pc-name" maxlength="60" autocomplete="off" required>
    </div>
    <div class="ocs__stack" id="pc-selects"></div>
    <button type="submit" class="ocs__btn pill accent fill">Check build</button>
  </form>

  <div class="ocs__card ocs__stack" id="pc-result" hidden>
    <h3 class="ocs__section-title">Result</h3>
    <div><span class="ocs__status-pill ocs__status-pill--neutral" id="pc-status"></span></div>
    <p class="ocs__description" id="pc-score"></p>
    <p class="ocs__description" id="pc-watts"></p>
    <ul id="pc-problems"></ul>
  </div>

  <div class="ocs__card">
    <h3 class="ocs__section-title">My builds</h3>
    <div class="ocs__table-wrap">
      <table class="ocs__table">
        <thead>
          <tr><th>Name</th><th>Score</th><th>Compatible</th><th>Parts</th><th>Date</th><th></th></tr>
        </thead>
        <tbody id="pc-builds"></tbody>
      </table>
    </div>
  </div>
</div>

<script type="module">
  // This code was generated using Claude (Anthropic).
  // OCS VR pages use the team's own backend (vr-backend) and its accounts; see ocsvr-backend.js.
  import { vrURI, fetchOptions, mountVrSignIn } from '{{site.baseurl}}/assets/js/projects/capstone/ocsvr-backend.js';

  const el = (id) => document.getElementById(id);
  const LABELS = { cpu: "CPU", motherboard: "Motherboard", ram: "RAM", gpu: "Graphics card", storage: "Storage", psu: "Power supply" };
  let partsById = new Map();
  let types = [];

  function showMessage(text, linkText, linkHref) {
    const box = el("pc-message");
    box.textContent = text + " ";
    if (linkText) {
      const a = document.createElement("a");
      a.href = linkHref;
      a.textContent = linkText;
      box.appendChild(a);
    }
    box.hidden = false;
  }

  function signIn() {
    el("pc-message").hidden = true;
    mountVrSignIn(el("pc-signin"), start, "Sign in with your OCS VR account, the same one you use in the game, to check and save builds.");
  }

  function jsonOptions(method, body) {
    const opts = { ...fetchOptions, method };
    opts.headers = { ...(fetchOptions.headers || {}), "Content-Type": "application/json" };
    if (body !== undefined) opts.body = JSON.stringify(body);
    return opts;
  }

  async function errorText(res) {
    try {
      const data = await res.json();
      if (data && data.message) return String(data.message);
    } catch (err) { /* no body */ }
    return `The server answered ${res.status}.`;
  }

  function buildSelects() {
    const box = el("pc-selects");
    box.replaceChildren();
    types.forEach((type) => {
      const label = LABELS[type] || type;
      const field = document.createElement("div");
      field.className = "ocs__field";
      const lab = document.createElement("label");
      lab.className = "ocs__label";
      lab.htmlFor = `pc-sel-${type}`;
      lab.textContent = label;
      const sel = document.createElement("select");
      sel.className = "ocs__input";
      sel.id = `pc-sel-${type}`;
      sel.dataset.type = type;
      const first = document.createElement("option");
      first.value = "";
      first.textContent = `Choose a ${label.toLowerCase()}`;
      sel.appendChild(first);
      partsById.forEach((part) => {
        if (part.type !== type) return;
        const o = document.createElement("option");
        o.value = part.id;
        o.textContent = part.tier ? `${part.name} (${part.tier})` : part.name;
        sel.appendChild(o);
      });
      field.append(lab, sel);
      box.appendChild(field);
    });
  }

  function showResult(build) {
    const ok = !!build.compatible;
    const pill = el("pc-status");
    pill.textContent = ok ? "Compatible" : "Not compatible";
    pill.className = "ocs__status-pill " + (ok ? "ocs__status-pill--good" : "ocs__status-pill--bad");
    el("pc-score").textContent = `Score: ${build.score ?? "?"} / 100`;
    el("pc-watts").textContent = build.watts_needed != null ? `Power needed: ${build.watts_needed} W` : "Power needed: unknown";
    const list = el("pc-problems");
    list.replaceChildren();
    const problems = Array.isArray(build.problems) ? build.problems : [];
    if (!problems.length) {
      const li = document.createElement("li");
      li.textContent = "No problems found";
      list.appendChild(li);
    }
    problems.forEach((p) => {
      const li = document.createElement("li");
      li.textContent = String(p);
      list.appendChild(li);
    });
    el("pc-result").hidden = false;
  }

  function partNames(ids) {
    return (Array.isArray(ids) ? ids : []).map((id) => (partsById.get(id) || {}).name || id).join(", ");
  }

  function formatDate(value) {
    if (!value) return "";
    const d = new Date(value);
    return isNaN(d) ? String(value) : d.toLocaleDateString();
  }

  function renderBuilds(builds) {
    const body = el("pc-builds");
    body.replaceChildren();
    if (!builds.length) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 6;
      td.textContent = "No saved builds yet.";
      tr.appendChild(td);
      body.appendChild(tr);
      return;
    }
    builds.forEach((b) => {
      const tr = document.createElement("tr");
      const cells = [b.name ?? "", b.score != null ? `${b.score} / 100` : "", null, partNames(b.parts), formatDate(b.created_at)];
      cells.forEach((text, i) => {
        const td = document.createElement("td");
        if (i === 2) {
          const pill = document.createElement("span");
          pill.className = "ocs__status-pill " + (b.compatible ? "ocs__status-pill--good" : "ocs__status-pill--bad");
          pill.textContent = b.compatible ? "Yes" : "No";
          td.appendChild(pill);
        } else {
          td.textContent = text;
        }
        tr.appendChild(td);
      });
      const act = document.createElement("td");
      const del = document.createElement("button");
      del.type = "button";
      del.className = "ocs__btn pill accent fill";
      del.textContent = "Delete";
      del.addEventListener("click", () => removeBuild(b.id));
      act.appendChild(del);
      tr.appendChild(act);
      body.appendChild(tr);
    });
  }

  async function loadBuilds() {
    try {
      const res = await fetch(`${vrURI}/api/pcbuild`, fetchOptions);
      if (res.status === 401) { signIn(); return; }
      if (!res.ok) { showMessage(await errorText(res)); return; }
      const data = await res.json();
      renderBuilds(Array.isArray(data) ? data : (data.builds || []));
    } catch (err) {
      showMessage("Can't reach the build checker right now.");
    }
  }

  async function removeBuild(id) {
    el("pc-message").hidden = true;
    try {
      const res = await fetch(`${vrURI}/api/pcbuild/${encodeURIComponent(id)}`, jsonOptions("DELETE"));
      if (res.status === 401) { signIn(); return; }
      if (!res.ok) { showMessage(await errorText(res)); return; }
      await loadBuilds();
    } catch (err) {
      showMessage("Can't reach the build checker right now.");
    }
  }

  el("pc-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    el("pc-message").hidden = true;
    const parts = [];
    document.querySelectorAll("#pc-selects select").forEach((s) => { if (s.value) parts.push(s.value); });
    try {
      const res = await fetch(`${vrURI}/api/pcbuild/check`, jsonOptions("POST", { name: el("pc-name").value.trim(), parts }));
      if (res.status === 401) { signIn(); return; }
      if (!res.ok) { showMessage(await errorText(res)); return; }
      showResult(await res.json());
      await loadBuilds();
    } catch (err) {
      showMessage("Can't reach the build checker right now.");
    }
  });

  async function start() {
    try {
      const res = await fetch(`${vrURI}/api/pcbuild/parts`, fetchOptions);
      if (res.status === 401) { signIn(); return; }
      if (!res.ok) { showMessage(await errorText(res)); return; }
      const data = await res.json();
      const list = Array.isArray(data.parts) ? data.parts : [];
      partsById = new Map(list.map((p) => [p.id, p]));
      types = Array.isArray(data.types) && data.types.length ? data.types : Object.keys(LABELS);
      buildSelects();
      await loadBuilds();
    } catch (err) {
      showMessage("Can't reach the build checker right now.");
    }
  }

  start();
</script>
