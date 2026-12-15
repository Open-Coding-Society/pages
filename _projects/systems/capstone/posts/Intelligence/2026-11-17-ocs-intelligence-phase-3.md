---
layout: post
microblog: true
title: 'OCS Intelligence LLM — Phase 3: Mac mini pool'
description: How 29 Mac minis went from wiped disks to a ready fleet with two USB sticks and one Ansible playbook, what broke on the way, and what comes next.
permalink: "/capstone/ocs-intelligence/phase-3/"
ocs_stage: phase-3
year: 2026-2027
---
<!-- markdownlint-capture -->
<!-- markdownlint-disable -->
{% assign data = site.data.projects.capstone.ocs_intelligence_infograph %}
{% assign update = site.data.projects.capstone.ocs_intelligence_phase_3 %}
{% assign stage = data.stages | where: "slug", page.ocs_stage | first %}

<div class="ocs-intelligence-infograph">
  <div class="ocs-intelligence-header">
    <div class="ocs__badge">{{ stage.navKicker }} · Mac mini pool · updated {{ update.updated }}</div>
    <h1 class="ocs-intelligence-title">{{ stage.title }}</h1>
    <p class="ocs__description">{{ stage.summary }}</p>
    <div class="ocs__status ocs-intelligence-stage-status">{{ stage.status }}</div>
  </div>

  <nav class="ocs__nav-grid" aria-label="OCS Intelligence LLM implementation phases">
    <a href="{{ site.baseurl }}/capstone/ocs-intelligence/" class="ocs__nav-card">
      <span class="ocs__nav-card-kicker">Story</span>
      <span class="ocs__nav-card-title">Overview</span>
    </a>
    {% for phase in data.stages %}
    <a
      href="{{ site.baseurl }}/capstone/ocs-intelligence/{{ phase.slug }}/"
      class="ocs__nav-card{% if page.ocs_stage == phase.slug %} is-active{% endif %}"
      {% if page.ocs_stage == phase.slug %}aria-current="page"{% endif %}
    >
      <span class="ocs__nav-card-kicker">{{ phase.navKicker }}</span>
      <span class="ocs__nav-card-title">{{ phase.navLabel }}</span>
    </a>
    {% endfor %}
  </nav>

  <section class="ocs__card" aria-labelledby="ocs-p3-where">
    <h2 id="ocs-p3-where" class="ocs__section-title">Where the pool stands</h2>
    <p class="ocs__text ocs__lead">{{ update.introduction }}</p>
    <div class="ocs__stats">
      {% for stat in update.stats %}
      <div class="ocs__stat">
        <span class="ocs__stat-value">{{ stat.value }}</span>
        <span class="ocs__stat-label">{{ stat.label }}</span>
      </div>
      {% endfor %}
    </div>
    <div class="ocs-intelligence-tech-stack">
      {% for tech in stage.tech %}
      <span class="ocs__status-pill">{{ tech }}</span>
      {% endfor %}
    </div>
  </section>

  <section class="ocs__card" aria-labelledby="ocs-p3-flow">
    <h2 id="ocs-p3-flow" class="ocs__section-title">From a wiped Mac mini to a ready node: USB → USB → Ansible</h2>
    <p class="ocs__text">Every machine goes through the same four stages. A person only touches it at the highlighted steps; the rest runs on the Mac mini by itself, so a whole batch sets up in parallel while the sticks and the cable move on.</p>
    <ol class="ocs-intelligence-rail ocs-intelligence-rail--stages">
      {% for part in update.flow %}
      <li class="ocs-intelligence-stage">
        <p class="ocs-intelligence-stage-kicker">{{ part.kicker }}</p>
        <h3 class="ocs-intelligence-stage-name">{{ part.name }}</h3>
        <p class="ocs-intelligence-stage-where">{{ part.where }}</p>
        <ol class="ocs-intelligence-steps">
          {% for step in part.steps %}
          <li{% if step.hands %} class="is-hands"{% endif %}>{{ step.text }}</li>
          {% endfor %}
        </ol>
      </li>
      {% endfor %}
    </ol>
    <p class="ocs-intelligence-hint"><span class="ocs-intelligence-hint-swatch" aria-hidden="true"></span>A step a person does at the machine. Everything else is automatic.</p>
  </section>

  <section class="ocs__card" aria-labelledby="ocs-p3-clock">
    <h2 id="ocs-p3-clock" class="ocs__section-title">One machine's clock</h2>
    <p class="ocs__text">The cable is only needed until Wi-Fi works, because a fresh install has no driver for the Mac mini's Broadcom Wi-Fi card. On November 19 the playbook was reordered to bring Wi-Fi up right after the reboot. Since then, a machine holds a switch port for about 12 minutes instead of its whole run.</p>
    <div class="ocs-intelligence-clock" role="img" aria-label="Timeline of one Mac mini's setup: about 10 minutes on the cable for the upgrade and Wi-Fi driver build, a reboot with Wi-Fi up at about 12 minutes when the cable comes out, then about 5 minutes over Wi-Fi to DONE at about 17 minutes.">
      {% for seg in update.clock %}
      <div class="ocs-intelligence-seg ocs-intelligence-seg--{{ seg.kind }}" style="--span: {{ seg.span }}">
        <strong>{{ seg.label }}</strong>{{ seg.text }}
      </div>
      {% endfor %}
    </div>
    <p class="ocs__text">Measured: #27 went from stick to <b>DONE</b> in about 17 minutes on November 17, and #26 in about 20. In the November 20 batch, machines finished 3–4 minutes after their reboot. With six machines on the 8-port switch (one port is the uplink, one is spare), it becomes a rolling swap: when a screen says unplug, that port takes the next machine.</p>
  </section>

  <section class="ocs__card" aria-labelledby="ocs-p3-fleet">
    <h2 id="ocs-p3-fleet" class="ocs__section-title">The fleet board, December 1</h2>
    <p class="ocs__text">One tile per Post-it. There are 33 machines in all. 29 are set up (#0–#28). Two dead originals were set aside, and the spares that replaced them were relabelled to their numbers. Two more are waiting on power cables.</p>
    <ul class="ocs-intelligence-fleet" aria-label="Mac mini fleet by Post-it number">
      {% for node in update.fleet %}
      <li class="ocs-intelligence-node ocs-intelligence-node--{{ node.state }}">
        <b>{{ node.n }}</b>
        {% if node.note %}<span>{{ node.note }}</span>{% elsif node.state == "ready" %}<span>ready</span>{% endif %}
      </li>
      {% endfor %}
    </ul>
    <ul class="ocs-intelligence-legend">
      <li><span class="ocs-intelligence-node ocs-intelligence-node--ready" aria-hidden="true"></span>Set up by the stick</li>
      <li><span class="ocs-intelligence-node ocs-intelligence-node--cache" aria-hidden="true"></span>Silver: wired download cache</li>
      <li><span class="ocs-intelligence-node ocs-intelligence-node--master" aria-hidden="true"></span>Mastermac: desktop, monitor and keyboard</li>
      <li><span class="ocs-intelligence-node ocs-intelligence-node--spare" aria-hidden="true"></span>Spare replacing a dead original</li>
      <li><span class="ocs-intelligence-node ocs-intelligence-node--out" aria-hidden="true"></span>Out: no power cable</li>
    </ul>
    <p class="ocs__text">On its first runs, <code>health.py</code> found 27 of 28 nodes healthy; #27 only had a reboot pending from automatic updates. The mastermac (#0) is the one machine with a desktop. It keeps NetworkManager so its Wi-Fi menu still works, and its screen never blanks. On December 1 it started upgrading itself from Ubuntu 24.04 to 26.04, unattended, to match the fleet.</p>
  </section>

  <section class="ocs__card" aria-labelledby="ocs-p3-network">
    <h2 id="ocs-p3-network" class="ocs__section-title">The room's network</h2>
    <p class="ocs__text">Every Mac mini gets a fixed address from the router, worked out from its number. Silver keeps a copy of every package the fleet installs, so 29 machines don't each pull the same downloads through the school's shared internet link.</p>
    <div class="ocs-intelligence-scroll">
      <svg class="ocs-intelligence-svg" viewBox="0 0 780 390" role="img" aria-labelledby="ocs-p3-net-title ocs-p3-net-desc">
        <title id="ocs-p3-net-title">Mac mini network</title>
        <desc id="ocs-p3-net-desc">The school network feeds the Flint router. On the LAN: the 8-port switch used for each machine's first 12 minutes, silver as the download cache, and the operator laptop. All 29 Mac minis use Wi-Fi as their main link and wired as backup, and every node joins the NetBird overlay.</desc>
        <defs>
          <marker id="ocs-p3-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="svg-arrowhead" d="M0 0 L10 5 L0 10 z"/></marker>
          <marker id="ocs-p3-arrow-soft" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="svg-arrowhead--soft" d="M0 0 L10 5 L0 10 z"/></marker>
        </defs>

        <rect class="svg-box" x="20" y="20" width="200" height="66" rx="12"/>
        <text class="svg-kicker" x="36" y="42">UPLINK</text>
        <text class="svg-strong" x="36" y="61">School network</text>
        <text class="svg-muted" x="36" y="77">internet ~60–90 Mb/s, shared</text>

        <rect class="svg-box svg-box--accent" x="280" y="20" width="210" height="66" rx="12"/>
        <text class="svg-kicker" x="296" y="42">ROUTER · FLINT 2</text>
        <text class="svg-strong" x="296" y="61">DHCP reservations</text>
        <text class="svg-muted" x="296" y="77">wired .10+N · Wi-Fi .50+N</text>

        <rect class="svg-box" x="550" y="20" width="200" height="66" rx="12"/>
        <text class="svg-kicker" x="566" y="42">OVERLAY</text>
        <text class="svg-strong" x="566" y="61">NetBird</text>
        <text class="svg-muted" x="566" y="77">operators reach any node</text>

        <path class="svg-line" d="M220 53 H280" marker-start="url(#ocs-p3-arrow)"/>
        <path class="svg-line" d="M385 86 V118 M120 118 H650 M120 118 V150 M385 118 V150 M650 118 V150"/>
        <text class="svg-muted" x="400" y="111">OCS LAN</text>

        <rect class="svg-box" x="20" y="150" width="200" height="80" rx="12"/>
        <text class="svg-kicker" x="36" y="172">8-PORT SWITCH</text>
        <text class="svg-strong" x="36" y="191">First ~12 min only</text>
        <text class="svg-muted" x="36" y="208">6 machines at a time,</text>
        <text class="svg-muted" x="36" y="223">rolling swap</text>

        <rect class="svg-box svg-box--accent" x="280" y="150" width="210" height="80" rx="12"/>
        <text class="svg-kicker" x="296" y="172">#25 SILVER · WIRED</text>
        <text class="svg-strong" x="296" y="191">Download cache</text>
        <text class="svg-muted" x="296" y="208">apt-cacher-ng · 89 locked</text>
        <text class="svg-muted" x="296" y="223">wheels · pinned uv</text>

        <rect class="svg-box" x="550" y="150" width="200" height="80" rx="12"/>
        <text class="svg-kicker" x="566" y="172">OPERATOR LAPTOP</text>
        <text class="svg-strong" x="566" y="191">Fleet checks</text>
        <text class="svg-muted" x="566" y="208">inventory · reservations</text>
        <text class="svg-muted" x="566" y="223">health · fixes over SSH</text>

        <path class="svg-line" d="M120 230 V292" marker-end="url(#ocs-p3-arrow)"/>
        <text class="svg-muted" x="128" y="266">cable, first run</text>
        <path class="svg-line" d="M385 230 V292" marker-end="url(#ocs-p3-arrow)"/>
        <text class="svg-muted" x="393" y="258">packages at 48 MB/s</text>
        <text class="svg-muted" x="393" y="274">(PyPI: 9.8 MB/s)</text>
        <path class="svg-line svg-line--soft" d="M650 230 V292" marker-end="url(#ocs-p3-arrow-soft)"/>
        <text class="svg-muted" x="658" y="266">SSH</text>
        <path class="svg-line svg-line--soft" d="M750 53 H766 V330 H750" marker-end="url(#ocs-p3-arrow-soft)"/>

        <rect class="svg-box svg-box--accent" x="20" y="292" width="730" height="78" rx="14"/>
        <text class="svg-kicker" x="40" y="316">MAC MINI POOL · #0–#28</text>
        <text class="svg-strong" x="40" y="337">29 nodes: Ubuntu 26.04 (#0 upgrading), Docker, uv, Python 3.12, Ray, NetBird</text>
        <text class="svg-muted" x="40" y="356">Wi-Fi is the main link to the router, with wired as the backup. Silver and the mastermac prefer the cable.</text>
      </svg>
    </div>
    <p class="ocs-intelligence-scroll-hint">Scroll sideways to see the whole diagram.</p>
  </section>

  <section class="ocs__card" aria-labelledby="ocs-p3-fixes">
    <h2 id="ocs-p3-fixes" class="ocs__section-title">What broke, and what fixed it</h2>
    <p class="ocs__text">A fleet finds the problems one machine never shows. Each fix went into the playbook, the stick or a script, so the next machine didn't hit it again.</p>
    <div class="ocs__table-wrap">
      <table class="ocs__table ocs-intelligence-prose-table">
        <thead>
          <tr><th scope="col">Problem</th><th scope="col">Fix and result</th></tr>
        </thead>
        <tbody>
          {% for row in update.fixes %}
          <tr><td>{{ row.problem }}</td><td>{{ row.fix }}</td></tr>
          {% endfor %}
        </tbody>
      </table>
    </div>
  </section>

  <section class="ocs__card" aria-labelledby="ocs-p3-racks">
    <h2 id="ocs-p3-racks" class="ocs__section-title">Racks for the pool <span class="ocs__status-pill ocs__status-pill--warn">In progress</span></h2>
    <p class="ocs__text">The team designed 3D-printed holders so the Mac minis stand upright with their ports to the rear, instead of sitting in stacks. The models are done and editable in OpenSCAD. Fit testing and printing are in progress, and nothing has been load-tested yet.</p>
    <div class="ocs__split">
      {% for rack in update.racks %}
      <figure class="ocs-intelligence-figure">
        <img src="{{ site.baseurl }}/images/{{ rack.image }}" alt="{{ rack.alt }}" loading="lazy">
        <figcaption>{{ rack.caption }}</figcaption>
      </figure>
      {% endfor %}
    </div>
  </section>

  <section class="ocs__card" aria-labelledby="ocs-p3-next">
    <h2 id="ocs-p3-next" class="ocs__section-title">Not done yet: compute <span class="ocs__status-pill ocs__status-pill--neutral">Next</span></h2>
    <p class="ocs__text">Ray is installed everywhere, but it has only passed a local check on each machine. No cluster spans the Minis yet, and no student request touches them. Next, in order:</p>
    <div class="ocs__keypoints">
      {% for item in update.next %}
      <div class="ocs__keypoint">
        <span class="ocs__check">{{ forloop.index }}</span>
        <span>{{ item }}</span>
      </div>
      {% endfor %}
    </div>
  </section>

  <section class="ocs__card" aria-labelledby="ocs-p3-sources">
    <h2 id="ocs-p3-sources" class="ocs__section-title">Evidence</h2>
    <p class="ocs__text">Every number on this page comes from the project's dated log and guides:</p>
    <ul class="ocs__text">
      {% for source in update.sources %}
      <li><a href="{{ source.url | escape }}">{{ source.label }}</a></li>
      {% endfor %}
    </ul>
  </section>
</div>
<!-- markdownlint-restore -->
