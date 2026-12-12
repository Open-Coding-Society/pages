---
layout: post
microblog: true
title: OCS Intelligence LLM
description: A live, OpenAI-compatible coding API for every OCS student, served from donated GTX 1070s, with a 29-node Mac mini pool ready to become the next layer.
permalink: "/capstone/ocs-intelligence/"
year: 2026-2027
capstone_project:
  course: CSH
  school_year: "2026-2027"
  title: "OCS Intelligence LLM"
  image: "/images/capstone/ocs-intelligence.png"
  description: "Donated GTX 1070 rigs serve open-weight coding models to every OCS student through one OpenAI-compatible API, and a 29-node Mac mini pool is set up for what comes next."
  team: "Nikhil Maturi, Adi Katre, Mihir Bapat, Yash Parikh, Anvay Vahia, Yash Patil"
  product_owner: "Yash Parikh"
  scrum_master: "Nikhil Maturi"
  team_group: "OCS Intelligence"
---
<!-- markdownlint-capture -->
<!-- markdownlint-disable -->
{% assign data = site.data.projects.capstone.ocs_intelligence_infograph %}
{% assign topic = data.Topics[0] %}
{% assign gift = data.donation %}
{% assign now = data.current %}

<div class="ocs-intelligence-infograph">
  <div class="ocs-intelligence-header">
    <div class="ocs__badge">Design-Based Research Capstone · updated {{ now.asOf }}</div>
    <h1 class="ocs-intelligence-title">{{ data.Title }}</h1>
    <p class="ocs__description">{{ data.Description }}</p>
  </div>

  <nav class="ocs__nav-grid" aria-label="OCS Intelligence LLM implementation phases">
    <a href="{{ site.baseurl }}/capstone/ocs-intelligence/" class="ocs__nav-card is-active" aria-current="page">
      <span class="ocs__nav-card-kicker">Story</span>
      <span class="ocs__nav-card-title">Overview</span>
    </a>
    {% for stage in data.stages %}
    <a href="{{ site.baseurl }}/capstone/ocs-intelligence/{{ stage.slug }}/" class="ocs__nav-card">
      <span class="ocs__nav-card-kicker">{{ stage.navKicker }}</span>
      <span class="ocs__nav-card-title">{{ stage.navLabel }}</span>
    </a>
    {% endfor %}
  </nav>
</div>

{% include projects/capstone/internal-project.html board_url="https://github.com/Open-Coding-Society/OCS-Intelligence/issues" board_title="OCS Intelligence issues" %}

<div class="ocs-intelligence-infograph">
  <section class="ocs__card" aria-labelledby="ocs-now">
    <p class="ocs-intelligence-gift-kicker">Where it stands · {{ now.asOf }}</p>
    <h2 id="ocs-now" class="ocs__section-title">A live API, and a pool ready for what's next</h2>
    <p class="ocs__text ocs__lead">{{ now.lead }}</p>
    <div class="ocs__stats">
      {% for stat in now.stats %}
      <div class="ocs__stat">
        <span class="ocs__stat-value">{{ stat.value }}</span>
        <span class="ocs__stat-label">{{ stat.label }}</span>
      </div>
      {% endfor %}
    </div>
    <div class="ocs-intelligence-tech-stack" aria-label="Phase status">
      {% for phase in now.phases %}
      <span class="ocs__status-pill ocs__status-pill--{{ phase.tone }}">{{ phase.name }}: {{ phase.state }}</span>
      {% endfor %}
    </div>
    <h3 class="ocs__diagram-title">Still open</h3>
    <ul class="ocs__text">
      {% for item in now.open %}
      <li>{{ item }}</li>
      {% endfor %}
    </ul>
  </section>

  <section class="ocs__card" aria-labelledby="ocs-path">
    <h2 id="ocs-path" class="ocs__section-title">How a request travels today</h2>
    <p class="ocs__text">One base URL and one key. The EC2 gateway checks the key and holds a short wait line for each model, so a GPU only receives work it can start right away. Requests then cross NetBird to whichever rig serves that model, and tokens stream back the same way. The Mac mini pool (dashed) is set up but not yet in this path.</p>
    <div class="ocs-intelligence-scroll">
      <svg class="ocs-intelligence-svg" viewBox="0 0 780 430" role="img" aria-labelledby="ocs-path-svg-title ocs-path-svg-desc">
        <title id="ocs-path-svg-title">OCS Intelligence request path, December 2026</title>
        <desc id="ocs-path-svg-desc">Students' coding tools send HTTPS requests to the EC2 gateway at ai.opencodingsociety.com, which checks the key and queues per model, then forwards over NetBird to Rig 1 (qwen3.8 on four GPUs and Bonsai on one GPU) or Rig 2 (qwen3.6 mixture of experts on nine GPUs). The 29-node Mac mini pool is provisioned but not yet in the path.</desc>
        <defs>
          <marker id="ocs-path-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="svg-arrowhead" d="M0 0 L10 5 L0 10 z"/></marker>
          <marker id="ocs-path-arrow-soft" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="svg-arrowhead--soft" d="M0 0 L10 5 L0 10 z"/></marker>
        </defs>

        <rect class="svg-box" x="20" y="34" width="170" height="196" rx="14"/>
        <text class="svg-kicker" x="36" y="58">STUDENTS · ANYWHERE</text>
        <text class="svg-strong" x="36" y="80">Their own tools</text>
        <text class="svg-muted" x="36" y="104">VS Code + Copilot</text>
        <text class="svg-muted" x="36" y="124">Copilot CLI · Aider</text>
        <text class="svg-muted" x="36" y="144">Open WebUI (browser)</text>
        <text class="svg-muted" x="36" y="164">any OpenAI client</text>
        <text class="svg-muted" x="36" y="208">one shared student key</text>

        <path class="svg-line" d="M190 100 H238" marker-end="url(#ocs-path-arrow)"/>
        <text class="svg-muted" x="194" y="92">HTTPS</text>
        <path class="svg-line svg-line--soft" d="M240 170 H192" marker-end="url(#ocs-path-arrow-soft)"/>
        <text class="svg-muted" x="196" y="188">stream</text>

        <rect class="svg-box svg-box--accent" x="240" y="34" width="200" height="196" rx="14"/>
        <text class="svg-kicker" x="256" y="58">AWS EC2 · PUBLIC</text>
        <text class="svg-strong" x="256" y="80">ai.opencodingsociety.com</text>
        <text class="svg-muted" x="256" y="104">Nginx: TLS, /v1 split</text>
        <text class="svg-muted" x="256" y="128">Admission gateway:</text>
        <text class="svg-muted" x="256" y="148">· checks the key</text>
        <text class="svg-muted" x="256" y="168">· one wait line per model</text>
        <text class="svg-muted" x="256" y="188">· 429 + retry time when full</text>
        <text class="svg-muted" x="256" y="208">· keep-alives while waiting</text>

        <rect class="svg-zone" x="466" y="12" width="304" height="290" rx="16"/>
        <text class="svg-kicker" x="480" y="30">NETBIRD · PRIVATE OVERLAY</text>

        <path class="svg-line" d="M440 100 H488" marker-end="url(#ocs-path-arrow)"/>
        <path class="svg-line" d="M440 196 H462 V236 H488" marker-end="url(#ocs-path-arrow)"/>

        <rect class="svg-box svg-box--accent" x="490" y="42" width="268" height="138" rx="14"/>
        <text class="svg-kicker" x="506" y="64">RIG 1 · DONATED · 8× GTX 1070</text>
        <text class="svg-strong" x="506" y="86">Orchestrator: model → worker</text>
        <text class="svg-muted" x="506" y="110">qwen3.8:27b · 4 GPUs</text>
        <text class="svg-muted" x="506" y="130">bonsai2.5:27b · 1 GPU · 81,920 ctx</text>
        <text class="svg-muted" x="506" y="150">llama.cpp workers, GPUs pinned</text>
        <text class="svg-muted" x="506" y="170">3 GPUs free</text>

        <rect class="svg-box" x="490" y="196" width="268" height="94" rx="14"/>
        <text class="svg-kicker" x="506" y="218">RIG 2 · 9× GTX 1070</text>
        <text class="svg-strong" x="506" y="240">qwen3.6:35b-a3b</text>
        <text class="svg-muted" x="506" y="262">mixture of experts on all 9 GPUs</text>
        <text class="svg-muted" x="506" y="280">~27.7 tokens/s</text>

        <rect class="svg-box svg-box--planned" x="240" y="330" width="530" height="86" rx="14"/>
        <text class="svg-kicker" x="256" y="354">MAC MINI POOL · 29 NODES · READY</text>
        <text class="svg-strong" x="256" y="376">Provisioned December 1. Not in the request path yet.</text>
        <text class="svg-muted" x="256" y="398">Next: a Ray cluster across the Minis, then a routing and context layer</text>
        <path class="svg-line svg-line--soft" d="M624 330 V296" marker-end="url(#ocs-path-arrow-soft)"/>
        <text class="svg-muted" x="632" y="318">next</text>
      </svg>
    </div>
    <p class="ocs-intelligence-scroll-hint">Scroll sideways to see the whole diagram.</p>
    <p class="ocs__text">Measured on November 30: a public Bonsai request generated at about 15 tokens/s (before its context was expanded), and on the expanded profile a 20,512-token prompt streamed back correctly after a prefill of about 74 tokens/s. qwen3.8:27b generates at 8.7 tokens/s, slower than our baseline; that is the main open performance issue.</p>
  </section>

  <section class="ocs__card" aria-labelledby="ocs-since">
    <h2 id="ocs-since" class="ocs__section-title">{{ data.since.title }}</h2>
    <ol class="ocs-intelligence-log">
      {% for item in data.since.items %}
      <li>
        <span class="ocs-intelligence-log-date">{{ item.date }}</span>
        <p class="ocs-intelligence-log-body"><strong>{{ item.title }}</strong>{{ item.body }}</p>
      </li>
      {% endfor %}
    </ol>
    <div class="ocs__links ocs__links--wide">
      <a class="ocs__btn accent fill" href="{{ site.baseurl }}/capstone/ocs-intelligence/phase-3/">Phase 3: the Mac mini pool</a>
      <a class="ocs__btn" href="{{ site.baseurl }}/capstone/ocs-intelligence/phase-2/updates/2026-11-30/">Phase 2 update: Bonsai and coding agents</a>
    </div>
  </section>

  <div class="ocs__card">
    <p class="ocs-intelligence-gift-kicker">{{ data.problemStatement.kicker }}</p>
    <h3 class="ocs__section-title">{{ data.problemStatement.title }}</h3>
    <p class="ocs__text ocs__lead">{{ data.problemStatement.body }}</p>
    <svg class="ocs-intelligence-svg" viewBox="0 0 640 220" role="img" aria-label="Comparison: a paid AI subscription serves one seat, versus OCS Intelligence LLM which serves every student off donated hardware.">
      <rect class="svg-box" x="8" y="8" width="270" height="204" rx="14"/>
      <text class="svg-strong" x="143" y="34" text-anchor="middle">Paid subscription</text>
      <rect class="svg-icon" x="125" y="70" width="36" height="30" rx="4"/>
      <path class="svg-icon" d="M132 70 v-14 a11 11 0 0 1 22 0 v14"/>
      <circle class="svg-icon-fill" cx="143" cy="85" r="3"/>
      <text class="svg-big" x="143" y="138" text-anchor="middle">~$20/mo</text>
      <text class="svg-muted" x="143" y="160" text-anchor="middle">one seat</text>
      <text class="svg-muted" x="143" y="196" text-anchor="middle">Can't pay? No help.</text>

      <text class="svg-muted" x="320" y="93" text-anchor="middle">→</text>

      <rect class="svg-box svg-box--accent" x="362" y="8" width="270" height="204" rx="14"/>
      <text class="svg-strong" x="497" y="34" text-anchor="middle">OCS Intelligence LLM</text>
      <rect class="svg-icon-fill" x="468" y="70" width="10" height="30" rx="2"/>
      <rect class="svg-icon-fill" x="484" y="70" width="10" height="30" rx="2"/>
      <rect class="svg-icon-fill" x="500" y="70" width="10" height="30" rx="2"/>
      <rect class="svg-icon-fill" x="516" y="70" width="10" height="30" rx="2"/>
      <text class="svg-big" x="497" y="138" text-anchor="middle">Shared compute</text>
      <text class="svg-muted" x="497" y="160" text-anchor="middle">every student</text>
      <text class="svg-muted" x="497" y="196" text-anchor="middle">Donated GPUs, shared.</text>
    </svg>
  </div>

  <div class="ocs__card ocs-intelligence-gift">
    <p class="ocs-intelligence-gift-kicker">{{ gift.kicker }}</p>
    <h3 class="ocs__section-title">{{ gift.title }}</h3>
    <p class="ocs__text ocs__lead">{{ gift.body }}</p>
    <p class="ocs-intelligence-cost-line">{{ gift.costLine }}</p>
    <div class="ocs__stats">
      {% for stat in data.inventory %}
      <div class="ocs__stat">
        <span class="ocs__stat-value">{{ stat.value }}</span>
        <span class="ocs__stat-label">{{ stat.label }}</span>
      </div>
      {% endfor %}
    </div>
  </div>

  <div class="ocs__card">
    <h3 class="ocs__section-title">{{ data.stages | size }} phases, one promise</h3>
    <p class="ocs__text">The tabs are the implementation path. First we named the problem and picked a direction. Then the gift became a live service, and that service now has to hold up for a whole class. Phase 3 set up the Mac mini pool that will carry the next layer of the system.</p>
    <div class="ocs__nav-grid ocs__nav-grid--in-card">
      {% for stage in data.stages %}
      <a href="{{ site.baseurl }}/capstone/ocs-intelligence/{{ stage.slug }}/" class="ocs__nav-card">
        <span class="ocs__status">{{ stage.navKicker }} · {{ stage.status }}</span>
        <h2 class="ocs__nav-card-title">{{ stage.title }}</h2>
        <p class="ocs__text">{{ stage.summary }}</p>
        <span class="ocs__nav-card-cta">Open this phase</span>
      </a>
      {% endfor %}
    </div>
  </div>

  <section aria-labelledby="ocs-implementation-title">
    <div class="ocs__card">
      <h2 id="ocs-implementation-title" class="ocs__section-title">{{ data.implementation.title }}</h2>
      <p class="ocs__text ocs__lead">{{ data.implementation.introduction }}</p>
      <div class="ocs__diagram">
        <pre class="mermaid">{{ data.implementation.diagram | escape }}</pre>
      </div>
    </div>
    <div class="ocs__card">
      <h3 class="ocs__section-title">{{ data.visionProgress.title }}</h3>
      <p class="ocs__text">{{ data.visionProgress.note }}</p>
      <div class="ocs__table-wrap">
        <table class="ocs__table ocs-intelligence-prose-table">
          <thead>
            <tr><th scope="col">Part of the vision</th><th scope="col">Where it is</th></tr>
          </thead>
          <tbody>
            {% for row in data.visionProgress.rows %}
            <tr>
              <td>{{ row.part }}</td>
              <td><span class="ocs__status-pill ocs__status-pill--{{ row.tone }}">{{ row.state }}</span> {{ row.detail }}</td>
            </tr>
            {% endfor %}
          </tbody>
        </table>
      </div>
    </div>
    {% for section in data.implementation.sections %}
    <div class="ocs__card">
      <h3 class="ocs__section-title">{{ section.title }}</h3>
      <p class="ocs__text">{{ section.body }}</p>
      <ul class="ocs__text">
        {% for step in section.steps %}
        <li>{{ step }}</li>
        {% endfor %}
      </ul>
      <p class="ocs__text"><strong>How we will verify it:</strong> {{ section.evidence }}</p>
    </div>
    {% endfor %}
  </section>

  <p class="ocs__text ocs__lead">{{ data.researchQuestionsNote }}</p>

  {% for item in data.researchQuestions %}
  <div class="ocs__card">
    <h3 class="ocs__section-title">{{ item.label }}{% if item.priority %} · {{ item.priority }}{% endif %}</h3>
    <p class="ocs-intelligence-question">{{ item.question }}</p>
    <div class="ocs__facts">
      {% for fact in item.facts %}
      <div class="ocs__visual">
        <span class="ocs__team-label">{{ fact.label }}</span>
        <span class="ocs__team-name">{{ fact.text }}</span>
      </div>
      {% endfor %}
    </div>
    {% if item.endpoint %}
    <p class="ocs__text"><strong>Research endpoint:</strong> {{ item.endpoint }}</p>
    {% endif %}
  </div>
  {% endfor %}

  <div class="ocs__card">
    <h3 class="ocs__section-title">Team split</h3>
    <p class="ocs__text"><strong>Mentor:</strong> {{ data.mentor | escape }}</p>
    <p class="ocs__text">{{ data.mentorContribution | escape }}</p>
    <div class="ocs__split">
      {% for team in data.teams %}
      <div class="ocs__visual">
        <div class="ocs__status">{{ team.name }}</div>
        <div class="ocs__team">
          <span class="ocs__team-name">{{ team.members }}</span>
          <p class="ocs__text">{{ team.role }}</p>
        </div>
      </div>
      {% endfor %}
    </div>
  </div>

  <div class="ocs__card">
    <p class="ocs-intelligence-gift-kicker">{{ data.communication.kicker }}</p>
    <h3 class="ocs__section-title">{{ data.communication.title }}</h3>
    <p class="ocs__text">{{ data.communication.body }}</p>
    <div class="ocs__facts">
      {% for channel in data.communication.channels %}
      <div class="ocs__visual">
        <span class="ocs__team-label">{{ channel.label }}</span>
        <p class="ocs__text">{{ channel.text }}</p>
      </div>
      {% endfor %}
    </div>
  </div>

  <div class="ocs__card">
    <h3 class="ocs__section-title">Justification</h3>
    <p class="ocs__text">{{ data.harnesses }}</p>
  </div>

  <div class="ocs__card">
    <div class="ocs__card-grid">
      <div class="ocs__visual">
        <h2 class="ocs-intelligence-project-title">{{ topic.visualTitle }}</h2>
        <div class="ocs-intelligence-impact-list">
          {% for stage in data.stages %}
          <a href="{{ site.baseurl }}/capstone/ocs-intelligence/{{ stage.slug }}/" class="ocs-intelligence-impact-item ocs-intelligence-stack-link">{{ stage.navLabel }}</a>
          {% endfor %}
        </div>
        <div class="ocs__status">{{ topic.status }}</div>
        <div class="ocs__team">
          <span class="ocs__team-label">Primary audience</span>
          <span class="ocs__team-name">{{ topic.audience }}</span>
        </div>
      </div>

      <div class="ocs-intelligence-content">
        <h2 class="ocs-intelligence-project-title">{{ topic.title }}</h2>
        <p class="ocs-intelligence-subtitle">{{ topic.subtitle }}</p>

        <div class="ocs__keypoints">
          {% for point in topic.keyPoints %}
          <div class="ocs__keypoint">
            <span class="ocs__check">✓</span>
            <span>{{ point }}</span>
          </div>
          {% endfor %}
        </div>

        <div class="ocs-intelligence-tech-stack">
          {% for tech in topic.tech %}
          <span class="ocs__status-pill">{{ tech }}</span>
          {% endfor %}
        </div>
      </div>

      <div class="ocs-intelligence-details">
        <h3 class="ocs__section-title">Why this is challenging</h3>
        <p class="ocs__text">{{ topic.description }}</p>

        <h3 class="ocs__section-title">Goal</h3>
        <p class="ocs__text">{{ topic.candidateModel }}</p>

        <h3 class="ocs__section-title">Impact</h3>
        <div class="ocs-intelligence-impact-list">
          {% for item in topic.impact %}
          <div class="ocs-intelligence-impact-item">{{ item }}</div>
          {% endfor %}
        </div>

        <a
          href="{{ topic.link }}"
          class="ocs__btn accent fill"
          target="_blank"
          rel="noopener noreferrer"
        >{{ topic.linkLabel }}</a>
      </div>
    </div>
  </div>

  <div class="ocs__card">
    <h3 class="ocs__section-title">Two rigs</h3>
    <p class="ocs__text">The donated production rack carries the student-facing models. The second rig is where experiments run, and since October 29 it also serves one public model through the same gateway.</p>
    <div class="ocs__split">
      {% for rig in data.rigs %}
      <div class="ocs__visual">
        <div class="ocs__status">{{ rig.status }}</div>
        <h2 class="ocs-intelligence-project-title">{{ rig.name }}</h2>
        <p class="ocs-intelligence-subtitle">{{ rig.role }}</p>
        <div class="ocs__team">
          <span class="ocs__team-label">{{ rig.team }}</span>
          <span class="ocs__team-name">{{ rig.members }}</span>
        </div>
        <div class="ocs-intelligence-tech-stack">
          <span class="ocs__status-pill">{{ rig.storage }}</span>
          <span class="ocs__status-pill">{{ rig.stack }}</span>
        </div>
      </div>
      {% endfor %}
    </div>
  </div>

  <div class="ocs__card">
    <h3 class="ocs__section-title">Capability we want in the room</h3>
    <p class="ocs__text">{{ data.chartsIntro }}</p>
    <div class="ocs__split">
      {% for chart in data.charts %}
      <figure class="ocs-intelligence-figure">
        <img src="{{ site.baseurl }}/images/{{ chart.image }}" alt="{{ chart.alt }}">
        <figcaption>
          {{ chart.caption }}
          Source: <a href="{{ chart.source }}" target="_blank" rel="noopener noreferrer">{{ chart.sourceLabel }}</a>.
        </figcaption>
      </figure>
      {% endfor %}
    </div>
  </div>
</div>
<!-- markdownlint-restore -->
