---
toc: false
layout: post
title: OCS VR, Route Finder
description: Pick a network, break some cables and see the route a packet takes from one device to another, or that there is none. Uses the OCS VR Flask backend (vr-backend).
permalink: /capstone/ocsvr/route-finder/
school_year: "2026-2027"
---

<!-- This code was generated using Claude (Anthropic). The route itself is found by the student's
     find_route(links, start, goal) in vr-backend model/route.py. -->
<!-- markdownlint-capture -->
<!-- markdownlint-disable MD033 -->
<div class="ocs__stack">
  <div class="ocs__card">
    <div class="ocs__badge">OCS VR</div>
    <h2 class="ocs__section-title">Route Finder</h2>
    <p class="ocs__description">Data crosses the internet one device at a time. Pick a network and two devices, then click cables to break them. The server finds the shortest route that avoids the broken cables, or tells you there isn't one. A network with more than one path keeps working when a cable breaks: that's fault tolerance.</p>
  </div>

  <div class="ocs__card" id="rf-message" hidden></div>
  <div class="ocs__card" id="rf-account" hidden></div>

  <form class="ocs__card ocs__stack" id="rf-form" hidden>
    <div class="ocs__grid ocs__grid--col2">
      <div class="ocs__field">
        <label class="ocs__label" for="rf-network">Network</label>
        <select class="ocs__input" id="rf-network"></select>
      </div>
      <p class="ocs__text" id="rf-about"></p>
      <div class="ocs__field">
        <label class="ocs__label" for="rf-start">From</label>
        <select class="ocs__input" id="rf-start"></select>
      </div>
      <div class="ocs__field">
        <label class="ocs__label" for="rf-goal">To</label>
        <select class="ocs__input" id="rf-goal"></select>
      </div>
    </div>

    <div class="ocs__diagram">
      <svg id="rf-map" viewBox="0 0 1000 560" role="img" aria-labelledby="rf-map-label">
        <title id="rf-map-label">The network: devices and the cables between them</title>
        <g id="rf-links"></g>
        <g id="rf-devices"></g>
      </svg>
    </div>

    <div class="ocs__field" role="group" aria-labelledby="rf-broken-label">
      <p class="ocs__label" id="rf-broken-label">Broken cables (or click a cable in the drawing)</p>
      <ul class="ocs__checklist" id="rf-broken"></ul>
    </div>

    <button type="submit" class="ocs__btn pill accent fill">Find route</button>
  </form>

  <div class="ocs__card" id="rf-result" hidden>
    <div class="ocs__card-header">
      <h3 class="ocs__section-title">Route</h3>
      <span class="ocs__status-pill" id="rf-result-pill"></span>
    </div>
    <p class="ocs__text" id="rf-result-text"></p>
    <ol class="ocs__checklist" id="rf-hops"></ol>
  </div>

  <div class="ocs__card" id="rf-history" hidden>
    <h3 class="ocs__section-title">My searches</h3>
    <div class="ocs__table-wrap">
      <table class="ocs__table">
        <thead>
          <tr><th>When</th><th>Network</th><th>From</th><th>To</th><th>Broken</th><th>Route</th><th></th></tr>
        </thead>
        <tbody id="rf-history-rows"></tbody>
      </table>
    </div>
  </div>
</div>
<!-- markdownlint-restore -->

<script type="module">
  // This code was generated using Claude (Anthropic).
  // Saved on the team's own backend (vr-backend) for whoever is signed in to OCS; see ocsvr-backend.js.
  import { baseurl, fetchOptions } from '{{site.baseurl}}/assets/js/api/config.js';
  import { createVrBackend } from '{{site.baseurl}}/assets/js/projects/capstone/ocsvr-backend.js';

  const SVG = "http://www.w3.org/2000/svg";
  const el = (id) => document.getElementById(id);
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let networks = [];
  let shown = [];   // timers drawing the current route, cleared when anything changes

  // ── Messages ────────────────────────────────────────────────────────────────────────
  function showMessage(text, linkText, linkHref) {
    const box = el("rf-message");
    box.textContent = text + " ";
    if (linkText) {
      const a = document.createElement("a");
      a.href = linkHref;
      a.textContent = linkText;
      box.appendChild(a);
    }
    box.hidden = false;
  }

  const vr = createVrBackend({
    baseurl, fetchOptions, container: el("rf-account"), tool: "the Route Finder", saved: "searches",
    clear() {
      clearRoute();
      el("rf-history-rows").replaceChildren();
      el("rf-history").hidden = true;
    },
  });

  async function api(path, options = {}) {
    const res = await vr.request(`/api/route${path}`, options);
    let body = null;
    try { body = await res.json(); } catch { body = null; }
    return { res, body };
  }

  function explain(res, body) {
    if (vr.isOver(res)) return;
    if (res.status === 403 && vr.isGuest()) return showMessage("Guest accounts can't use the Route Finder. Log in to OCS with your own account.");
    if (res.status === 501) return showMessage("The route search (find_route) isn't on this server yet.");
    showMessage((body && body.message) || `The Route Finder API answered ${res.status}. Try again later.`);
  }

  // ── The current network ─────────────────────────────────────────────────────────────
  const current = () => networks.find((n) => n.id === el("rf-network").value);
  const nameOf = (id) => (current()?.devices.find((d) => d.id === id) || { name: id }).name;
  const at = (device) => ({ x: 40 + device.x * 9.2, y: 40 + device.y * 4.8 });
  const brokenIds = () => [...el("rf-broken").querySelectorAll("input:checked")].map((box) => box.value);

  function option(value, text) {
    const o = document.createElement("option");
    o.value = value;
    o.textContent = text;
    return o;
  }

  function chooseNetwork() {
    const network = current();
    el("rf-about").textContent = network.about || "";
    for (const [id, pick] of [["rf-start", 0], ["rf-goal", network.devices.length - 1]]) {
      const select = el(id);
      select.replaceChildren(...network.devices.map((d) => option(d.id, d.name)));
      select.value = network.devices[pick].id;
    }
    const list = el("rf-broken");
    list.replaceChildren(...network.links.map((link) => {
      const li = document.createElement("li");
      li.className = "open";
      const label = document.createElement("label");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.value = link.id;
      box.addEventListener("change", () => { clearRoute(); draw(); });
      label.append(box, ` ${nameOf(link.a)} to ${nameOf(link.b)}`);
      li.appendChild(label);
      return li;
    }));
    clearRoute();
    draw();
  }

  // ── Drawing ─────────────────────────────────────────────────────────────────────────
  function svg(tag, attrs) {
    const node = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return node;
  }

  // route: the devices lit so far (a prefix of the found route)
  function draw(route = []) {
    const network = current();
    const broken = new Set(brokenIds());
    const onRoute = new Set(route.slice(1).map((id, i) => [route[i], id].sort().join("|")));
    const links = el("rf-links");
    const devices = el("rf-devices");
    links.replaceChildren();
    devices.replaceChildren();
    const byId = Object.fromEntries(network.devices.map((d) => [d.id, at(d)]));
    const radius = (id) => (id === el("rf-start").value || id === el("rf-goal").value ? 20 : 15);

    for (const link of network.links) {
      // Each cable stops at the edge of its two device circles.
      const from = byId[link.a], to = byId[link.b];
      const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
      const ux = (to.x - from.x) / length, uy = (to.y - from.y) / length;
      const ra = radius(link.a) + 4, rb = radius(link.b) + 4;
      const a = { x: from.x + ux * ra, y: from.y + uy * ra };
      const b = { x: to.x - ux * rb, y: to.y - uy * rb };
      const isBroken = broken.has(link.id);
      const lit = onRoute.has([link.a, link.b].sort().join("|"));
      const line = svg("line", {
        x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: "currentColor",
        "stroke-width": lit ? 8 : 3, "stroke-linecap": "round",
        opacity: isBroken ? 0.35 : (lit ? 1 : 0.6),
      });
      if (isBroken) line.setAttribute("stroke-dasharray", "10 12");
      // A wide, invisible line on top makes the cable easy to click.
      const hit = svg("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: "transparent", "stroke-width": 28, cursor: "pointer" });
      const tip = svg("title", {});
      tip.textContent = `${nameOf(link.a)} to ${nameOf(link.b)}: click to ${isBroken ? "fix" : "break"}`;
      hit.appendChild(tip);
      hit.addEventListener("click", () => {
        const box = el("rf-broken").querySelector(`input[value="${link.id}"]`);
        box.checked = !box.checked;
        box.dispatchEvent(new Event("change"));
      });
      links.append(line, hit);
    }

    const lit = new Set(route);
    for (const device of network.devices) {
      const p = byId[device.id];
      devices.appendChild(svg("circle", {
        cx: p.x, cy: p.y, r: radius(device.id), stroke: "currentColor", "stroke-width": 3,
        fill: lit.has(device.id) ? "currentColor" : "none",
      }));
      // Labels go above the devices in the top part of the drawing and below the rest.
      const above = device.y < 40;
      const label = svg("text", { x: p.x, y: above ? p.y - 32 : p.y + 60, "text-anchor": "middle", "font-size": 22, fill: "currentColor" });
      label.textContent = device.name;
      devices.appendChild(label);
    }
  }

  function clearRoute() {
    shown.forEach(clearTimeout);
    shown = [];
    el("rf-result").hidden = true;
  }

  // Lights the route one hop at a time (all at once with Reduce motion).
  function showRoute(search) {
    clearRoute();
    const route = search.route;
    const pill = el("rf-result-pill");
    pill.textContent = search.found ? "Route found" : "No route";
    pill.className = "ocs__status-pill " + (search.found ? "ocs__status-pill--good" : "ocs__status-pill--bad");
    el("rf-result-text").textContent = search.found
      ? (route.length === 1 ? "You're already there." : `${route.length - 1} hops from ${nameOf(search.start)} to ${nameOf(search.goal)}.`)
      : `Every way from ${nameOf(search.start)} to ${nameOf(search.goal)} goes through a broken cable.`;
    const hops = el("rf-hops");
    hops.replaceChildren(...route.map((id) => {
      const li = document.createElement("li");
      li.className = "open";
      const box = document.createElement("span");
      box.className = "ocs__checklist-box";
      li.append(box, nameOf(id));
      return li;
    }));
    el("rf-result").hidden = false;
    route.forEach((_, i) => {
      const light = () => { draw(route.slice(0, i + 1)); hops.children[i].className = "done"; };
      if (calm) light(); else shown.push(setTimeout(light, i * 450));
    });
    if (!route.length) draw();
  }

  // ── My searches ─────────────────────────────────────────────────────────────────────
  async function loadHistory() {
    const { res, body } = await api("");
    if (vr.isOver(res) || !res.ok) return;
    const rows = el("rf-history-rows");
    const names = Object.fromEntries(networks.map((n) => [n.id, n]));
    const device = (net, id) => (names[net]?.devices.find((d) => d.id === id) || { name: id }).name;
    rows.replaceChildren(...body.map((s) => {
      const tr = document.createElement("tr");
      const cells = [
        new Date(s.created_at).toLocaleString(),
        names[s.network]?.name || s.network,
        device(s.network, s.start),
        device(s.network, s.goal),
        String(s.broken.length),
        s.found ? s.route.map((id) => device(s.network, id)).join(" → ") : "No route",
      ];
      for (const text of cells) {
        const td = document.createElement("td");
        td.textContent = text;
        tr.appendChild(td);
      }
      const td = document.createElement("td");
      const del = document.createElement("button");
      del.type = "button";
      del.className = "ocs__btn pill";
      del.textContent = "Delete";
      del.addEventListener("click", async () => {
        const out = await api(`/${s.id}`, { method: "DELETE" });
        if (out.res.ok) loadHistory(); else explain(out.res, out.body);
      });
      td.appendChild(del);
      tr.appendChild(td);
      return tr;
    }));
    el("rf-history").hidden = body.length === 0;
  }

  // ── Start ───────────────────────────────────────────────────────────────────────────
  el("rf-network").addEventListener("change", chooseNetwork);
  for (const id of ["rf-start", "rf-goal"]) el(id).addEventListener("change", () => { clearRoute(); draw(); });

  el("rf-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    el("rf-message").hidden = true;
    const search = { network: el("rf-network").value, start: el("rf-start").value, goal: el("rf-goal").value, broken: brokenIds() };
    const { res, body } = await api("/find", {
      method: "POST",
      body: JSON.stringify(search),
    });
    if (res.status !== 201) return explain(res, body);
    showRoute(body);
    loadHistory();
  });

  async function start() {
    if (!(await vr.open())) return;
    try {
      const { res, body } = await api("/networks");
      if (!res.ok) return explain(res, body);
      networks = body.networks || [];
      el("rf-network").replaceChildren(...networks.map((n) => option(n.id, n.name)));
      el("rf-form").hidden = false;
      chooseNetwork();
      loadHistory();
    } catch (err) {
      showMessage("Can't reach the Route Finder API (the OCS VR backend) right now.");
    }
  }

  start();
</script>
