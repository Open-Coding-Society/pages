---
microblog: true
toc: false
layout: post
title: My Good Brain
permalink: /capstone/goodbrain/
microblog: true
capstone_project:
  course: CSP
  school_year: "2026-2027"
  title: "My Good Brain"
  image: "/images/capstone/my_good_brain.png"
  description: "An interactive hub bridging psychology, neuroscience, and art to support youth mental and emotional wellness"
  team: "Rashi Gaurav, Aashni Katari, Kelervia Fang, Noah"
  product_owner: "Aashni"
  scrum_master: "Rashi"
  team_group: "My Good Brain"
---

{% include projects/capstone/capstone-team-chat.html calendar_first=true %}

[Our My Good Brain Website Prototype](https://mgb.opencodingsociety.com/)

[My Good Brain Actual Website](https://www.mygoodbrain.org/)

My Good Brain is a 501(c)(3) nonprofit organization that promotes mental wellness, social-emotional learning, and healthy coping strategies for school-aged youth and adolescents through art, play, and psychology

**Location**: Arts District Liberty Station (San Diego, CA) – features a creative studio, office, and community space.

**Founder & Leadership**: Founded by Dr. Danessa Mayo, a licensed clinical psychologist and visual artist.

Team: Aashni, Rashi, Noah, and Kelervia

<!-- Sprint Board: live from the team's GitHub project -->
{% assign mgb_data = site.data.projects.capstone.mygoodbrain %}
{% if mgb_data.Board %}
{% include ocs_kanban_board.html url=mgb_data.Board.url %}
{% endif %}

<!-- Hero Header Block (2-Column Grid Layout matching reference) -->
<div class="ocs__grid ocs__grid--standard cols-1 mb-4">
    <div class="ocs__grid-cell ocs__grid-cell--header">
        My Good Brain · 2026–2027
    </div>
</div>

<div class="ocs__grid ocs__grid--standard cols-2 mb-6">
    <div class="ocs__grid-cell flex flex-col justify-between">
        <div>
            <strong>Making support easier to find, understand, and use</strong>
            <p class="mt-2 text-sm">
                This capstone modernizes the My Good Brain digital platform by building interactive tools, easy navigation, and providing dynamic wellness hubs for kids, parents, and educators.
            </p>
        </div>
        <p class="mt-3 text-xs font-semibold">
            <strong>Experience:</strong> explore → discover → create → reflect → connect
        </p>
    </div>

    <div class="ocs__grid-cell flex flex-col items-center text-left">
        <img src="{{site.baseurl}}/images/capstone/my_good_brain.png" alt="My Good Brain Logo" class="w-full max-h-36 object-contain rounded mb-3" onerror="this.src='https://via.placeholder.com/300x120?text=Logo'">
        <span class="text-xs text-left w-full">
            <strong>Project focus:</strong> youth wellness, digital art prompts, mood tracking, dynamic scheduling, and interactive community resources.
        </span>
    </div>
</div>


<br>

> My Good Brain's website has a minimalistic and colorful layout with certain elements which would be good to learn as we make progress. However, the website doesn't have strong backend features, contains cluttered information, and lacks an interactive, organized hub.

<br>
<div class="ocs__grid ocs__grid--standard cols-2 mb-6">
    <div class="ocs__grid-cell ocs__grid-cell--header">Strengths vs Opportunities for Improvement</div>

    <div class="ocs__grid-cell flex flex-col justify-between">
        <div>
            <strong>Visuals and Graphics</strong>
            <p>The website uses vibrant graphic designs and custom artwork that make complex mental health topics approachable.</p>
        </div>
        <a class="ocs__btn alert-green fill small mt-2" href="https://www.mygoodbrain.org/">
            View Graphics Example
        </a>
    </div>

    <div class="ocs__grid-cell flex flex-col justify-between">
        <div>
            <strong>Navigation Clarity</strong>
            <p>The top navigation bar contains too many vague, overlapping categories, making it difficult for users to find specific resources quickly.</p>
        </div>
        <a class="ocs__btn alert-yellow fill small mt-2" href="https://www.mygoodbrain.org/">
            Home Page (Menu Bar)
        </a>
    </div>

    <div class="ocs__grid-cell flex flex-col justify-between">
        <div>
            <strong>Dynamic UI Transitions</strong>
            <p>The Military Families page uses clean, sectional transitions and interactive layouts that increase user engagement. The page seems more organized than other pages.</p>
        </div>
        <a class="ocs__btn alert-green fill small mt-2" href="https://www.mygoodbrain.org/military-families">
            Military Families Page
        </a>
    </div>

    <div class="ocs__grid-cell flex flex-col justify-between">
        <div>
            <strong>Information Architecture</strong>
            <p>The site relies on default, unstyled embeds, such as the Google Calendar iframe, which creates visual clutter and looks out of proportion.</p>
        </div>
        <a class="ocs__btn alert-yellow fill small mt-2" href="https://www.mygoodbrain.org/">
            About Pages
        </a>
    </div>
</div>

<hr />

<!-- Section 1: Why We Chose This Organization -->
<strong id="why-we-chose-this" class="text-3xl font-bold block mb-2">Why We Chose My Good Brain</strong>
<p class="mt-2 text-base leading-relaxed">
    My Good Brain does amazing work promoting youth mental health wellness by connecting emotional expression with art and creative design. It combined our interest in neuroscience, mental health, and community. When our team was looking for a capstone project, we connected with their mission of mental health resources for a community to feel welcoming, positive, and approachable rather than overwhelming or clinical.
</p>
<p class="mt-3 text-base leading-relaxed">
    However, when we explored their current website, we realized there was a big gap between their real-world impact and their digital setup. The site has vibrant artwork and strong branding, but it feels more like a static brochure than an active community space. Important resources are buried under vague menus, key information relies on default iframe embeds, and there isn't much to keep kids, parents, or educators engaged once they land on the page.
</p>
<p class="mt-3 text-base leading-relaxed">
    We chose My Good Brain because we saw a huge opportunity to turn their platform into a true interactive hub. Our capstone focuses on modernizing their layout, fixing their navigation, and building functional tools like digital art prompts and structured activity hubs that give visitors a real reason to explore, participate, and keep coming back.
</p>

<br>

<!-- Section 2: Core Experience Journey -->
<strong class="text-xl">Core Experience Journey</strong>

<div class="ocs__grid ocs__grid--standard cols-2 mt-3 mb-6">
    <div class="ocs__grid-cell">
        <strong>01 · Explore Resources</strong>
        <p>A centralized hub for youth mental health activities, downloadable art tools, and wellness guides.</p>
    </div>
    <div class="ocs__grid-cell">
        <strong>02 · Interactive Activities</strong>
        <p>Engaging web features like digital mood trackers, art prompts, and interactive reflection boards.</p>
    </div>
    <div class="ocs__grid-cell">
        <strong>03 · Community & Events</strong>
        <p>Clear, accessible schedules for upcoming workshops, volunteer pathways, and partner school events.</p>
    </div>
    <div class="ocs__grid-cell">
        <strong>04 · Seamless Navigation</strong>
        <p>A modernized UI designed to remove clutter and make key tools accessible in two clicks or fewer.</p>
    </div>
</div>

<hr />

## Our team

> Our team is building a more engaging and accessible digital hub for youth wellness, creative expression, and community resources.

<div class="ocs__grid ocs__grid--standard cols-2">
    <div class="ocs__grid-cell ocs__grid-cell--header">Current project team</div>

    <div class="ocs__grid-cell ocs__grid-cell--accent">
        <strong>Aashni</strong>
        <p>Product Owner</p>
    </div>

    <div class="ocs__grid-cell">
        <strong>Rashi</strong>
        <p>Scrum Master</p>
    </div>

    <div class="ocs__grid-cell">
        <strong>Noah</strong>
        <p>System Architect</p>
    </div>

    <div class="ocs__grid-cell ocs__grid-cell--accent">
        <strong>Kelervia</strong>
        <p>Education Liaison</p>
    </div>
</div>

<hr />

<!-- Section 3: Technical Foundation -->
<div class="ocs__grid ocs__grid--standard cols-3 mt-4 mb-6">
    <div class="ocs__grid-cell ocs__grid-cell--header">Technical Foundation</div>

    <div class="ocs__grid-cell">
        <strong>Frontend Architecture</strong>
        <p class="mt-1 text-sm">Jekyll, HTML5, Tailwind CSS, and JavaScript powering an accessible, responsive, and mobile-friendly UI.</p>
    </div>

    <div class="ocs__grid-cell">
        <strong>Backend Services</strong>
        <p class="mt-1 text-sm">Python Flask REST API endpoints handling user activity submissions, dynamic tools, and server responses.</p>
    </div>

    <div class="ocs__grid-cell">
        <strong>Data & Storage</strong>
        <p class="mt-1 text-sm">Structured JSON and database models managing wellness resources, event schedules, and user profiles.</p>
    </div>
</div>

<br>

**Powered by OCS grids and buttons**

[Buttons]({{ '/navigation/sass/buttons/' | relative_url }}) | [Grids]({{ '/navigation/sass/grids/' | relative_url }})
