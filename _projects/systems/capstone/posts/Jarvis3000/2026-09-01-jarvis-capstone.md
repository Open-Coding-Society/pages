---
microblog: true
toc: false
layout: post
title: Object Detection Capstone
description: Detect and track hardware and people in the classroom
permalink: /capstone/jarvis/
sticky_rank: 1
year: "2026-2027"
rp_active: overview
capstone_project:
  course: CSH
  school_year: "2026-2027"
  title: "Jarvis3000"
  image: "/images/capstone/jarvis.jpg"
  description: "A classroom object-understanding system that uses cameras and AI to track hardware and detect changes over time."
  team_group: "Jarvis3000"
  team:
    - Arnav Mittal
    - Shriya Paladagu
    - Soni Dhenuva
    - Xavier Thompson
  links:
    repository: "https://github.com/Arnav210/Jarvis3000"
---

{% assign data = site.data.projects.capstone.jarvis_infograph %}
<!-- markdownlint-disable MD033 MD010 MD012 -->
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;1,9..40,400&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">

<div class="ocs__container">

  {% include projects/capstone/jarvis-nav.html %}

  {% capture jarvis_board_content %}
  {% if data.Board %}
  <div class="jv-kanban">
    <h2 class="ocs__section-title" id="team-kanban-board">Team Kanban Board</h2>
    <!-- markdownlint-capture -->
<!-- markdownlint-disable -->
{% assign jarvis_board = site.data.projects.capstone.jarvis_board.board %}
<section class="ocs__card ocs__keypoints" data-jarvis-kanban aria-label="{{ data.Board.title | escape }}">
  <div class="ocs__links">
    <strong>{{ data.Board.title | escape }}</strong>
    <span class="ocs__text">{{ jarvis_board.cards.size }} cards</span>
    <a class="ocs__btn small pill" href="{{ data.Board.url | escape }}" target="_blank" rel="noopener noreferrer">Open on GitHub</a>
  </div>
  <p class="ocs__text">Project snapshot fetched {{ site.data.projects.capstone.jarvis_board.fetchedAt | date: "%b %-d, %Y at %H:%M UTC" }}. Open on GitHub for the latest changes.</p>
  <ul class="ocs__kanban-board">
    {% for column in jarvis_board.columns %}
    {% assign cards = jarvis_board.cards | where: "column", column.key %}
    <li class="ocs__kanban-column"{% if column.stage %} data-stage="{{ column.stage | escape }}"{% endif %}>
      <div><strong>{{ column.label | escape }}</strong> <span class="ocs__status-pill ocs__status-pill--neutral">{{ cards.size }}</span></div>
      {% for card in cards limit: 5 %}
      {% include projects/capstone/jarvis-kanban-card.html card=card %}
      {% else %}
      <div class="ocs__text">Nothing here</div>
      {% endfor %}
      {% if cards.size > 5 %}
      <details class="jv-kanban-more">
        <summary class="ocs__status-pill ocs__status-pill--neutral">
          <span class="jv-kanban-expand">+{{ cards.size | minus: 5 }} more</span>
          <span class="jv-kanban-collapse">Show less</span>
        </summary>
        <div class="jv-kanban-extra">
          {% for card in cards offset: 5 %}
          {% include projects/capstone/jarvis-kanban-card.html card=card %}
          {% endfor %}
        </div>
      </details>
      {% endif %}
    </li>
    {% endfor %}
  </ul>
</section>
<!-- markdownlint-restore -->
  </div>
  {% endif %}
  {% endcapture %}

  {% include projects/capstone/internal-project.html board_content=jarvis_board_content show_empty_roles=true %}

  <!-- Header -->
  <div class="jv-header">
    <div class="ocs__badge">Design-Based Research Capstone · Jarvis Project Proposal · {{ data.Year }}</div>
    <h1 class="jv-title">{{ data.Title }}</h1>
    <p class="ocs__description">{{ data.Description }}</p>
  </div>

  <figure class="jv-figure">
    <img src="{{ '/images/jarvis/jarvis3000-overview-image.png' | relative_url }}" alt="How Jarvis3000 works: classroom cameras observe the room, Jarvis detects objects, and the system reports objects that moved" width="1774" height="887">
    <figcaption>Jarvis3000 observes classroom objects over time and highlights changes in their location.</figcaption>
  </figure>

  <!-- System flow at a glance -->
  <div class="jv-flow">
    <div class="jv-flow-node">
      <span class="jv-flow-node-label">Camera Capture</span>
      <span class="jv-flow-node-sub">Timestamped Images</span>
    </div>
    <span class="jv-flow-arrow">→</span>
    <div class="jv-flow-node">
      <span class="jv-flow-node-label">Object Detector</span>
      <span class="jv-flow-node-sub">Object Detection</span>
    </div>
    <span class="jv-flow-arrow">→</span>
    <div class="jv-flow-node">
      <span class="jv-flow-node-label">SAM 3</span>
      <span class="jv-flow-node-sub">Precise Segmentation</span>
    </div>
    <span class="jv-flow-arrow">→</span>
    <div class="jv-flow-node active">
      <span class="jv-flow-node-label">Room Model</span>
      <span class="jv-flow-node-sub">Identity + Location</span>
    </div>
  </div>

  <!-- Problem Statement -->
  <h2 class="ocs__section-title">Problem Statement</h2>
  <div class="ocs__card">
    <p style="font-size:0.95rem;line-height:1.75;color:var(--jv-text-muted);margin:0;">
      Classrooms change throughout the day. Our computer science classroom is no exception. People come and go, and hardware can be moved, misplaced, or left behind. This makes it difficult to know whether the room is as expected at any given time. Missing or out-of-place items can go unnoticed, causing confusion, wasted time, or the loss of expensive equipment.
    </p>
  </div>

  <!-- System architecture -->
  <h2 class="ocs__section-title">System Architecture</h2>
  <div class="ocs__card">
    <p>Jarvis captures classroom images and sends them to a proposed VPC for AI processing and image comparison. SAM 3 and other AI models needed by the system will use a GPU system located in another part of the classroom. The VPC compares images over time and tracks changes. Results return to Jarvis for storage and updates to the room model.</p>
    <div class="ocs__diagram">
      <pre class="mermaid">flowchart TD
    CAMERA["Camera 1"] --> CAPTURE["Jarvis on local Linux device<br/>Capture timestamped images"]
    CAPTURE -->|Send images + prompts| AI
    subgraph VPC["VPC: Processing Environment"]
      AI["SAM 3 + other AI models<br/>Object detection and segmentation"]
      AI --> TRACK["Image comparison + temporal tracking<br/>Future multi-camera matching"]
    end
    GPU["GPU system"] -->|Provides GPU computing| AI
    AI -->|Return detections, masks + overlays| STORE["Jarvis local storage<br/>Original images + AI results"]
    STORE -->|Send earlier images for comparison| TRACK
    TRACK -->|Return tracked identities, locations + changes| ROOM["Room model<br/>Identity + location + history"]
    CAPTURE -->|Save originals| STORE
    CAMERA2["Future Camera 2<br/>Second Linux capture device"] -.->|Additional timestamped images| CAPTURE</pre>
    </div>
  </div>

  <!-- Core Research Question -->
  <h2 class="ocs__section-title">Core Research Question</h2>
  <div class="ocs__card">
    <p class="jv-question">Can a time-aware multi-camera system using object detection, segmentation, tracking, and schedule data reliably identify expected classroom objects and people and detect anomalies in their status, presence, or location?</p>
  </div>

  <!--  Layout -->
  <h2 class="ocs__section-title">Hardware Layout</h2>
  <div class="ocs__card">
    <div class="jv-flow-row">
      <div class="jv-flow-node">
        <div class="jv-flow-node-photo"><img src="/images/capstone/jarvis-bom/brio-webcam.png" alt="Camera 1"></div>
        <span class="jv-flow-node-label">Camera 1</span>
        <span class="jv-flow-node-sub">Wall A</span>
      </div>
      <span class="jv-flow-arrow">→</span>
      <div class="jv-flow-node active">
        <div class="jv-flow-node-photo"><img src="/images/capstone/jarvis-bom/mac-mini.jpg" alt="Main Linux computer"></div>
        <span class="jv-flow-node-label">Main Linux Computer</span>
        <span class="jv-flow-node-sub">Capture + Detection + Job Storage</span>
      </div>
      <span class="jv-flow-arrow">→</span>
      <div class="jv-flow-node">
        <span class="jv-flow-node-label">Frames + Room Model</span>
        <span class="jv-flow-node-sub">Local storage</span>
      </div>
    </div>
    <div class="jv-flow-link">
      <div class="jv-flow-node-photo" style="width:28px;height:28px;"><img src="/images/capstone/jarvis-bom/netbird-logo.png" alt="NetBird"></div>
      <span>Netbird / SSH</span>
    </div>
    <div class="jv-flow-row">
      <div class="jv-flow-node">
        <div class="jv-flow-node-photo"><img src="/images/capstone/jarvis-bom/brio-webcam.png" alt="Camera 2"></div>
        <span class="jv-flow-node-label">Camera 2</span>
        <span class="jv-flow-node-sub">Wall B, planned</span>
      </div>
      <span class="jv-flow-arrow">→</span>
      <div class="jv-flow-node">
        <div class="jv-flow-node-photo"><img src="/images/capstone/jarvis-bom/mac-mini.jpg" alt="Second Linux computer"></div>
        <span class="jv-flow-node-label">Second Linux Computer</span>
        <span class="jv-flow-node-sub">Capture only, planned</span>
      </div>
    </div>
    <div class="jv-flow-row">
      <div class="jv-flow-node">
        <span class="jv-flow-node-label">Main Linux Computer</span>
        <span class="jv-flow-node-sub">Audio output</span>
      </div>
      <span class="jv-flow-arrow">→</span>
      <div class="jv-flow-node">
        <span class="jv-flow-node-label">Ultimate Ears WONDERBOOM</span>
        <span class="jv-flow-node-sub">Classroom speaker</span>
      </div>
    </div>
  </div>

  <!-- Project Phases -->
  <h2 class="ocs__section-title">Project Phases</h2>
  <div class="ocs__card">
    <div class="ocs__diagram">
      <pre class="mermaid" style="margin:0;">flowchart LR
    P1["Phase 1
Camera Research &amp; Capture
Sept 2026"] --> P2["Phase 2
Object Recognition &amp; Segmentation
Sept - Nov 2026"]
    P2 --> P3["Phase 3
Multi-Camera Tracking &amp; Room Model
Nov 2026"]
    style P1 fill:#3b82f622,stroke:#3b82f6
    style P2 fill:#f59e0b22,stroke:#f59e0b
    style P3 fill:#a855f722,stroke:#a855f7</pre>
    </div>
    <div class="ocs__hub-grid" style="margin-top:1.25rem;">
      <div class="ocs__hub-card">
        <span class="ocs__status-pill ocs__status-pill--good" style="width:fit-content;margin-bottom:0.6rem;">Done</span>
        <span class="ocs__hub-card-title">Phase 1: Camera Research &amp; Capture Foundations</span>
        <p>Test and calibrate the existing Logitech BRIO + Linux capture pipeline, benchmark FFmpeg/OpenCV at the 10-second capture interval, and begin collecting classroom images for the six core object classes.</p>
      </div>
      <div class="ocs__hub-card">
        <span class="ocs__status-pill ocs__status-pill--warn" style="width:fit-content;margin-bottom:0.6rem;">Done</span>
        <span class="ocs__hub-card-title">Phase 2: Object Recognition &amp; Segmentation</span>
        <p>Annotate the dataset, train and evaluate an object-detection model on the six core classroom classes, and integrate SAM 3 segmentation, targeting the 80% classification threshold on held-out images.</p>
      </div>
      <div class="ocs__hub-card">
        <span class="ocs__status-pill ocs__status-pill--neutral" style="width:fit-content;margin-bottom:0.6rem;">In Progress</span>
        <span class="ocs__hub-card-title">Phase 3: Multi-Camera Tracking &amp; Room Model</span>
        <p>Bring the second camera and Linux node online, implement multi-camera matching and the object observation state machine, and validate the room model against the 80% object-state accuracy target.</p>
      </div>
    </div>
    <div class="ocs__callout">
      <span>See the <a href="/capstone/jarvis/technical/" style="color:var(--jv-accent);">In-Depth Timeline</a> on the Technical Detail page for the week-by-week build schedule. Treat scope and dates as the team's current target, not a fixed commitment.</span>
    </div>
  </div>

  <!-- Hub Navigation Grid -->
  <h2 class="ocs__section-title">Explore the Project</h2>
  <div class="ocs__hub-grid">
    <a href="/capstone/jarvis/technical/" class="ocs__hub-card">
      <span class="ocs__hub-card-title">Technical Detail &amp; Flow</span>
      <p>Capture and processing loops, observation state machine, data models, and privacy design.</p>
      <span>View Technical Detail</span>
    </a>
    <a href="/capstone/jarvis/research-1/" class="ocs__hub-card">
      <span class="ocs__hub-card-title">Research 1: Camera &amp; Hardware</span>
      <p>Multi-camera capture setup, network sync between Linux nodes, calibration, and bill of materials.</p>
      <span>Explore Research 1</span>
    </a>
    <a href="/capstone/jarvis/research-2/" class="ocs__hub-card">
      <span class="ocs__hub-card-title">Research 2: Object Detection &amp; SAM 3 Segmentation</span>
      <p>Object classification, confidence scoring, bounding-box localization, and pixel-precise mask generation for classroom objects.</p>
      <span>Explore Research 2</span>
    </a>
    <a href="/capstone/jarvis/research-3/" class="ocs__hub-card">
      <span class="ocs__hub-card-title">Research 3: Spatial Perception &amp; Distance Estimation</span>
      <p>Depth models, cross-view feature matching, and 3D point-cloud mapping across two wide-spaced cameras.</p>
      <span>Explore Research 3</span>
    </a>
    <a href="/capstone/jarvis/research-4/" class="ocs__hub-card">
      <span class="ocs__hub-card-title">Research 4: Visual Memory &amp; Scene Comparison</span>
      <p>Shadow/light invariance, edge background subtraction, patent reviews, and commercial product comparisons.</p>
      <span>Explore Research 4</span>
    </a>
    <a href="/capstone/jarvis/progress/" class="ocs__hub-card">
      <span class="ocs__hub-card-title">Progress</span>
      <p>The next release checkpoint and planned work.</p>
      <span>View Progress</span>
    </a>
    <a href="/capstone/jarvis/future-plans/" class="ocs__hub-card">
      <span class="ocs__hub-card-title">Future Plans</span>
      <p>Feature development and integration goals for the October 25th target release.</p>
      <span>View Future Plans</span>
    </a>
  </div>

  {% include projects/capstone/jarvis-footer.html %}

</div>
<!-- markdownlint-enable MD033 MD010 MD012 -->
