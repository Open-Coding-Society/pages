---
microblog: true
toc: false
layout: post
title: Poway Neighborhood Emergency Corps 2026–2027
description: CSP capstone continuing the PNEC project with household preparedness, volunteer coordination, and community information tools.
permalink: /capstone/powaynec-2026-2027/
year: "2026-2027"
capstone_project:
  course: CSP
  school_year: "2026-2027"
  title: "Poway Neighborhood Emergency Corps 2026–2027"
  image: "/images/capstone/powaynec-logo-white.png"
  description: "Continuing the PNEC project with household preparedness, volunteer coordination, and community information tools."
  team: "Samanvi, Joan, Ainsley, Isha, Mateo"
  product_owner: "Samanvi"
  scrum_master: "Joan"
  team_group: "PNEC"
  links:
    frontend: "https://github.com/samanviy17-crypto/pnec-frontend-review"
    backend: "https://github.com/samanviy17-crypto/pnec-backend-review"
    demo: "https://powaynec.opencodingsociety.com/"
---
{% comment %}Keep the shared live calendar and chat. Add evidence only to this team's cards.{% endcomment %}
{% assign issues = "https://github.com/samanviy17-crypto/team-portfolio/issues/" %}
{% assign frontend = "https://github.com/samanviy17-crypto/pnec-frontend-review" %}
{% capture team_cards %}{% include projects/capstone/capstone-team-chat.html calendar_first=true %}{% endcapture %}
{% assign live_calendar = '<div data-team-calendar role="status"></div>' %}
{% capture calendar_with_log %}
  {{ live_calendar }}
  <h3>Spring 2027 · Pacific time</h3>
  <ul>
    <li><time datetime="2027-01-12">January 12</time> · All five members complete Easy API Homework and link their results.</li>
    <li><time datetime="2027-02-23">February 23</time> · Night at the Museum. Rehearse the household walkthrough with sample data.</li>
    <li>Before <time datetime="2027-04-30">April 30</time> · Each student uploads their CPT and checks submission status. Target April 23 for review.</li>
  </ul>
  <p><a href="{{ issues }}68">January priorities and proposed assignments</a> · Instructor and customer meeting dates pending.</p>
  <h3>Fall 2026 milestones · Pacific time</h3>
  <ul>
    <li><strong>Oct 20 · Sprint 3.</strong> Samanvi linked the team’s API tests and individual assignments in the <a href="{{ issues }}44">Phase 1 checklist</a>. Teacher review was still open.</li>
    <li><strong>Oct 26 · PNEC feedback.</strong> Joan posted <a href="{{ issues }}45">board meeting notes</a> with ideas for improving preparedness information.</li>
    <li><strong>Nov 17 · Redesign.</strong> Joan proposed <a href="{{ issues }}50">grouped navigation and theme settings under Profile</a>.</li>
    <li><strong>Nov 19–29 · Released.</strong> The team updated the homepage and added bilingual speech. Samanvi checked playback and VoiceOver for the <a href="{{ issues }}54">release</a> and merged the <a href="{{ frontend }}/pull/6">missing-voice warning fix</a>.</li>
    <li><strong>Dec 1–3 · Mentor review prep.</strong> Samanvi drafted a <a href="{{ issues }}55">demo agenda for Mr. Mortensen and Terri</a> and documented the <a href="{{ issues }}57">design</a> and <a href="{{ issues }}58">CPT review</a>.</li>
    <li><strong>Dec 6 · Development and review.</strong> Samanvi added <a href="{{ frontend }}/commit/c5cfd07d">calendar regression checks</a>. The <a href="{{ frontend }}/pull/8">layout</a> and <a href="{{ frontend }}/pull/9">events and weekly tips</a> pull requests were later merged.</li>
    <li><strong>Dec 6 · CPT planning.</strong> Samanvi opened one issue per teammate. All five plans are in the <a href="https://github.com/users/samanviy17-crypto/projects/1">Kanban backlog</a>.</li>
    <li><strong>Dec 14 · Testing.</strong> The team reported <a href="{{ issues }}59">76 requirements verified locally and 43 pending</a>. See the December release below for subsequent checks.</li>
  </ul>
  <p><strong>Next · Date pending.</strong> The team plans to show the navigation to Terri and review the design with Mr. Mortensen. No demo date or release deadline is confirmed.</p>
{% endcapture %}
{% assign roles_heading = '<h2 id="team-roles-title">Project leadership</h2>' %}
{% capture roles_with_work %}
  {{ roles_heading }}
  <h3>January review leads and individual CPT plans</h3>
  <ul>
    <li><strong>Samanvi Yachareni</strong> organized the <a href="{{ issues }}44">sprint checklist</a>, prepared the <a href="{{ issues }}55">stakeholder walkthrough</a> and checked accessibility before <a href="{{ issues }}54">approving the frontend release</a>. The planned <a href="{{ issues }}60">CPT</a> would identify preparedness gaps and suggest next steps.</li>
    <li><strong>Joan Kim</strong> shared <a href="{{ issues }}45">PNEC feedback</a> and proposed the <a href="{{ issues }}50">navigation redesign</a>. The planned <a href="{{ issues }}61">CPT</a> would check volunteer eligibility and available shift slots.</li>
    <li><strong>Ainsley Albert</strong> is listed for proposed work on <a href="{{ issues }}33">hazard filtering</a> and <a href="{{ issues }}34">check-in permissions</a>. The planned <a href="{{ issues }}62">CPT</a> would use account roles to control access to hazard reports.</li>
    <li><strong>Isha Chaturvedi</strong> owns the <a href="{{ issues }}63">events calendar and event selection plan</a>. Check that clearing saved events removes the selection.</li>
    <li><strong>Mateo Durand</strong> owns the <a href="{{ issues }}64">Google Docs export plan</a>. Verify that the copied text matches the selected events.</li>
  </ul>
{% endcapture %}
{{ team_cards | replace_first: live_calendar, calendar_with_log | replace_first: roles_heading, roles_with_work }}

 {% assign pnec_data = site.data.projects.capstone.pnec_capstone %}

  <section class="ocs__card" aria-labelledby="pnec-story">
    <p class="ocs__badge">Our Community · Emergency Preparedness</p>
    <h2 id="pnec-story">The Story of PNEC</h2>
    <p class="ocs__lead">Neighbors helping neighbors prepare for the unexpected.</p>

    <p>Founded in 2011, Poway Neighborhood Emergency Corps (PNEC) is an all-volunteer nonprofit dedicated to helping Poway residents prepare for emergencies and support one another.</p>

    <div class="ocs__grid ocs__grid--col2">
      <div class="ocs__visual">
        <h3>What PNEC Does</h3>
        <ul>
          <li>Educates residents about wildfires, earthquakes, and other hazards.</li>
          <li>Shares emergency planning tips and preparedness resources.</li>
          <li>Connects neighbors through community outreach.</li>
        </ul>
      </div>
      <div class="ocs__visual">
        <h3>Why It Matters</h3>
        <ul>
          <li>Helps families prepare before disasters happen.</li>
          <li>Encourages neighbors to look out for one another.</li>
          <li>Builds a more informed and resilient community.</li>
        </ul>
      </div>
    </div>

    <p>PNEC's mission is simple: help Poway become a community where residents are prepared, informed, and ready to help their neighbors.</p>

    <div class="ocs__links">
      <a class="ocs__btn accent fill" href="https://powaynec.com/" target="_blank" rel="noopener noreferrer">Visit Official PNEC Website ↗</a>
    </div>
  </section>

{% assign pnec_data = site.data.projects.capstone.pnec_capstone %}


  <div class="ocs__stack ocs__stack--wide">
  <header class="ocs__card">
    <p class="ocs__badge">CSP 2026–2027 · Community capstone</p>
    <h2>Prepared neighbors. A stronger Poway.</h2>
    <p class="ocs__lead">Samanvi, Joan, Isha, Mateo and Ainsley are continuing the previous PNEC team's project. Our goal is for a family to identify one missing supply, find a useful event and share it with a neighbor. Volunteers should be able to maintain that information without developer help.</p>
    <nav class="ocs__links" aria-label="PNEC project sections">
      <a class="ocs__btn accent fill" href="#team-kanban-board">Team Kanban Board</a>
      <a class="ocs__btn accent fill" href="#proposed-improvements">Nine proposed improvements</a>
      <a class="ocs__btn accent fill" href="#team-and-review">Meet the team</a>
      <a class="ocs__btn accent fill" href="#delivery-lifecycle">GitHub lifecycle</a>
    </nav>

  </header>
  <section class="ocs__card" aria-labelledby="pnec-release">
    <h2 id="pnec-release">December 18 release · Five live tools</h2>
    <p><a href="{{ issues }}65">Terri’s feedback</a> highlighted simpler navigation, language access and staff control of updates. The December 17 release added events and weekly content. The next day, <a href="{{ frontend }}/pull/10">frontend PR 10</a> added five tools to the <a href="https://powaynec.opencodingsociety.com/">live site</a>.</p>
    <p><a href="{{ issues }}67">Release log and screenshot source</a> · <a href="{{ frontend }}/actions/runs/50346436003">Deployment run</a> · <a href="https://github.com/samanviy17-crypto/pnec-backend-review/pull/3">December 17 API</a></p>
    <p>Codex wrote these reference implementations. Students own the proposals and must demonstrate their own work separately. Expand each example for a screenshot from an isolated test with synthetic data. Some live actions require sign-in.</p>
    <h3><a href="https://powaynec.opencodingsociety.com/pages/checklist.html#household-actions">Preparedness Gap Analyzer</a></h3>
    <p>Ranks next steps using saved checklist items and temporary household answers. <a href="https://github.com/samanviy17-crypto/pnec-frontend-review/blob/815f0b259d8cdc1a88ddb91c784fceddb50ff25c/assets/js/cpt/planner.js">View Preparedness Gap Analyzer code</a></p>
    <details><summary>Preparedness Gap Analyzer screenshot</summary>
      <a href="{{ '/images/projects/capstone/capstone/pnec/plan.png' | relative_url }}"><img loading="lazy" src="{{ '/images/projects/capstone/capstone/pnec/plan.png' | relative_url }}" alt="Prioritized household actions after a checklist update"></a>
    </details>
    <h3><a href="https://powaynec.opencodingsociety.com/pages/volunteer.html">Volunteer Eligibility and Capacity</a></h3>
    <p>Explains eligibility and remaining slots. The server decides whether a reservation succeeds. <a href="https://github.com/samanviy17-crypto/pnec-frontend-review/blob/815f0b259d8cdc1a88ddb91c784fceddb50ff25c/assets/js/cpt/shifts.js">View Volunteer Eligibility and Capacity code</a></p>
    <details><summary>Volunteer Eligibility and Capacity screenshot</summary>
      <a href="{{ '/images/projects/capstone/capstone/pnec/shift.png' | relative_url }}"><img loading="lazy" src="{{ '/images/projects/capstone/capstone/pnec/shift.png' | relative_url }}" alt="Shift availability and signup decision"></a>
    </details>
    <h3><a href="https://powaynec.opencodingsociety.com/pages/checklist.html#hazard-reporting">Hazard Reporting and Filtering</a></h3>
    <p>Residents can report hazards. Filters narrow the reports their role permits them to see. <a href="https://github.com/samanviy17-crypto/pnec-frontend-review/blob/815f0b259d8cdc1a88ddb91c784fceddb50ff25c/assets/js/cpt/hazards.js">View Hazard Reporting and Filtering code</a></p>
    <details><summary>Hazard Reporting and Filtering screenshot</summary>
      <a href="{{ '/images/projects/capstone/capstone/pnec/hazard.png' | relative_url }}"><img loading="lazy" src="{{ '/images/projects/capstone/capstone/pnec/hazard.png' | relative_url }}" alt="Filtered report list for an authorized account"></a>
    </details>
    <h3><a href="https://powaynec.opencodingsociety.com/pages/community-events-and-activities.html#event-picks">Calendar and Saved Events</a></h3>
    <p>Browse by month and keep up to 20 public event IDs on this device. <a href="https://github.com/samanviy17-crypto/pnec-frontend-review/blob/815f0b259d8cdc1a88ddb91c784fceddb50ff25c/assets/js/cpt/picks.js">View Calendar and Saved Events code</a></p>
    <details><summary>Calendar and Saved Events screenshot</summary>
      <a href="{{ '/images/projects/capstone/capstone/pnec/selected.png' | relative_url }}"><img loading="lazy" src="{{ '/images/projects/capstone/capstone/pnec/selected.png' | relative_url }}" alt="An event saved to the device shortlist"></a>
    </details>
    <h3><a href="https://powaynec.opencodingsociety.com/pages/community-events-and-activities.html#event-picks">Document and Flyer Export</a></h3>
    <p>Copy event text into a document or download a PNG flyer. Direct Google Docs creation remains outside this release. <a href="https://github.com/samanviy17-crypto/pnec-frontend-review/blob/815f0b259d8cdc1a88ddb91c784fceddb50ff25c/assets/js/cpt/export.js">View Document and Flyer Export code</a></p>
    <details><summary>Document and Flyer Export screenshot</summary>
      <a href="{{ '/images/projects/capstone/capstone/pnec/flyer.png' | relative_url }}"><img loading="lazy" src="{{ '/images/projects/capstone/capstone/pnec/flyer.png' | relative_url }}" alt="Printable flyer preview for selected events"></a>
    </details>
    <h3>How the tools connect</h3>
    <figure><figcaption>Resident journey</figcaption><p>Household checklist → missing supplies → local workshop → saved event → shared flyer</p></figure>
    <figure><figcaption>Data flow</figcaption><p>Jekyll and JavaScript ↔ Flask API on AWS ↔ PNEC database</p><p>Public event IDs → browser storage → local export</p></figure>
    <h3>January review</h3>
    <p>The <a href="{{ issues }}59">December tracker</a> recorded 78 of 119 checks complete. Ask Terri and Toby to try an uncoached mobile walkthrough, review translations and voice playback, and confirm who may edit weekly tips. Customer acceptance is pending.</p>
    <p>Follow the <a href="{{ '/capstone/ocs-in-a-kit/business-path/' | relative_url }}">Business Path</a>. Discover where residents get stuck, model staff permissions, develop the highest priority fix and rehearse the transition with a named maintainer. Review issues with PNEC every four weeks and check in with Mr. Mortensen every two weeks.</p>
  </section>

  
 <section class="ocs__card">
  <p class="ocs__badge">CSP 2026–2027 · Group Milestones</p>
  <h2>Goals That We Plan on Accomplishing</h2>
  <p class="ocs__lead">
    After meeting with the board, we received new recommendations for our website.
    These priorities guide our next customer review.
  </p>

  <div class="ocs__grid ocs__grid--col2">
  
    <div class="ocs__visual">
      <h3>Reliable Information & Content Accuracy</h3>
      <p>Ensure Risk Watch provides accurate information from reliable sources and review existing website content for accuracy and relevance.</p>
    </div>

    <div class="ocs__visual">
      <h3>Family Preparedness & Education</h3>
      <p>Provide family preparedness resources, an interactive quiz, and weekly preparedness tips.</p>
    </div>

    <div class="ocs__visual">
      <h3>Accessibility & Inclusivity</h3>
      <p>Include multilingual support and screen reader accessibility to ensure all families can use the website.</p>
    </div>

    <div class="ocs__visual">
      <h3>Community Engagement</h3>
      <p>Promote community outreach and engagement to connect with families and share preparedness information.</p>
    </div>
  </div>
</section>
  


  <section class="ocs__card" aria-labelledby="team-kanban-board">
    <p class="ocs__badge">Plan · Track · Review</p>
    <h2 id="team-kanban-board">Team Kanban Board</h2>
    <p>Follow our team's actual issues, assignments, and progress on GitHub.</p>
    {% if pnec_data.Board %}
    {% include ocs_kanban_board.html url=pnec_data.Board.url filter=pnec_data.Board.filter title=pnec_data.Board.title issue_metadata=pnec_data.Board.issue_metadata %}
    {% endif %}
    <div class="ocs__links">
      <a class="ocs__btn small pill" href="{{ pnec_data.Board.project_url | escape }}" target="_blank" rel="noopener noreferrer">Open personal GitHub Project ↗</a>
      <a href="https://github.com/samanviy17-crypto/team-portfolio" target="_blank" rel="noopener noreferrer">Browse the team repository</a>
    </div>
    <p class="ocs__text">Cards load from our public repository issues. Stage labels determine columns first; otherwise, closed issues appear in Done, assigned open issues in In progress, and other open issues in To do. These columns are derived from issue data and may differ from our personal GitHub Project.</p>
    <p class="ocs__text">Filter by an issue's first assignee; each card lists all assignees. The shared board reuses cached data for 10 minutes and checks GitHub again on a later page load. Pull requests and issues closed as not planned are omitted. Issue closure alone does not establish stakeholder acceptance.</p>
    <p class="ocs__text">When present, Priority and Estimate labels show our proposed team priority and Fibonacci-hour effort estimate, not logged hours or Product Owner approval. One assignee coordinates each issue; individual academic contributions remain each student's responsibility.</p>
  </section>

  <section class="ocs__card" aria-labelledby="about-pnec">
    <h2 id="about-pnec">About PNEC</h2>
    <p>Poway Neighborhood Emergency Corps (PNEC) helps Poway residents prepare for emergencies by sharing preparedness information, coordinating with the city and first-response agencies, organizing preparedness activities, and encouraging neighbors to help one another. Our capstone improves the existing PNEC website to make this preparedness information easier to find and use.</p>
    <a href="https://powaynec.com/" target="_blank" rel="noopener noreferrer">Visit the official PNEC website ↗</a>
  </section>

  <section class="ocs__card" aria-labelledby="project-overview">
    <p class="ocs__badge">Project overview</p>
    <h2 id="project-overview">Why we chose PNEC</h2>
    <p>We chose PNEC to help our community prepare for emergencies. Our team identified wildfires, high temperatures, and earthquakes as reasons to make preparedness information and planning easier to access. The project combines community impact with opportunities to build useful technical skills.</p>
    <div class="ocs__grid ocs__grid--col2">
      <div class="ocs__visual">
        <h3>Project direction</h3>
        <p>Extend the existing information platform with personalized household planning, preparedness learning, volunteer coordination, and community feedback. These features are proposed work for our team.</p>
        <a href="https://github.com/samanviy17-crypto/team-portfolio/issues/3" target="_blank" rel="noopener noreferrer">Read the Team Feature Plan ↗</a>
      </div>
      <div class="ocs__visual">
        <h3>Community participation</h3>
        <p>Our proposed direction connects preparedness information with saved plans, learning activities, volunteer tasks, and feedback from residents.</p>
        <a href="https://pnec.opencodingsociety.com" target="_blank" rel="noopener noreferrer">Visit the existing project site ↗</a>
      </div>
    </div>
  </section>

  <section class="ocs__card" aria-labelledby="inherited-foundation">
    <p class="ocs__badge">Inherited project and opportunities</p>
    <h2 id="inherited-foundation">Build on the existing foundation</h2>
    <p>The previous team's handoff describes Risk Watch, the Helper Bot, a neighborhood map, member accounts, and a browser-based site editor. We will review these inherited features before extending them.</p>
    <ul class="ocs__entity-list" aria-label="Inherited features">
      <li>Risk Watch</li><li>Helper Bot</li><li>Neighborhood map</li><li>Member accounts</li><li>Browser-based site editor</li>
    </ul>
    <div class="ocs__links">
      <a href="{{ '/capstone/powaynec/' | relative_url }}">Previous Team's Handoff</a>
      <a href="https://github.com/whitelunarium/Beasts_FrontEnd" target="_blank" rel="noopener noreferrer">Inherited Frontend ↗</a>
      <a href="https://github.com/whitelunarium/Beasts_Flask" target="_blank" rel="noopener noreferrer">Inherited Backend ↗</a>
    </div>
  </section>

  <section class="ocs__card" aria-labelledby="proposed-improvements">
    <p class="ocs__badge">Proposed features and acceptance checks</p>
    <h2 id="proposed-improvements">Nine ways to support our community</h2>
    <p>Original backlog from the fall. Some items now overlap the December release. Use these broader checks to review the remaining work.</p>
    <div class="ocs__grid ocs__grid--col2">
    <section class="ocs__visual" aria-labelledby="pnec-feature-1">
      <span class="ocs__badge">Proposed improvement 01</span>
      <h3 id="pnec-feature-1">Family / household preparedness checklist tracker</h3>
      <p>Save a personalized checklist to each resident account for a 72-hour kit, evacuation plan, and meeting point. Show household progress and remaining tasks alongside the existing preparedness information.</p>
      <div class="ocs__callout"><p><strong>Proposed acceptance check:</strong> Completed tasks remain saved after signing in again, progress updates correctly, and each household sees only its own checklist.</p></div>
    </section>
    <section class="ocs__visual" aria-labelledby="pnec-feature-2">
      <span class="ocs__badge">Proposed improvement 02</span>
      <h3 id="pnec-feature-2">Interactive preparedness quiz</h3>
      <p>Ask residents 8–10 questions about their emergency kit, evacuation route, and other preparedness steps. Show a preparedness score and the top actions suggested by their answers.</p>
      <div class="ocs__callout"><p><strong>Proposed acceptance check:</strong> All questions can be answered with a keyboard, the same answers produce the same score, and recommendations match the gaps identified. The score describes quiz responses, not a guarantee of safety.</p></div>
    </section>
    <section class="ocs__visual" aria-labelledby="pnec-feature-3">
      <span class="ocs__badge">Proposed improvement 03</span>
      <h3 id="pnec-feature-3">Volunteer shift / task board</h3>
      <p>Let coordinators post door-to-door check-ins, supply drives, and CERT training sessions. Residents and volunteers can claim available slots.</p>
      <div class="ocs__callout"><p><strong>Proposed acceptance check:</strong> A volunteer can sign up or cancel, the remaining capacity stays accurate, and filled slots cannot be overbooked.</p></div>
    </section>
    <section class="ocs__visual" aria-labelledby="pnec-feature-4">
      <span class="ocs__badge">Proposed improvement 04</span>
      <h3 id="pnec-feature-4">Post-disaster check-in / well-being board</h3>
      <p>Let residents mark themselves as safe or needing help by neighborhood, with their update visible to their coordinator.</p>
      <div class="ocs__callout"><p><strong>Proposed acceptance check:</strong> A resident can update their status and timestamp, and only authorized coordinators can view their neighborhood’s reports. The page clearly explains that a check-in does not contact emergency services.</p></div>
    </section>
    <section class="ocs__visual" aria-labelledby="pnec-feature-5">
      <span class="ocs__badge">Proposed improvement 05</span>
      <h3 id="pnec-feature-5">Multilingual support</h3>
      <p>Offer key pages such as Risk Watch, evacuation information, and the Helper Bot in Spanish and additional languages selected with PNEC. Explore translation support with review of critical information.</p>
      <div class="ocs__callout"><p><strong>Proposed acceptance check:</strong> A language selector opens the corresponding content, missing translations are clearly identified, and critical preparedness wording is reviewed before publication.</p></div>
    </section>
    <section class="ocs__visual" aria-labelledby="pnec-feature-6">
      <span class="ocs__badge">Proposed improvement 06</span>
      <h3 id="pnec-feature-6">Donation / supply drive goal tracker</h3>
      <p>List current needs such as flashlights, water, and first-aid kits, with a running progress tracker so residents and local businesses can see how to contribute.</p>
      <div class="ocs__callout"><p><strong>Proposed acceptance check:</strong> Each drive shows its item, goal, and recorded progress. Authorized volunteers can update totals, and pledges are distinguished from supplies received.</p></div>
    </section>
    <section class="ocs__visual" aria-labelledby="pnec-feature-7">
      <span class="ocs__badge">Proposed improvement 07</span>
      <h3 id="pnec-feature-7">Report a hazard</h3>
      <p>Provide a resident form for reporting a downed tree, blocked evacuation route, or broken fire hydrant. Route the report to the relevant coordinator or admin dashboard.</p>
      <div class="ocs__callout"><p><strong>Proposed acceptance check:</strong> Required location and description fields are validated, submitted reports appear for the authorized coordinator, and the form distinguishes community reports from urgent emergency requests.</p></div>
    </section>
    <section class="ocs__visual" aria-labelledby="pnec-feature-8">
      <span class="ocs__badge">Proposed improvement 08</span>
      <h3 id="pnec-feature-8">Community-driven FAQ feedback</h3>
      <p>Add a “Was this helpful?” option and a way to submit questions that stump the Helper Bot. Volunteers can review gaps and improve the knowledge base.</p>
      <div class="ocs__callout"><p><strong>Proposed acceptance check:</strong> Feedback is saved, unanswered questions appear in a volunteer review queue, and reviewed FAQ changes can be tracked.</p></div>
    </section>
    <section class="ocs__visual" aria-labelledby="pnec-feature-9">
      <span class="ocs__badge">Proposed improvement 09</span>
      <h3 id="pnec-feature-9">Weekly tips and tricks</h3>
      <p>Publish weekly preparedness tips and volunteer or learning events. Adapt the topics to current community threats, such as flood preparedness during flooding.</p>
      <div class="ocs__callout"><p><strong>Proposed acceptance check:</strong> Each update shows a publication date, relevant sources, and upcoming event details. Authorized volunteers can review and update time-sensitive content.</p></div>
    </section>
    </div>
  </section>

  <section class="ocs__card" aria-labelledby="team-and-review">
    <p class="ocs__badge">Teammates / Collaborators</p>
    <h2 id="team-and-review">Our team and review process</h2>
    <div class="ocs__grid ocs__grid--col2">
      <div class="ocs__visual"><h3>Joan Kim</h3><p>Scrum Master / Developer</p></div>
      <div class="ocs__visual"><h3>Ainsley Albert</h3><p>Technologist / Developer 1</p></div>
      <div class="ocs__visual"><h3>Samanvi Yachareni</h3><p>Product Owner / Developer</p></div>
      <div class="ocs__visual"><h3>Isha Chaturvedi</h3><p>Technologist / Developer 3</p></div>
      <div class="ocs__visual"><h3>Mateo Durand</h3><p>Technologist / Developer 4</p></div>
    </div>
    <h3>Iteration process</h3>
    <ol>
<li><h3>1 · Investigate and scope</h3><p>Review the inherited repositories and handoff, reproduce a user problem, and discuss priorities with PNEC. Record the selected scope, owner, and acceptance checks in an issue.</p></li>
<li><h3>2 · Build and test</h3><p>Implement one agreed improvement in a small branch. Test the main workflow, failure cases, keyboard navigation, and phone layouts. Keep screenshots and results with the issue.</p></li>
<li><h3>3 · Review and revise</h3><p>Open a focused PR with the problem, changes, and actual test results. Have a teammate review it, address feedback, and record the next iteration before the class review.</p></li>
    </ol>
  </section>

  <section class="ocs__card" aria-labelledby="delivery-lifecycle">
    <p class="ocs__badge">GitHub issues · Evidence · Review</p>
    <h2 id="delivery-lifecycle">Our five-stage Kanban lifecycle</h2>
    <p>Samanvi is the student Product Owner and Joan is the Scrum Master. The team works with Mr. Mortensen and PNEC on priorities and review. These are the required stage criteria, not claims that our cards have already passed them. The 20 proposals in the <a href="https://github.com/samanviy17-crypto/team-portfolio/issues/42">Product Backlog #42</a> await review.</p>
    <p class="ocs__callout">October 21 board audit: the current columns are Backlog, Todo, In Progress, Testing and Done. Renaming Testing to In Review requires teacher approval. Issues <a href="https://github.com/samanviy17-crypto/team-portfolio/issues/31">#31</a>–<a href="https://github.com/samanviy17-crypto/team-portfolio/issues/34">#34</a> still need scope, priority and owner decisions; Done issues <a href="https://github.com/samanviy17-crypto/team-portfolio/issues/1">#1</a> and <a href="https://github.com/samanviy17-crypto/team-portfolio/issues/5">#5</a>–<a href="https://github.com/samanviy17-crypto/team-portfolio/issues/9">#9</a> lack confirmed acceptance evidence in the reviewed records. These gaps remain pending; no board statuses or assignments were changed.</p>
    <div class="ocs__grid ocs__grid--col2">
      <section class="ocs__visual"><h3>1 · Parking Lot (Backlog)</h3>
        <ul><li>Hold a success meeting with the teacher, Product Owner, mentors or community stakeholders.</li><li>Use empathy research, interviews or surveys to understand user needs and a point of view (POV).</li><li>Explore solutions with “How might we?” (HMW).</li><li>Define a proposed design and acceptance criteria before committing resources.</li></ul>
        <p><strong>Exit:</strong> An understood, actionable solution ready for prioritization.</p>
      </section>
      <section class="ocs__visual"><h3>2 · To Do</h3>
        <ul><li>Agree on weighted priority with the Product Owner.</li><li>Confirm one accountable owner and the authorized scope.</li></ul>
        <p><strong>Exit:</strong> Prioritized, owned and ready to start.</p>
      </section>
      <section class="ocs__visual"><h3>3 · In Progress</h3>
        <ul><li>Implement an authorized prototype in code.</li><li>Complete unit tests and retain actual results.</li><li>Create and link a focused pull request.</li></ul>
        <p><strong>Exit:</strong> Development evidence is complete.</p>
      </section>
      <section class="ocs__visual"><h3>4 · In Review</h3>
        <ul><li>Deploy to an appropriate, approved testing or review environment.</li><li>Run system tests and present the outcome to reviewers.</li><li>Obtain acceptance from the authorized reviewer.</li></ul>
        <p><strong>Exit:</strong> The solution satisfies its acceptance criteria.</p>
      </section>
      <section class="ocs__visual"><h3>5 · Done</h3>
        <ul><li>Deliver the accepted outcome.</li><li>Retain evidence in the GitHub issue.</li><li>Link key commits and pull request history.</li></ul>
        <p><strong>Exit:</strong> Accepted delivery and its evidence are retained. Proposed or incomplete work is not Done.</p>
      </section>
    </div>
    <h3>Choose the right issue format</h3>
    <div class="ocs__grid ocs__grid--col2">
      <div class="ocs__visual"><h3>Quick Issue</h3><p>Use for a small bug, revision, non-invasive prototype or minor improvement. Record the applicable problem, task, owner, acceptance checks, commits, PR and tests.</p><p>It may start in To Do or In Progress when understood and appropriately authorized. It does not bypass approval for our proposed backlog.</p></div>
      <div class="ocs__visual"><h3>Formal Issue</h3><p>Use for research, new features and substantial changes. Include user needs, stakeholder evidence, POV/HMW, alternatives, design, acceptance criteria, priority and owner.</p><p>Then link implementation tasks, unit/system tests, commits, PRs, presentation, review and final acceptance. Missing evidence stays pending.</p></div>
    </div>
    <p class="ocs__callout">Use the existing issue when updating a feature. Link the review and test results before changing its status.</p>
  </section>

  <section class="ocs__card" aria-labelledby="real-project-evidence">
    <h2 id="real-project-evidence">Connect the lifecycle to real PNEC work</h2>
    <div class="ocs__grid ocs__grid--col2">
      <div class="ocs__visual"><h3>Planning and research</h3><ul><li><a href="https://github.com/samanviy17-crypto/team-portfolio/issues/42">#42 · Product Backlog and API research</a>: 20 proposed scopes; Product Owner approval and priorities remain pending.</li><li><a href="https://github.com/samanviy17-crypto/team-portfolio/issues/14">#14 · Official weather alerts</a>: open proposal with research, dependencies and acceptance criteria; not an approved live integration.</li></ul></div>
      <div class="ocs__visual"><h3>Implementation and testing evidence</h3><ul><li><a href="https://github.com/samanviy17-crypto/team-portfolio/issues/8">#8 · Authentication and recovery</a>: closed issue describing local implementation and tests; production is unverified.</li><li><a href="https://github.com/samanviy17-crypto/team-portfolio/issues/11">#11 · Authentication testing</a> and <a href="https://github.com/samanviy17-crypto/team-portfolio/issues/10">#10 · Reliability tests</a>: closed historical issues; closure does not prove deployment or Product Owner acceptance.</li><li><a href="https://github.com/samanviy17-crypto/team-portfolio/issues/25">#25 · Coordination acceptance testing</a>: open proposed testing scope, awaiting approval.</li></ul></div>
    </div>
    <p>Review the <a href="https://github.com/samanviy17-crypto/team-portfolio/issues/43">API and full-stack evidence #43</a> and <a href="https://github.com/samanviy17-crypto/team-portfolio/issues/44">Phase 1 assignment hub #44</a>. Issue states were inspected on October 21, 2026; they may change. Existing status inconsistencies are preserved rather than silently corrected.</p>
    <p>Working accounts, saved preparedness data and owner analytics belong to the PNEC frontend and Flask database. This capstone page is informational. Local verification does not establish public API availability, production persistence or accepted delivery; route any production API failures to the EC2 administrator.</p>
  </section>

  <section class="ocs__card" aria-labelledby="microblog-updates">
    <h2 id="microblog-updates">Keep project updates in the existing Microblog</h2>
    <p>Use the page's Microblog button to open the existing OCS panel. Keep meeting notes, issue links, stakeholder feedback and short progress updates together. Clearly distinguish plans, local tests, reviewer decisions and accepted outcomes.</p>
    <ul><li>Link the relevant issue and describe the next step.</li><li>Record decisions with the reviewer and date; do not invent approval.</li><li>Never post passwords, tokens, resident records or sensitive household information.</li></ul>
    <p class="ocs__callout">The OCS Microblog uses the course site's services and accounts, separate from PNEC accounts. The panel is reused, not duplicated. Posting and persistence require those services and authorization; they have not been verified against production in this update.</p>
  </section>

  <section class="ocs__card" aria-labelledby="next-iteration">
    <h2 id="next-iteration">Evidence for the next iteration</h2>
    <p>Record customer decisions, reproducible tests and each contributor’s work separately on the linked issues.</p>
    <p>The <a href="https://github.com/samanviy17-crypto/team-portfolio/issues/3" target="_blank" rel="noopener noreferrer">team feature plan</a> and Kanban board provide the next steps for review.</p>
    <p class="ocs__callout">Built with standard OCS components and shared Sass. Explore the <a href="https://github.com/samanviy17-crypto/pages/tree/main/_sass/open-coding/elements/buttons">OCS button styles</a> and <a href="https://github.com/samanviy17-crypto/pages/tree/main/_sass/open-coding/elements/grids">OCS grid styles</a>.</p>
  </section>
</div>
