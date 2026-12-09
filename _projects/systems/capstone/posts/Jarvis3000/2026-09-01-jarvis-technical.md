---
microblog: true
toc: false
layout: post
title: Camera Setup & Object Detection — Technical Detail & Flow
description: Capture and processing loops, observation state machine, data models, and privacy design for the Jarvis classroom perception project.
permalink: /capstone/jarvis/technical/
year: "2026-2027"
rp_active: technical
---

{% assign data = site.data.projects.capstone.jarvis_infograph %}
<!-- markdownlint-disable MD033 MD010 MD012 -->
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;1,9..40,400&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">

<div class="ocs__container">

  {% include projects/capstone/jarvis-nav.html %}

  <!-- Header -->
  <div class="jv-header">
    <div class="ocs__badge">Technical Specification · Architecture &amp; Lifecycle</div>
    <h1 class="jv-title">Technical Detail &amp; System Flow</h1>
    <p class="ocs__description">In-depth state machines, capture loops, data schemas, and privacy governance models underpinning the Jarvis classroom perception pipeline.</p>
  </div>

  <!-- Capture and processing loop -->
  <h2 class="ocs__section-title">Capture &amp; Processing Logic</h2>
  <div class="ocs__card">
    <p style="font-size:0.875rem;color:var(--jv-text-muted);margin:0 0 0.25rem;">Each capture cycle creates a timestamped observation. Jarvis preserves the original frame, processes it through the object detector and SAM 3, and compares the result with recent observations before changing the room model.</p>
    <div class="ocs__diagram">
      <pre class="mermaid" style="margin:0;">sequenceDiagram
    participant Cam as Classroom Cameras
    participant Cap as FFmpeg Capture
    participant AI as Object Detection + SAM 3
    participant Track as Tracking Logic
    participant Room as Room Model

    loop At each configured interval
        Cam->>Cap: provide current frame
        Cap->>Cap: save original with camera ID + timestamp
        Cap->>AI: submit frame for inference
        AI->>Track: classes + confidence + boxes + masks
        Track->>Track: compare with recent observations
        Track->>Room: confirm new, moved, continuing, or missing objects
    end
    Note over Track: One weak or missed detection does not immediately change the room model</pre>
    </div>
  </div>

  <!-- Detection and tracking lifecycle -->
  <h2 class="ocs__section-title">Detection &amp; Tracking Lifecycle</h2>
  <div class="ocs__card">
    <div class="ocs__diagram">
      <pre class="mermaid" style="margin:0;">flowchart LR
    A[Object detection] --> B["SAM 3 mask
and observation record"]
    B --> C{Matches an existing track?}
    C -->|Yes| D[Update object history]
    C -->|No| E[Create candidate track]
    E -->|Repeated evidence| F[Confirm object]
    E -->|Not repeated| G[Expire candidate]
    D -->|Position changed| H[Record moved event]
    D -->|Evidence disappears| I[Mark occluded]
    I -->|Still absent after threshold| J[Mark missing]</pre>
    </div>
    <h3 style="margin-top:1.5rem;">Data the system needs to persist</h3>
    <p style="font-size:0.8125rem;color:var(--jv-text-muted);margin:-0.5rem 0 1rem;">This is the current entity list, not a final database schema.</p>
    <ul class="ocs__entity-list">
      <li><strong>Cameras</strong> — id, device name, host computer, viewpoint, resolution, status</li>
      <li><strong>Frames</strong> — id, camera, capture timestamp, original-file path, processing status</li>
      <li><strong>Object Classes</strong> — class id, object label, and training-version metadata</li>
      <li><strong>Detections</strong> — frame, class, confidence, bounding box, model version</li>
      <li><strong>Segmentation Masks</strong> — detection, mask-file path or encoded mask, SAM 3 model version</li>
      <li><strong>Object Tracks</strong> — persistent object id, current class, state, first seen, last seen</li>
      <li><strong>Locations / Zones</strong> — camera-relative coordinates and eventual room-relative position</li>
      <li><strong>Observations</strong> — track, frame, camera, position, confidence, mask, timestamp</li>
      <li><strong>Change Events</strong> — new, moved, missing, reappeared, or camera-conflict event</li>
      <li><strong>Model Runs</strong> — configuration, thresholds, processing time, errors, and output version</li>
    </ul>
  </div>

  <!-- Design decisions -->
  <h2 class="ocs__section-title">Design Decisions &amp; Rationale</h2>
  <div class="ocs__card">
    <div class="jv-decision-grid">
      <div class="jv-decision-card">
        <span class="jv-decision-title">Two cameras, opposite sides</span>
        <p class="jv-decision-why">Fewer blind spots, backup view.</p>
      </div>
      <div class="jv-decision-card">
        <span class="jv-decision-title">Still frames, not video</span>
        <p class="jv-decision-why">Less storage and CPU load.</p>
      </div>
      <div class="jv-decision-card">
        <span class="jv-decision-title">10-second interval</span>
        <p class="jv-decision-why">Frequent enough, easy to tune.</p>
      </div>
      <div class="jv-decision-card">
        <span class="jv-decision-title">Objects before materials</span>
        <p class="jv-decision-why">Objects first, materials later.</p>
      </div>
      <div class="jv-decision-card">
        <span class="jv-decision-title">Six core classes</span>
        <p class="jv-decision-why">Small, manageable first dataset.</p>
      </div>
      <div class="jv-decision-card">
        <span class="jv-decision-title">SAM 3 for masks</span>
        <p class="jv-decision-why">Precise pixels, not new labels.</p>
      </div>
      <div class="jv-decision-card">
        <span class="jv-decision-title">Material ID deferred</span>
        <p class="jv-decision-why">Separate task, later milestone.</p>
      </div>
      <div class="jv-decision-card">
        <span class="jv-decision-title">OpenCV pipeline</span>
        <p class="jv-decision-why">Load, crop, compare, save frames.</p>
      </div>
      <div class="jv-decision-card">
        <span class="jv-decision-title">Class confidence ≠ track confidence</span>
        <p class="jv-decision-why">Doubt in one doesn't mean doubt in the other.</p>
      </div>
      <div class="jv-decision-card">
        <span class="jv-decision-title">Multiple observations required</span>
        <p class="jv-decision-why">One miss doesn't mean a change.</p>
      </div>
      <div class="jv-decision-card">
        <span class="jv-decision-title">80% success threshold</span>
        <p class="jv-decision-why">Clear, testable bar for v1.</p>
      </div>
      <div class="jv-decision-card">
        <span class="jv-decision-title">Central processing</span>
        <p class="jv-decision-why">One machine, one room model.</p>
      </div>
    </div>
  </div>

  <!-- Privacy / governance -->
  <h2 class="ocs__section-title">Privacy, Scope &amp; Governance</h2>
  <div class="ocs__card">
    <p style="font-size:0.875rem;color:var(--jv-text-muted);margin:0 0 1rem;">Jarvis is designed to understand classroom objects, not identify or monitor individual people:</p>
    <div class="ocs__table-wrap">
      <table class="ocs__table">
        <thead><tr><th>Decision</th><th>Detail</th></tr></thead>
        <tbody>
          <tr><td>No identity recognition</td><td>Jarvis does not use face recognition, names, student IDs, biometric enrollment, or any other method to determine who a person is.</td></tr>
          <tr><td>Generic person detection only</td><td>A person may be represented only as the class <span class="jv-code">person</span>, allowing Jarvis to recognize that a classroom object may be temporarily blocked from view.</td></tr>
          <tr><td>No persistent person tracking</td><td>Person detections are not assigned lasting identities and are not included in the classroom object inventory or movement history.</td></tr>
          <tr><td>Object-focused outputs</td><td>Saved detections, masks, and change events focus on classroom objects; people are treated as temporary occluders rather than subjects of analysis.</td></tr>
          <tr><td>Local prototype scope</td><td>The first version runs on the project's Linux computers for testing in the selected classroom rather than serving as a school-wide surveillance system.</td></tr>
          <tr><td>Controlled evaluation</td><td>Initial accuracy testing should use team-controlled scenes and objects, with classroom testing conducted only under the permission rules established for the project.</td></tr>
        </tbody>
      </table>
    </div>
    <div class="ocs__callout">
      <span>A generic person mask may explain why a previously confirmed object is temporarily invisible. In that case, Jarvis should prefer <span class="jv-code">OCCLUDED</span> over immediately changing the object to <span class="jv-code">MISSING</span>.</span>
    </div>
  </div>

  <!-- People Occupancy Tracking -->
  <h2 class="ocs__section-title">People Occupancy Tracking</h2>
  <div class="ocs__card">
    <p style="font-size:0.875rem;color:var(--jv-text-muted);margin:0 0 1rem;">Generic <span class="jv-code">person</span> detections are counted, not identified, to produce a room occupancy number and flag presence at unexpected hours.</p>
    <div class="ocs__diagram">
      <pre class="mermaid" style="margin:0;">flowchart LR
    A["Person detections
per camera, per frame"] --> B["De-duplicate across
overlapping views"]
    B --> C["Room occupancy
count"]
    C --> D{"Matches bell
schedule?"}
    D -->|Yes| E["Normal presence"]
    D -->|No| F["Flag odd-hour
occupancy"]</pre>
    </div>
    <div class="ocs__diagram" style="margin-top:1rem;">
      <div class="jv-occupancy-chart">
        <div class="jv-occupancy-bar"><span class="jv-occupancy-bar-value">0</span><div class="jv-occupancy-bar-fill" style="height:1%;"></div><span class="jv-occupancy-bar-label">8a</span></div>
        <div class="jv-occupancy-bar"><span class="jv-occupancy-bar-value">32</span><div class="jv-occupancy-bar-fill" style="height:80%;"></div><span class="jv-occupancy-bar-label">9a</span></div>
        <div class="jv-occupancy-bar"><span class="jv-occupancy-bar-value">38</span><div class="jv-occupancy-bar-fill" style="height:95%;"></div><span class="jv-occupancy-bar-label">11a</span></div>
        <div class="jv-occupancy-bar"><span class="jv-occupancy-bar-value">40</span><div class="jv-occupancy-bar-fill" style="height:100%;"></div><span class="jv-occupancy-bar-label">1p</span></div>
        <div class="jv-occupancy-bar"><span class="jv-occupancy-bar-value">34</span><div class="jv-occupancy-bar-fill" style="height:85%;"></div><span class="jv-occupancy-bar-label">3p</span></div>
        <div class="jv-occupancy-bar"><span class="jv-occupancy-bar-value">30</span><div class="jv-occupancy-bar-fill" style="height:75%;"></div><span class="jv-occupancy-bar-label">3:35p</span></div>
        <div class="jv-occupancy-bar"><span class="jv-occupancy-bar-value">4</span><div class="jv-occupancy-bar-fill" style="height:10%;background:var(--jv-amber);"></div><span class="jv-occupancy-bar-label">4p</span></div>
        <div class="jv-occupancy-bar"><span class="jv-occupancy-bar-value">2</span><div class="jv-occupancy-bar-fill" style="height:5%;background:var(--jv-amber);"></div><span class="jv-occupancy-bar-label">6p</span></div>
        <div class="jv-occupancy-bar"><span class="jv-occupancy-bar-value">1</span><div class="jv-occupancy-bar-fill" style="height:3%;background:var(--jv-amber);"></div><span class="jv-occupancy-bar-label">8p</span></div>
        <div class="jv-occupancy-bar"><span class="jv-occupancy-bar-value">0</span><div class="jv-occupancy-bar-fill" style="height:1%;background:var(--jv-red);"></div><span class="jv-occupancy-bar-label">9p+</span></div>
      </div>
    </div>
    <div class="ocs__callout">
      <span>Counts only, no identity &mdash; consistent with the privacy design above.</span>
    </div>
  </div>

  <!-- Hardware / Bill of Materials -->
  <h2 class="ocs__section-title">Hardware / Bill of Materials</h2>
  <div class="ocs__card">
    <div class="jv-bom-grid">
      <div class="jv-bom-card">
        <div class="jv-bom-thumb"><img src="/images/capstone/jarvis-bom/brio-webcam.png" alt="Logitech BRIO webcam"></div>
        <span class="jv-bom-title">Logitech BRIO 4K webcam</span>
        <div class="jv-bom-meta"><span class="ocs__status-pill ocs__status-pill--good">CURRENT</span><span class="jv-bom-cost">Owned</span></div>
        <p class="jv-bom-note">Primary classroom camera.</p>
      </div>
      <div class="jv-bom-card">
        <div class="jv-bom-thumb"><img src="/images/capstone/jarvis-bom/linux-computer.png" alt="Linux mini PC"></div>
        <span class="jv-bom-title">Main Linux computer</span>
        <div class="jv-bom-meta"><span class="ocs__status-pill ocs__status-pill--good">CURRENT</span><span class="jv-bom-cost">Owned</span></div>
        <p class="jv-bom-note">Runs capture, object detection, and SAM 3.</p>
      </div>
      <div class="jv-bom-card">
        <div class="jv-bom-thumb"><img src="/images/capstone/jarvis-bom/brio-webcam.png" alt="Second Logitech BRIO webcam"></div>
        <span class="jv-bom-title">Second BRIO camera</span>
        <div class="jv-bom-meta"><span class="ocs__status-pill ocs__status-pill--warn">PLANNED</span><span class="jv-bom-cost">~$199</span></div>
        <p class="jv-bom-note">Opposite-side viewpoint.</p>
      </div>
      <div class="jv-bom-card">
        <div class="jv-bom-thumb"><img src="/images/capstone/jarvis-bom/linux-computer.png" alt="Second Linux mini PC"></div>
        <span class="jv-bom-title">Second Linux computer</span>
        <div class="jv-bom-meta"><span class="ocs__status-pill ocs__status-pill--warn">PLANNED</span><span class="jv-bom-cost">TBD</span></div>
        <p class="jv-bom-note">Captures + transfers 2nd feed.</p>
      </div>
      <div class="jv-bom-card">
        <div class="jv-bom-thumb"><img src="/images/capstone/jarvis-bom/camera-mount.jpg" alt="Camera mount"></div>
        <span class="jv-bom-title">Camera mounts</span>
        <div class="jv-bom-meta"><span class="ocs__status-pill ocs__status-pill--warn">PLANNED</span><span class="jv-bom-cost">~$15&ndash;25 ea</span></div>
        <p class="jv-bom-note">Stable elevated placement.</p>
      </div>
      <div class="jv-bom-card">
        <div class="jv-bom-thumb"><img src="/images/capstone/jarvis-bom/usb-cable.jpg" alt="USB extension cable"></div>
        <span class="jv-bom-title">USB extension cable</span>
        <div class="jv-bom-meta"><span class="ocs__status-pill ocs__status-pill--neutral">AS NEEDED</span><span class="jv-bom-cost">~$10&ndash;20</span></div>
        <p class="jv-bom-note">Reaches elevated mounts.</p>
      </div>
      <div class="jv-bom-card">
        <div class="jv-bom-thumb"><img src="/images/capstone/jarvis-bom/netbird-logo.png" alt="NetBird logo"></div>
        <span class="jv-bom-title">NetBird</span>
        <div class="jv-bom-meta"><span class="ocs__status-pill ocs__status-pill--good">TESTED</span><span class="jv-bom-cost">Free tier</span></div>
        <p class="jv-bom-note">Cross-network SSH + transfer.</p>
      </div>
    </div>
    <div class="ocs__callout">
      <span>Costs are rough estimates; camera mount and Linux computer photos are representative, not the exact model.</span>
    </div>
    <div class="ocs__callout">
      <span><strong style="color:var(--jv-text);">Open problem:</strong> camera height, angle, overlap, and cable routing still need on-site testing.</span>
    </div>
  </div>

  <!-- In-Depth Timeline -->
  <h2 class="ocs__section-title">In-Depth Timeline</h2>
  <div class="ocs__card">
    <p style="font-size:0.875rem;color:var(--jv-text-muted);margin:0 0 1rem;">Build schedule through end of November. First two weeks are camera research only, no recognition work.</p>
    <div class="jv-timeline-bar">
      <div class="jv-timeline-seg" style="flex:14 1 0%;background:var(--jv-accent);">Phase 1</div>
      <div class="jv-timeline-seg" style="flex:49 1 0%;background:var(--jv-amber);">Phase 2</div>
      <div class="jv-timeline-seg" style="flex:23 1 0%;background:var(--jv-purple);">Phase 3</div>
    </div>
    <div class="jv-timeline-dates">
      <span>Sep 5</span><span>Sep 19</span><span>Nov 7</span><span>Nov 30</span>
    </div>
    <div class="jv-timeline-legend">
      <div class="jv-timeline-legend-item"><span class="jv-timeline-legend-dot" style="background:var(--jv-accent);"></span>Phase 1 &middot; Camera research</div>
      <div class="jv-timeline-legend-item"><span class="jv-timeline-legend-dot" style="background:var(--jv-amber);"></span>Phase 2 &middot; Recognition &amp; segmentation</div>
      <div class="jv-timeline-legend-item"><span class="jv-timeline-legend-dot" style="background:var(--jv-purple);"></span>Phase 3 &middot; Tracking &amp; room model</div>
    </div>
    <div class="ocs__callout">
      <span>Dates track the <a href="/capstone/jarvis/" style="color:var(--jv-accent);">Project Phases</a> on the Overview tab and may shift with CPU benchmarking results.</span>
    </div>
  </div>

  {% include projects/capstone/jarvis-footer.html %}

</div>
<!-- markdownlint-enable MD033 MD010 MD012 -->
