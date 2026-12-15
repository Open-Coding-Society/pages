---
microblog: true
toc: false
layout: post
title: Camera Setup & Object Detection — Research 1
description: Camera hardware setup, multi-node frame acquisition, synchronization, and bill of materials for the Jarvis capstone project.
permalink: /capstone/jarvis/research-1/
year: "2026-2027"
rp_active: research-1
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
    <div class="ocs__badge">Research Area 1 · Hardware &amp; Acquisition</div>
    <h1 class="jv-title">Research 1: Camera Setup &amp; Hardware Pipeline</h1>
    <p class="ocs__description">Investigating multi-viewpoint optical coverage, synchronized frame capture, network transfer across Linux host nodes, and hardware bill of materials.</p>
  </div>

  <figure class="jv-figure">
    <img src="{{ '/images/jarvis/jarvis3000-research-1.png' | relative_url }}" alt="Jarvis3000 camera setup with two classroom viewpoints, Linux capture computers, synchronized ten-second photos, and saved timestamped images" width="1774" height="887">
    <figcaption>Research 1 evaluates synchronized classroom image capture and transfer across the current and planned camera nodes.</figcaption>
  </figure>

  <!-- Research Question -->
  <h2 class="ocs__section-title">Research Question 1</h2>
  <div class="ocs__card">
    <p class="jv-question">How reliably can timestamped frames from opposing viewpoints across two networked Linux nodes be synchronized and transferred at configurable intervals without frame drops, latency spikes, or timestamp drift?</p>
    <h3 style="margin-top:1.5rem;">Acceptance &amp; Test Cases</h3>
    <ul class="ocs__checklist">
      <li class="open"><span class="ocs__checklist-box"></span><span>Capture timestamped still frames from the primary Logitech BRIO camera via FFmpeg at a 10-second interval</span></li>
      <li class="open"><span class="ocs__checklist-box"></span><span>Receive frames from a secondary camera on the opposite wall transferred over SSH/NetBird from a second Linux computer</span></li>
      <li class="open"><span class="ocs__checklist-box"></span><span>Preserve original timestamped raw captures in a local storage archive for downstream evaluation and replay</span></li>
      <li class="open"><span class="ocs__checklist-box"></span><span>Maintain frame timestamp synchronization within ±500ms between opposite viewpoint nodes</span></li>
      <li class="open"><span class="ocs__checklist-box"></span><span>Ensure continuous remote diagnostics and camera device monitoring without interrupting live capture</span></li>
    </ul>
  </div>

  <!-- Hardware / BOM -->
  <h2 class="ocs__section-title">Bill of Materials &amp; Hardware Status</h2>
  <div class="ocs__card">
    <p style="font-size:0.875rem;color:var(--jv-text-muted);margin:0 0 1rem;">The current testbed uses one Logitech BRIO connected to a primary Linux machine. The target multi-view setup introduces a second camera node.</p>
    <div class="ocs__table-wrap">
      <table class="ocs__table">
        <thead><tr><th>Item</th><th>Status</th><th>Purpose / Notes</th></tr></thead>
        <tbody>
          <tr>
            <td>Logitech BRIO 4K webcam</td>
            <td><span class="ocs__status-pill ocs__status-pill--good">CURRENT</span></td>
            <td>Primary classroom camera; accessible on Linux through <span class="jv-code">/dev/video*</span> and validated with FFmpeg/ffplay.</td>
          </tr>
          <tr>
            <td>Main Linux computer</td>
            <td><span class="ocs__status-pill ocs__status-pill--good">CURRENT</span></td>
            <td>Captures primary stream, stores centralized frame archive, and executes the Python processing pipeline.</td>
          </tr>
          <tr>
            <td>Second Logitech BRIO camera</td>
            <td><span class="ocs__status-pill ocs__status-pill--warn">PLANNED</span></td>
            <td>Opposite-side viewpoint to eliminate occlusion zones and evaluate multi-camera triangulation.</td>
          </tr>
          <tr>
            <td>Second Linux capture computer</td>
            <td><span class="ocs__status-pill ocs__status-pill--warn">PLANNED</span></td>
            <td>Dedicated secondary edge node for remote camera ingest and automated frame transmission.</td>
          </tr>
          <tr>
            <td>Camera mounts &amp; rigging</td>
            <td><span class="ocs__status-pill ocs__status-pill--warn">PLANNED</span></td>
            <td>Elevated wall mounts to stabilize perspective angles for consistent spatial calibration.</td>
          </tr>
          <tr>
            <td>Active USB 3.0 extension cabling</td>
            <td><span class="ocs__status-pill ocs__status-pill--warn">AS NEEDED</span></td>
            <td>Maintains signal integrity over extended cable lengths from elevated mounting positions to host machines.</td>
          </tr>
          <tr>
            <td>NetBird / Local mesh connection</td>
            <td><span class="ocs__status-pill ocs__status-pill--good">TESTED</span></td>
            <td>Secure inter-node peer communication and remote monitoring across isolated subnets.</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="ocs__callout">
      <span><strong style="color:var(--jv-text);">Camera Placement Rationale:</strong> Mounting two cameras on opposing diagonal corners maximizes surface visibility across desks while providing redundant observations when students or chairs block a single line of sight.</span>
    </div>
  </div>

  <!-- Dependencies & Open Issues -->
  <h2 class="ocs__section-title">Open Issues &amp; Next Milestones</h2>
  <div class="ocs__card">
    <ul class="ocs__checklist">
      <li class="open"><span class="ocs__checklist-box"></span><span><strong style="color:var(--jv-text);">Mounting &amp; Calibration:</strong> Finalize non-invasive mounting fixtures and measure lens distortion across wide-angle FOV settings.</span></li>
      <li class="open"><span class="ocs__checklist-box"></span><span><strong style="color:var(--jv-text);">Lighting Variations:</strong> Evaluate sensor auto-exposure adjustments during morning sunlight vs. artificial overhead fluorescent lighting.</span></li>
      <li class="open"><span class="ocs__checklist-box"></span><span><strong style="color:var(--jv-text);">Storage Retention:</strong> Establish automated rolling pruning policies for raw frame archives to prevent disk exhaustion.</span></li>
    </ul>
  </div>

  {% include projects/capstone/jarvis-footer.html %}

</div>
<!-- markdownlint-enable MD033 MD010 MD012 -->
