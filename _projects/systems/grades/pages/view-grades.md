---
layout: opencsplus
active_tab: grades
sidebar: grades_sidebar
sidebar_project: grades
opencsplus: true
title: Viewing Grades
permalink: /student/view-grades
comments: false
---

<!-- markdownlint-capture -->
<!-- markdownlint-disable MD033 -->

<div class="ocs__view-grades-page">
  <div class="ocs__card ocs__view-grades-card">
    <h2 class="ocs__section-title ocs__view-grades-title">Your Grades</h2>
    <div id="gradesControls" class="ocs__links ocs__view-grades-controls" hidden>
      <input class="ocs__input" type="search" placeholder="Search assignment or feedback"
        aria-label="Search assignment or feedback" autocomplete="off" data-grades-search>
      <select class="ocs__input" aria-label="Status" data-grades-status>
        <option value="">Any status</option>
        <option>Graded</option>
        <option>Late</option>
        <option>Pending Review</option>
      </select>
      <button type="button" class="ocs__btn medium" data-grades-download>Download CSV</button>
      <small role="status" data-grades-count></small>
    </div>
    <div class="ocs__table-wrap">
      <table id="gradesTable" class="ocs__table">
        <thead>
          <tr>
            <th>Assignment</th>
            <th>Grade</th>
            <th>Feedback</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody id="gradesTableBody">
          <!-- Grade rows will be dynamically added here -->
        </tbody>
      </table>
    </div>
  </div>
</div>

<style>
  .status-badge {
    display: inline-block;
    padding: 3px 10px;
    border-radius: 20px;
    font-size: 0.72rem;
    font-weight: 600;
    text-transform: uppercase;
  }
  .status-graded  { background: rgb(30,64,175);  color: rgb(219,234,254); }
  .status-late    { background: rgb(153,27,27);  color: rgb(254,226,226); }
  .status-pending { background: rgb(120,53,15);  color: rgb(254,243,199); }
</style>

<script type="module">
    import { javaURI, fetchOptions } from '{{site.baseurl}}/assets/js/api/config.js';
    import { bindGradesFilter } from '{{site.baseurl}}/assets/js/projects/grades/view-grades/grades-filter.js';

    const tableBody = document.getElementById('gradesTableBody');

    function statusBadge(submission) {
        if (submission.grade != null) return '<span class="status-badge status-graded">Graded</span>';
        if (submission.isLate)        return '<span class="status-badge status-late">Late</span>';
        return '<span class="status-badge status-pending">Pending Review</span>';
    }

    function escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = String(text);
        return div.innerHTML;
    }

    async function loadGrades() {
        try {
            // Step 1: get username from user-info endpoint
            const userInfoResp = await fetch(`${javaURI}/api/assignment-submission-view/user-info`, fetchOptions);
            if (!userInfoResp.ok) throw new Error(`Could not get user info: ${userInfoResp.status}`);
            const { username } = await userInfoResp.json();

            if (!username) throw new Error('Not logged in');

            // Step 2: resolve userId from username
            const personResp = await fetch(`${javaURI}/api/person/uid/${encodeURIComponent(username)}`, fetchOptions);
            if (!personResp.ok) throw new Error(`Could not resolve user: ${personResp.status}`);
            const person = await personResp.json();
            const userId = person.id;

            // Step 3: fetch submissions and assignment totals
            const [listResp, assignmentsResp] = await Promise.all([
              fetch(`${javaURI}/api/assignment-submission-view/list`, fetchOptions),
              fetch(`${javaURI}/api/assignments/debug`, fetchOptions)
            ]);
            if (!listResp.ok) throw new Error(`Could not get submissions: ${listResp.status}`);
            if (!assignmentsResp.ok) throw new Error(`Could not get assignments: ${assignmentsResp.status}`);
            const submissions = await listResp.json();
            const assignments = await assignmentsResp.json();
            const pointsByName = new Map(
              (Array.isArray(assignments) ? assignments : [])
                .filter(assignment => assignment.name && assignment.points != null)
                .map(assignment => [assignment.name, Number(assignment.points)])
            );

            // Step 4: keep only this user's submissions
            const mine = (Array.isArray(submissions) ? submissions : [])
                .filter(s => s.submitterId === userId);

            if (mine.length === 0) {
                tableBody.innerHTML = '<tr><td colspan="4" class="px-4 py-4 text-center text-gray-400">No submissions yet.</td></tr>';
                return;
            }

            // Step 5: render rows
            tableBody.innerHTML = '';
            mine.forEach(submission => {
              const assignmentPoints = pointsByName.get(submission.assignmentName);
                const gradeDisplay = submission.grade != null
                ? `<span style="font-weight:600;color:rgb(134,239,172);">${submission.grade}${assignmentPoints != null ? `/${assignmentPoints}` : ''}</span>`
                    : '<em style="color:#6b7280">—</em>';
                const feedbackDisplay = submission.feedback
                    ? escapeHtml(submission.feedback)
                    : '<em style="color:#6b7280">No feedback yet</em>';

                const row = document.createElement('tr');
                row.innerHTML = `
                    <td class="border border-neutral-600 px-4 py-2"><strong>${escapeHtml(submission.assignmentName || 'Unknown')}</strong></td>
                    <td class="border border-neutral-600 px-4 py-2">${gradeDisplay}</td>
                    <td class="border border-neutral-600 px-4 py-2">${feedbackDisplay}</td>
                    <td class="border border-neutral-600 px-4 py-2">${statusBadge(submission)}</td>
                `;
                tableBody.appendChild(row);
            });

            // Before the average row, which always covers every graded submission
            bindGradesFilter(document.getElementById('gradesControls'), [...tableBody.rows]);

            // Step 6: summarize graded submissions using their actual assignment totals
            const graded = mine
              .map(submission => ({ submission, points: pointsByName.get(submission.assignmentName) }))
              .filter(({ submission, points }) => submission.grade != null && points != null);
            if (graded.length > 0) {
              const earned = graded.reduce((sum, { submission }) => sum + Number(submission.grade), 0);
              const possible = graded.reduce((sum, { points }) => sum + points, 0);
                const avgRow = document.createElement('tr');
                avgRow.innerHTML = `
                    <td class="border border-neutral-600 px-4 py-2 font-bold">Average (${graded.length} graded)</td>
                <td class="border border-neutral-600 px-4 py-2 font-bold" style="color:rgb(134,239,172);">${earned.toFixed(2)}/${possible}</td>
                    <td class="border border-neutral-600 px-4 py-2" colspan="2"></td>
                `;
                tableBody.appendChild(avgRow);
            }

        } catch (error) {
            console.error('Error loading grades:', error);
            tableBody.innerHTML = '<tr><td colspan="4" class="px-4 py-4 text-center text-red-400">Failed to load grades. Please log in and try again.</td></tr>';
        }
    }

    window.onload = loadGrades;
</script>

<!-- markdownlint-restore -->
