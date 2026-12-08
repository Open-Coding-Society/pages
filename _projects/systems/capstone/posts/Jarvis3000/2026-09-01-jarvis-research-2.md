---
microblog: true
toc: false
layout: post
title: Camera Setup & Object Detection — Research 2
description: SAM 3 instance segmentation, mask generation from object-detection prompts, CPU performance benchmarks, and edge refinement.
permalink: /capstone/jarvis/research-2/
year: "2026-2027"
rp_active: research-2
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
    <div class="ocs__badge">Research Area 2 · Object Detection &amp; Instance Segmentation</div>
    <h1 class="jv-title">Research 2: Object Detection &amp; SAM 3 Segmentation</h1>
    <p class="ocs__description">Converting classroom images into structured object detections, then refining each bounding box into a pixel-level segmentation mask for tracking, inventory, and scene comparison.</p>
    <p style="font-size:0.8rem;color:var(--jv-text-muted);margin-top:0.5rem;">Individual research by <strong style="color:var(--jv-text);">Shriya Paladugu</strong></p>
  </div>

  <figure class="jv-figure">
    <img src="{{ '/images/jarvis/jarvis3000-research-2.png' | relative_url }}" alt="Jarvis3000 object-recognition pipeline progressing from a classroom photo to labeled detections and SAM 3 object masks" width="1774" height="887">
    <figcaption>Research 2 turns classroom images into labeled detections and pixel-level object masks for counting and inventory.</figcaption>
  </figure>

  <!-- Problem Statement -->
  <h2 class="ocs__section-title">Problem Statement</h2>
  <div class="ocs__card">
    <p style="font-size:0.95rem;line-height:1.75;color:var(--jv-text-muted);margin:0;">
      A classroom is a constantly changing environment where people and equipment enter, leave, or move locations. A camera records pixels, but raw images alone do not tell the system what objects are present or where each object appears. The project therefore needs a computer-vision pipeline that identifies classroom objects, records their confidence scores and image locations, and separates them from the surrounding background.
    </p>
  </div>

  <!-- Research Question -->
  <h2 class="ocs__section-title">Research Question 2</h2>
  <div class="ocs__card">
    <p class="jv-question">How accurately and efficiently can a locally executed object-detection and SAM 3 pipeline detect, classify, locate, and segment important classroom objects under changing lighting, viewing angles, distance, and partial occlusion while remaining within the target 10-second processing cycle?</p>
  </div>

  <!-- Role in the Full System -->
  <h2 class="ocs__section-title">Role in the Full System</h2>
  <div class="ocs__card">
    <div class="ocs__diagram">
      <pre class="mermaid" style="margin:0;">flowchart TD
    CAP["Camera capture\nTimestamped frame"] --> PRE["OpenCV / FFmpeg\nResize + preprocessing"]
    PRE --> DETECT["Object detector\nClass + confidence + box"]
    DETECT --> SAM["SAM 3\nPixel-level mask"]
    SAM --> OUT["Structured observation\nDetection + mask + timestamp"]
    OUT --> TRACK["Tracking / inventory /\nscene comparison"]</pre>
    </div>
    <div class="ocs__callout">
      <span><strong style="color:var(--jv-text);">Why both models?</strong> The object detector identifies what an object is and provides its bounding box. SAM 3 uses that box as a prompt to trace the object's more precise pixel boundary. The segmentation mask can then support spatial comparison and object-state tracking.</span>
    </div>
  </div>

  <!-- Target Classes -->
  <h2 class="ocs__section-title">Initial Target Object Classes</h2>
  <div class="ocs__card">
    <p style="font-size:0.875rem;color:var(--jv-text-muted);margin:0 0 1rem;">The initial prototype will evaluate six common classroom classes that can support people counting and basic equipment inventory.</p>
    <div class="jv-decision-grid">
      <div class="jv-decision-card"><span class="jv-decision-title">Person</span><p class="jv-decision-why">Supports occupancy counting without facial recognition.</p></div>
      <div class="jv-decision-card"><span class="jv-decision-title">Laptop</span><p class="jv-decision-why">Represents portable classroom hardware.</p></div>
      <div class="jv-decision-card"><span class="jv-decision-title">Backpack</span><p class="jv-decision-why">Tests detection of personal items and partial occlusion.</p></div>
      <div class="jv-decision-card"><span class="jv-decision-title">Chair</span><p class="jv-decision-why">Provides a frequent, repeated furniture class.</p></div>
      <div class="jv-decision-card"><span class="jv-decision-title">Bottle</span><p class="jv-decision-why">Tests small-object detection at different distances.</p></div>
      <div class="jv-decision-card"><span class="jv-decision-title">Keyboard</span><p class="jv-decision-why">Tests recognition of specialized desk equipment.</p></div>
    </div>
  </div>

  <!-- Structured Output -->
  <h2 class="ocs__section-title">Detection Output</h2>
  <div class="ocs__card">
    <p style="font-size:0.875rem;color:var(--jv-text-muted);margin:0 0 1rem;">Instead of passing only raw images to later components, the pipeline creates a structured observation for every detected object.</p>
    <pre class="jv-code" style="display:block;white-space:pre-wrap;overflow-x:auto;padding:1rem;margin:0;">{
  "timestamp": "2026-09-07T10:15:20.000Z",
  "camera_id": "camera_1",
  "class": "laptop",
  "confidence": 0.94,
  "bounding_box": [120, 80, 420, 350],
  "mask_reference": "camera_1_20260907_101520_laptop_01"
}</pre>
    <div class="ocs__callout">
      <span><strong style="color:var(--jv-text);">Important limitation:</strong> A detection such as “laptop” identifies an object category, not a specific physical device such as “Laptop #3.” Persistent identity must be added later through temporal tracking, cross-camera matching, visual features, or an external identifier.</span>
    </div>
  </div>

  <!-- Model Decisions -->
  <h2 class="ocs__section-title">Model Selection &amp; Technical Rationale</h2>
  <div class="ocs__card">
    <div class="jv-decision-grid">
      <div class="jv-decision-card">
        <span class="jv-decision-title">Object Detection</span>
        <p class="jv-decision-why">Recognizes multiple objects in one frame and returns a class label, confidence score, and bounding box for each detection.</p>
      </div>
      <div class="jv-decision-card">
        <span class="jv-decision-title">Pretrained First</span>
        <p class="jv-decision-why">Allows early testing on common objects before collecting a large custom dataset.</p>
      </div>
      <div class="jv-decision-card">
        <span class="jv-decision-title">Custom Fine-Tuning</span>
        <p class="jv-decision-why">Can be introduced if pretrained classes do not recognize specialized classroom equipment reliably.</p>
      </div>
      <div class="jv-decision-card">
        <span class="jv-decision-title">SAM 3 Refinement</span>
        <p class="jv-decision-why">Uses detector boxes as prompts and produces masks that preserve object shape more precisely than rectangles.</p>
      </div>
      <div class="jv-decision-card">
        <span class="jv-decision-title">Local Processing</span>
        <p class="jv-decision-why">Keeps classroom data on the Linux host and avoids continuous cloud upload.</p>
      </div>
      <div class="jv-decision-card">
        <span class="jv-decision-title">Resolution Scaling</span>
        <p class="jv-decision-why">Compares 720p and 1080p inputs to balance small-object detail against CPU latency.</p>
      </div>
    </div>
  </div>

  <!-- Why Object Detection -->
  <h2 class="ocs__section-title">Why Object Detection Instead of Image Classification?</h2>
  <div class="ocs__card">
    <p style="font-size:0.95rem;line-height:1.75;color:var(--jv-text-muted);margin:0;">
      A standard image-classification model can predict that a classroom image contains a laptop, but it does not identify every separate laptop or show where each one is located. An object-detection model performs both classification and localization, allowing the system to detect multiple objects in one frame and return an individual class label, confidence score, and bounding box for each object. This makes object detection more suitable for classroom inventory, people counting, tracking, and scene comparison.
    </p>
  </div>

  <!-- Acceptance Tests -->
  <h2 class="ocs__section-title">Acceptance Criteria &amp; Test Cases</h2>
  <div class="ocs__card">
    <ul class="ocs__checklist">
      <li class="open"><span class="ocs__checklist-box"></span><span>Capture a timestamped classroom frame and return a class label, confidence score, and bounding box for every accepted object detection</span></li>
      <li class="open"><span class="ocs__checklist-box"></span><span>Evaluate all six target classes using a separate held-out test set that was not used for training</span></li>
      <li class="open"><span class="ocs__checklist-box"></span><span>Reach the project target of at least 80% correct-class detections on the held-out images and also report per-class precision, recall, and mAP50</span></li>
      <li class="open"><span class="ocs__checklist-box"></span><span>Compare detection performance under bright light, reduced light, distance, unusual viewing angles, and partial occlusion</span></li>
      <li class="open"><span class="ocs__checklist-box"></span><span>Pass detector bounding boxes to SAM 3 as prompt boxes and generate a binary mask for each selected object</span></li>
      <li class="open"><span class="ocs__checklist-box"></span><span>Measure mask quality using Intersection over Union on a manually labeled validation sample</span></li>
      <li class="open"><span class="ocs__checklist-box"></span><span>Measure end-to-end object-detection and SAM latency at 720p and 1080p on the actual Linux host</span></li>
      <li class="open"><span class="ocs__checklist-box"></span><span>Complete one capture-and-processing cycle within 10 seconds, or document the optimization needed to reach that target</span></li>
    </ul>
  </div>

  <!-- Compute Plan -->
  <h2 class="ocs__section-title">Compute Constraints &amp; Benchmark Plan</h2>
  <div class="ocs__card">
    <div class="ocs__callout" style="margin-top:0;">
      <span><strong style="color:var(--jv-text);">Current constraint:</strong> The primary Linux host does not have a dedicated NVIDIA GPU. All latency values must therefore be measured on the actual project hardware rather than treated as guaranteed model performance.</span>
    </div>
    <div class="ocs__table-wrap" style="margin-top:1rem;">
      <table class="ocs__table">
        <thead><tr><th>Resolution</th><th>What Will Be Measured</th><th>Expected Tradeoff</th><th>Status</th></tr></thead>
        <tbody>
          <tr><td>720p (1280×720)</td><td>Detector latency, SAM latency, total cycle time, class metrics, mask IoU</td><td>Faster processing but reduced detail for small or distant objects</td><td><span class="ocs__status-pill ocs__status-pill--warn">TO TEST</span></td></tr>
          <tr><td>1080p (1920×1080)</td><td>Detector latency, SAM latency, total cycle time, class metrics, mask IoU</td><td>More object detail with increased CPU and memory demand</td><td><span class="ocs__status-pill ocs__status-pill--warn">TO TEST</span></td></tr>
          <tr><td>4K (3840×2160)</td><td>Optional comparison if lower resolutions cannot preserve required detail</td><td>Highest input detail but likely to exceed the CPU time budget</td><td><span class="ocs__status-pill ocs__status-pill--neutral">OPTIONAL</span></td></tr>
        </tbody>
      </table>
    </div>
  </div>

  <!-- Risks and Next Steps -->
  <h2 class="ocs__section-title">Open Questions &amp; Next Steps</h2>
  <div class="ocs__card">
    <ul class="ocs__checklist">
      <li class="open"><span class="ocs__checklist-box"></span><span><strong style="color:var(--jv-text);">Baseline Test:</strong> Determine which target classes are already supported reliably by the selected pretrained object-detection model.</span></li>
      <li class="open"><span class="ocs__checklist-box"></span><span><strong style="color:var(--jv-text);">Dataset:</strong> Collect representative classroom images across both camera viewpoints and split them into training, validation, and held-out test sets.</span></li>
      <li class="open"><span class="ocs__checklist-box"></span><span><strong style="color:var(--jv-text);">Fine-Tuning:</strong> Train a custom model only for classes that do not meet the required detection performance.</span></li>
      <li class="open"><span class="ocs__checklist-box"></span><span><strong style="color:var(--jv-text);">Prompt Refinement:</strong> Test box prompts and optional positive/negative points when adjacent objects cause SAM mask leakage.</span></li>
      <li class="open"><span class="ocs__checklist-box"></span><span><strong style="color:var(--jv-text);">Optimization:</strong> Evaluate lower input resolution, model-size selection, ONNX Runtime, and quantization if the local pipeline exceeds 10 seconds.</span></li>
    </ul>
  </div>

  <!-- Sources -->
  <h2 class="ocs__section-title">Technical Sources</h2>
  <div class="ocs__card">
    <div class="jv-paper-grid">
      <div class="jv-paper-card">
        <a class="jv-paper-title" href="https://www.tensorflow.org/hub/tutorials/object_detection" target="_blank" rel="noopener">TensorFlow Object Detection Tutorial</a>
        <span class="jv-paper-meta">TensorFlow · Official Documentation</span>
        <ul class="jv-paper-bullets"><li>Demonstrates pretrained object detectors and the tradeoff between speed and accuracy.</li><li>Provides background for comparing object-detection approaches.</li></ul>
      </div>
      <div class="jv-paper-card">
        <a class="jv-paper-title" href="https://developers.google.com/edge/litert/libraries/modify/object_detection" target="_blank" rel="noopener">Google AI Edge Object Detection</a>
        <span class="jv-paper-meta">Google AI Edge · Official Documentation</span>
        <ul class="jv-paper-bullets"><li>Describes transfer learning and lightweight local deployment.</li><li>Supports possible custom training for specialized classroom classes.</li></ul>
      </div>
    </div>
  </div>

  {% include projects/capstone/jarvis-footer.html %}

</div>
<!-- markdownlint-enable MD033 MD010 MD012 -->
