---
layout: opencsplus
title: Submissions
permalink: /submissions
comments: false
active_tab: submissions
sidebar: grades_sidebar
sidebar_project: grades
opencsplus: true
---

<!-- markdownlint-capture -->
<!-- markdownlint-disable MD033 -->

{::nomarkdown}
<div class="ocs__submissions-page">
    <div class="ocs__stack ocs__stack--wide">
        <!-- sections, one shown at a time (see setupSections) -->
        <!-- shown until setupSections() knows the viewer's role, so no section flashes first -->
        <div id="submissions-page-loading" class="ocs__loading">
            <div class="ocs__spinner"></div>
            <p class="ocs__text">Loading...</p>
        </div>
        <div id="tab-content-container" class="ocs__tabs-panels">

            <!-- My Submissions tab content -->
            <div id="tab-content-my-submissions" data-section="my-submissions" class="tab-content hidden ocs__tabs-panel">
                <div id="my-submissions-loading" class="ocs__loading">
                    <div class="ocs__spinner"></div>
                    <p class="ocs__text">Loading submissions...</p>
                </div>
                <div id="my-submissions-container" class="ocs__table-wrap"></div>
            </div>

            {% include projects/grades/submissions/creator-dashboard.html %}

            {% include projects/grades/submissions/requirements.html %}

            <!-- All Submissions tab content (Admin only) -->
            <section id="tab-content-all-submissions" data-section="all-submissions" class="tab-content ocs__admin-submissions hidden">
                <header class="ocs__admin-submissions-header">
                    <div>
                        <p class="ocs__admin-submissions-eyebrow">Administrator workspace</p>
                        <h2>All Submissions</h2>
                        <p>Review submissions grouped by assignment. Only assignments with submissions are shown.</p>
                    </div>
                    <p id="admin-submissions-summary" class="ocs__admin-submissions-summary" aria-live="polite"></p>
                </header>

                <div class="ocs__admin-submissions-toolbar">
                    <div class="ocs__admin-submissions-filters" role="group" aria-label="Filter all submissions">
                        <label class="ocs__admin-submissions-filter">
                            <span>Assignment</span>
                            <select id="admin-filter-assignment" class="ocs__input">
                                <option value="">All assignments</option>
                            </select>
                        </label>
                        <label class="ocs__admin-submissions-filter">
                            <span>Student</span>
                            <input type="search" id="admin-filter-student" class="ocs__input" placeholder="Name or UID" autocomplete="off">
                        </label>
                        <label class="ocs__admin-submissions-filter">
                            <span>Status</span>
                            <select id="admin-filter-status" class="ocs__input">
                                <option value="">All statuses</option>
                                <option value="pending" selected>Pending review</option>
                                <option value="graded">Graded</option>
                                <option value="late">Late</option>
                            </select>
                        </label>
                        <label class="ocs__admin-submissions-filter">
                            <span>Quality</span>
                            <select id="admin-filter-quality" class="ocs__input">
                                <option value="">All quality scores</option>
                                <option value="5">5 - Exemplar</option>
                                <option value="4">4 - High quality</option>
                                <option value="3">3 - Moderate quality</option>
                                <option value="2">2 - Basic quality</option>
                                <option value="1">1 - Minimal quality</option>
                                <option value="none">Not scored yet</option>
                            </select>
                        </label>
                    </div>
<div class="ocs__admin-submissions-summary-actions">
                        <button type="button" id="admin-clear-filters" class="ocs__btn medium">Clear filters</button>
                        <button type="button" id="summarize-batch-btn" class="ocs__btn medium accent fill">Summarize all with AI</button>
                        <span id="summarize-batch-status" role="status"></span>
                        <button type="button" id="fix-grades-btn" class="ocs__btn medium" title="Re-grade submissions whose grade is above the assignment's points (e.g. 4/1 from the old scale)">Fix out-of-range grades</button>
                        <span id="fix-grades-status" role="status"></span>
                        <button type="button" id="admin-bulk-ai-regrade" class="ocs__btn medium"
                            title="Re-run AI grading on all eligible filtered submissions">Re-run AI grading</button>
                        <button type="button" id="admin-bulk-clear-manual" class="ocs__btn medium"
                            title="Remove manual instructor grades on filtered submissions so AI grading applies">Use AI grade</button>
                        <button type="button" id="admin-bulk-stop" class="ocs__btn medium alert-red fill" hidden>Stop</button>
                        <button type="button" id="admin-bulk-retry" class="ocs__btn medium" hidden>Retry failed</button>
                        <progress id="admin-bulk-progress" value="0" max="100" hidden></progress>
                        <span id="admin-bulk-status" role="status"></span>
                    </div>
                </div>

                <div id="all-submissions-loading" class="ocs__loading">
                    <div class="ocs__spinner"></div>
                    <p class="ocs__text">Loading submissions...</p>
                </div>
                <div id="all-submissions-container" class="ocs__admin-assignment-list"></div>
            </section>

        </div>
    </div>
</div>

<div id="submission-edit-modal" class="ocs__modal edit-modal hidden" aria-hidden="true">
    <div class="edit-modal-backdrop" data-close-edit-modal></div>
    <div class="ocs__modal-card edit-modal-panel" role="dialog" aria-modal="true" aria-labelledby="edit-modal-title">
        <div class="edit-modal-header">
            <div>
                <p class="edit-modal-kicker">Edit submission</p>
                <h3 id="edit-modal-title">Update your submission</h3>
                <p id="edit-modal-subtitle" class="edit-modal-subtitle"></p>
            </div>
            <button type="button" class="edit-modal-close" data-close-edit-modal aria-label="Close edit dialog">&times;</button>
        </div>

        <form id="submission-edit-form">
            <input type="hidden" id="edit-submission-id">
            <input type="hidden" id="edit-content-type">

            <div class="edit-modal-grid">
                <div class="edit-readonly-field">
                    <span class="edit-field-label">Assignment</span>
                    <div id="edit-assignment-name" class="edit-field-value"></div>
                </div>
                <div class="edit-readonly-field">
                    <span class="edit-field-label">Submission type</span>
                    <div id="edit-submission-type" class="edit-field-value"></div>
                </div>
            </div>

            <div id="edit-link-fields" class="edit-section">
                <label class="edit-field-label" for="edit-url">Submission URL</label>
                <input type="url" id="edit-url" class="edit-input ocs__input" placeholder="https://...">
            </div>

            <div id="edit-file-fields" class="edit-section hidden">
                <div class="edit-current-file" id="edit-current-file"></div>
                <label class="edit-field-label" for="edit-file">Replace file</label>
                <input type="file" id="edit-file" class="edit-input ocs__input">
            </div>

            <div class="edit-section">
                <label class="edit-field-label" for="edit-notes">Submission notes</label>
                <textarea id="edit-notes" class="edit-textarea ocs__input" rows="4" placeholder="Add or update the notes shown with the submission"></textarea>
            </div>

            <div class="edit-section">
                <label class="edit-field-label" for="edit-comment">Comment</label>
                <textarea id="edit-comment" class="edit-textarea ocs__input" rows="4" placeholder="Add or update the submission comment"></textarea>
            </div>

                <div id="edit-admin-fields" class="edit-section hidden">
                    <label class="edit-checkbox-row">
                        <input type="checkbox" id="edit-is-late">
                        <span>Mark as late</span>
                    </label>

                    <label class="edit-field-label" for="edit-grade">Grade</label>
                    <input type="number" id="edit-grade" class="edit-input ocs__input" min="0" step="0.01" placeholder="Points">

                    <label class="edit-field-label" for="edit-feedback">Feedback</label>
                    <textarea id="edit-feedback" class="edit-textarea ocs__input" rows="3" placeholder="Provide feedback for the student"></textarea>
                </div>

            <div id="edit-modal-status" class="edit-modal-status" aria-live="polite"></div>

            <div class="edit-modal-actions">
                <button type="button" class="edit-secondary-btn ocs__btn medium" data-close-edit-modal>Cancel</button>
                <button type="submit" class="edit-primary-btn ocs__btn medium accent fill">Save changes</button>
            </div>
            <p class="edit-modal-note">Changing the submitted work saves a new revision: the AI grades it again and any instructor grade is released, since it was for the previous version.</p>
        </form>
    </div>
</div>

<script type="module">
    import { javaURI, pythonURI, fetchOptions } from '{{ site.baseurl }}/assets/js/api/config.js';
    import { createCreatorDashboard } from '{{ site.baseurl }}/assets/js/projects/grades/submissions/creator-dashboard.js';
    import {
        aiRegradeCandidates, applyGradingState, canPetition, clearManualCandidates, clearManualGrade,
        filePetition, formatBatchSummary, gradePills, hasManualOverride, isFinal, parseGradeInput,
        readGradingResponse, requestAiRegrade, runBatchGradingAction, saveManualGrade, showGradingHistory
    } from '{{ site.baseurl }}/assets/js/projects/grades/submissions/grading.js';
    import { followSectionHash } from '{{ site.baseurl }}/assets/js/pages/viewer/section-navigation.js';

    const apiUrl = `${javaURI}/api/assignment-submission-view/list`;
    const userInfoUrl = `${javaURI}/api/assignment-submission-view/user-info`;
    const managedAssignmentsUrl = `${javaURI}/api/assignments/managed`;
    const managedSubmissionsUrl = `${javaURI}/api/assignment-submission-view/managed`;
    const summarizeUrl = `${pythonURI}/api/gemini/summarize-submissions`;
    const MAX_SUMMARY_BATCH_ITEMS = 10;
    // Sections only teachers and admins may open (setupSections).
    const TEACHER_SECTIONS = ['all-submissions', 'requirements'];

    let allSubmissions = [];
    let assignmentPointsById = new Map();
    let assignmentPointsByName = new Map();
    let createdAssignments = [];
    let managedSubmissions = [];
    let isAdmin = false;
    let currentUserId = null;
    let currentUsername = '';
    let activeEditSubmissionId = null;

    const creatorDashboard = createCreatorDashboard({
        managedAssignmentsUrl,
        managedSubmissionsUrl,
        javaURI,
        courseManifestUrl: '{{ site.baseurl }}/assets/data/assignment-course-manifest.json',
        fetchOptions,
        baseUrl: '{{ site.baseurl }}',
        renderContent,
        renderAiSummary,
        renderQualityScore,
        getStatusBadge,
        getFilterStatus,
        escapeHtml,
        primaryTopics: {{ site.data.projects.topics.topics_primary | jsonify }} || [],
        unitNames: {{ site.data.projects.topics.topics_units | jsonify }} || {},
        // Units come from lesson titles the way Topics reads them; without Topics there are no units.
        // Not a top-level await: that would hold this module past DOMContentLoaded, and init would never run.
        loadUnitOf: () => import('{{ site.baseurl }}/assets/js/projects/topics/model.js')
            .then((model) => model.unitOf, () => () => null),
        // Loaded on first use, so the dashboard still works if the lesson-feedback project isn't built.
        openLessonSummary: async (assignment) => {
            const { openLessonSummary } = await import('{{ site.baseurl }}/assets/js/projects/lesson-feedback/lesson-feedback-teacher.js');
            return openLessonSummary({ javaURI, fetchOptions, assignment });
        }
    });

    async function init() {
        try {
            await checkAdminStatus();
            setupSections();
            mountRequirementsSection();
            await Promise.all([loadSubmissions(), creatorDashboard.load(currentUsername, { isTeacher: isAdmin })]);
            setupFilters();
            setupEditModal();
            setupSummarizeButton();
            setupCellExpansion();
            hideLoadingSpinners();
        } catch (error) {
            console.error('Error initializing submissions:', error);
            showErrorMessage('Failed to initialize submissions dashboard');
        }
    }

    async function checkAdminStatus() {
        try {
            console.log('Checking admin status from:', userInfoUrl);
            const response = await fetch(userInfoUrl, fetchOptions);

            if (response.ok) {
                const userInfo = await response.json();
                isAdmin = userInfo.isAdmin;
                currentUsername = userInfo.username || '';
                console.log('User is admin:', isAdmin);

                if (currentUsername) {
                    try {
                        const personResponse = await fetch(`${javaURI}/api/person/uid/${encodeURIComponent(currentUsername)}`, fetchOptions);
                        if (personResponse.ok) {
                            const person = await personResponse.json();
                            currentUserId = person.id;
                        } else {
                            console.warn('Could not resolve current user id, status:', personResponse.status);
                        }
                    } catch (personError) {
                        console.error('Error resolving current user id:', personError);
                    }
                }
            } else {
                console.warn('Could not fetch user info, status:', response.status);
            }
        } catch (error) {
            console.error('Error checking admin status:', error);
            // Continue anyway - just won't show admin tab
        }
    }

    async function loadSubmissions() {
        try {
            console.log('Fetching submissions from:', apiUrl);
            const [response, assignmentsResponse] = await Promise.all([
                fetch(apiUrl, fetchOptions),
                fetch(`${javaURI}/api/assignments/debug`, fetchOptions)
            ]);

            console.log('Response status:', response.status, 'ok:', response.ok);

            if (!response.ok) {
                console.error(`HTTP error! status: ${response.status}`);

                // Try to parse error message from response
                let errorMsg = `HTTP ${response.status}`;
                try {
                    const errorData = await response.json();
                    if (errorData.error) {
                        errorMsg = errorData.error;
                        console.error('Server error message:', errorMsg);
                    }
                } catch (parseError) {
                    console.warn('Could not parse error response');
                }

                throw new Error(`Failed to fetch submissions: ${errorMsg}`);
            }

            if (!assignmentsResponse.ok) {
                throw new Error(`Failed to fetch assignments: HTTP ${assignmentsResponse.status}`);
            }

            // Parse response as JSON
            let data;
            try {
                data = await response.json();
                console.log('Successfully parsed response, submissions count:', data.length);
            } catch (parseError) {
                console.error('Failed to parse JSON response:', parseError);
                throw new Error('Invalid response format from server');
            }

            // Handle both array and null responses
            allSubmissions = Array.isArray(data) ? data : [];
            const assignments = await assignmentsResponse.json();
            assignmentPointsById = new Map(
                (Array.isArray(assignments) ? assignments : [])
                    .filter(assignment => assignment.id != null && assignment.points != null)
                    .map(assignment => [String(assignment.id), Number(assignment.points)])
            );
            assignmentPointsByName = new Map(
                (Array.isArray(assignments) ? assignments : [])
                    .filter(assignment => assignment.name && assignment.points != null)
                    .map(assignment => [assignment.name, Number(assignment.points)])
            );
            console.log('Set allSubmissions to', allSubmissions.length, 'items');

            displayUserSubmissions();
            if (isAdmin) {
                displayAllSubmissions();
            }

        } catch (error) {
            console.error('Error in loadSubmissions:', error);
            console.error('Error type:', error.constructor.name);
            console.error('Error message:', error.message);
            console.error('Full error:', error);

            showErrorMessage(`Error loading submissions: ${error.message}`);
        }
    }

    function getAssignmentPoints(submission) {
        const assignmentId = submission.assignmentId ?? submission.assignment?.id;
        if (assignmentId != null && assignmentPointsById.has(String(assignmentId))) {
            return assignmentPointsById.get(String(assignmentId));
        }
        return assignmentPointsByName.get(submission.assignmentName);
    }

    function renderContent(content) {
        if (!content) return '<em style="color:#6b7280">No content</em>';
        if (typeof content === 'string') return escapeHtml(content);
        if (content.type === 'file' || content.filename) {
            const fileName = content.filename || content.storedFilename || 'File submission';
            const notes = content.notes ? `<div style="color:#9ca3af;margin-top:6px;">${escapeHtml(content.notes)}</div>` : '';
            const extra = content.contentType ? `<div style="color:#6b7280;margin-top:4px;">${escapeHtml(content.contentType)} · ${escapeHtml(String(content.size || ''))}</div>` : '';
            const downloadUrl = getSubmissionFileDownloadUrl(content);
            const downloadLink = downloadUrl
                ? `<div style="margin-top:8px;"><a href="${escapeHtml(downloadUrl)}" target="_blank" rel="noopener" style="color:#60a5fa;text-decoration:underline;font-weight:600;">Download file</a></div>`
                : '';
            return `<div><strong>${escapeHtml(fileName)}</strong>${extra}${notes}${downloadLink}</div>`;
        }
        if (content.type === 'link' || content.url) return `<a href="${escapeHtml(content.url)}" target="_blank" rel="noopener" style="color:#60a5fa;text-decoration:underline;">${escapeHtml(content.url)}</a>`;
        if (content.text) return escapeHtml(content.text);
        return escapeHtml(JSON.stringify(content));
    }

    function renderAiSummary(submission) {
        if (submission.aiSummary) {
            return `<span style="color:#d1d5db;">${escapeHtml(submission.aiSummary)}</span>`;
        }
        return '<em style="color:#6b7280">Not summarized yet</em>';
    }

    const QUALITY_SCORE_COLORS = {
        5: '#16a34a',
        4: '#65a30d',
        3: '#d97706',
        2: '#ea580c',
        1: '#dc2626'
    };

    function renderQualityScore(submission) {
        const score = submission.qualityScore;
        if (!score) {
            return '<em style="color:#6b7280">—</em>';
        }
        const color = QUALITY_SCORE_COLORS[score] || '#6b7280';
        return `<span style="display:inline-block;padding:2px 10px;border-radius:12px;background:${color}22;color:${color};font-weight:600;">${score}/5</span>`;
    }

    function cellTitle(text) {
        return text ? ` title="${escapeHtml(text)}"` : '';
    }

    function getSubmissionFileDownloadUrl(content) {
        if (!content || !content.storagePath) {
            return '';
        }

        const storagePath = String(content.storagePath);
        const slashIndex = storagePath.indexOf('/');
        if (slashIndex <= 0 || slashIndex >= storagePath.length - 1) {
            return '';
        }

        const uid = storagePath.slice(0, slashIndex);
        const filename = storagePath.slice(slashIndex + 1);
        const params = new URLSearchParams({ uid, filename });
        return `${javaURI}/api/files/download?${params.toString()}`;
    }

    function getSubmissionContentType(submission) {
        const content = submission.content || {};
        const type = (content.type || (content.filename ? 'file' : 'link') || '').toString().toLowerCase();
        return type === 'file' ? 'file' : 'link';
    }

    function getSubmissionById(submissionId) {
        return allSubmissions.find(submission => String(submission.id) === String(submissionId));
    }

    function setEditModalStatus(message, type = 'info') {
        const status = document.getElementById('edit-modal-status');
        if (!status) return;
        status.textContent = message || '';
        status.style.color = type === 'error' ? 'rgb(248, 113, 113)' : type === 'success' ? 'rgb(134, 239, 172)' : 'rgb(252, 211, 77)';
    }

    function toggleEditSections(contentType) {
        const linkFields = document.getElementById('edit-link-fields');
        const fileFields = document.getElementById('edit-file-fields');
        if (!linkFields || !fileFields) return;

        if (contentType === 'file') {
            linkFields.classList.add('hidden');
            fileFields.classList.remove('hidden');
        } else {
            fileFields.classList.add('hidden');
            linkFields.classList.remove('hidden');
        }
    }

    function closeEditModal() {
        const modal = document.getElementById('submission-edit-modal');
        const form = document.getElementById('submission-edit-form');
        if (modal) {
            modal.classList.add('hidden');
            modal.setAttribute('aria-hidden', 'true');
        }
        if (form) form.reset();
        activeEditSubmissionId = null;
        setEditModalStatus('');
    }

    function openEditModal(submissionId) {
        const submission = getSubmissionById(submissionId);
        if (!submission) {
            showErrorMessage('Could not find that submission to edit.');
            return;
        }

        const modal = document.getElementById('submission-edit-modal');
        const form = document.getElementById('submission-edit-form');
        const assignmentName = document.getElementById('edit-assignment-name');
        const submissionType = document.getElementById('edit-submission-type');
        const subtitle = document.getElementById('edit-modal-subtitle');
        const submissionIdInput = document.getElementById('edit-submission-id');
        const contentTypeInput = document.getElementById('edit-content-type');
        const urlInput = document.getElementById('edit-url');
        const notesInput = document.getElementById('edit-notes');
        const commentInput = document.getElementById('edit-comment');
        const fileInput = document.getElementById('edit-file');
        const currentFile = document.getElementById('edit-current-file');
        const isLateInput = document.getElementById('edit-is-late');

        const contentType = getSubmissionContentType(submission);
        const content = submission.content || {};

        activeEditSubmissionId = submission.id;
        submissionIdInput.value = submission.id;
        contentTypeInput.value = contentType;
        assignmentName.textContent = submission.assignmentName || 'Unknown assignment';
        submissionType.textContent = contentType === 'file' ? 'File upload' : 'Link submission';
        subtitle.textContent = `Editing submission #${submission.id}`;
        isLateInput.checked = Boolean(submission.isLate);

        urlInput.value = content.url || '';
        notesInput.value = content.notes || submission.comment || '';
        commentInput.value = submission.comment || content.notes || '';
            // Populate admin-only grade/feedback fields when available
            const adminFields = document.getElementById('edit-admin-fields');
            const gradeInput = document.getElementById('edit-grade');
            const feedbackInput = document.getElementById('edit-feedback');
            const assignmentPoints = getAssignmentPoints(submission);
            if (gradeInput) gradeInput.value = submission.grade != null ? String(submission.grade) : '';
            if (gradeInput) {
                if (assignmentPoints != null) {
                    gradeInput.max = String(assignmentPoints);
                    gradeInput.placeholder = `0–${assignmentPoints}`;
                } else {
                    gradeInput.removeAttribute('max');
                    gradeInput.placeholder = 'Points';
                }
            }
            if (feedbackInput) feedbackInput.value = submission.feedback || '';
            if (adminFields) {
                if (isAdmin) {
                    adminFields.classList.remove('hidden');
                } else {
                    adminFields.classList.add('hidden');
                }
            }
        if (fileInput) fileInput.value = '';
        currentFile.textContent = content.filename
            ? `Current file: ${content.filename}`
            : 'No file attached yet.';

        toggleEditSections(contentType);
        setEditModalStatus('');

        if (modal) {
            modal.classList.remove('hidden');
            modal.setAttribute('aria-hidden', 'false');
        }

        if (form) {
            const focusTarget = contentType === 'file' ? fileInput : urlInput;
            setTimeout(() => focusTarget?.focus(), 0);
        }
    }

    window.openEditModal = openEditModal;
    window.closeEditModal = closeEditModal;

    async function saveSubmissionEdit(event) {
        event.preventDefault();

        if (!activeEditSubmissionId) {
            return;
        }

        const submission = getSubmissionById(activeEditSubmissionId);
        if (!submission) {
            setEditModalStatus('The submission could not be found.', 'error');
            return;
        }

        const contentType = document.getElementById('edit-content-type').value;
        const url = document.getElementById('edit-url').value.trim();
        const notes = document.getElementById('edit-notes').value.trim();
        const comment = document.getElementById('edit-comment').value.trim();
        const fileInput = document.getElementById('edit-file');
        const submitButton = document.querySelector('#submission-edit-form .edit-primary-btn');

        const formData = new FormData();
        formData.append('contentType', contentType);
        formData.append('notes', notes);
        formData.append('comment', comment);
        if (isAdmin) {
            const isLate = document.getElementById('edit-is-late').checked;
            formData.append('isLate', isLate ? 'true' : 'false');
        }

        if (contentType === 'link') {
            if (!url) {
                setEditModalStatus('A URL is required for link submissions.', 'error');
                return;
            }
            formData.append('url', url);
        } else if (fileInput?.files?.length) {
            formData.append('file', fileInput.files[0]);
        }

        try {
            submitButton.disabled = true;
            setEditModalStatus('Saving changes...');

            const response = await fetch(`${javaURI}/api/submissions/${encodeURIComponent(activeEditSubmissionId)}`, {
                method: 'PUT',
                mode: 'cors',
                credentials: 'include',
                headers: {
                    'X-Origin': 'client'
                },
                body: formData
            });

            if (!response.ok) {
                const { message } = await readGradingResponse(response);
                throw new Error(message);
            }
            const updated = await response.json().catch(() => null);

            setEditModalStatus('Submission updated successfully.', 'success');

            // Save a grade only if it was changed (re-posting the old one would override the AI
            // re-grade of new content); it applies to the revision just saved.
            const gradeInput = document.getElementById('edit-grade');
            const feedbackInput = document.getElementById('edit-feedback');
            const gradeValRaw = gradeInput ? gradeInput.value.trim() : '';
            const feedbackVal = feedbackInput ? feedbackInput.value : '';
            const gradeEdited = gradeValRaw !== (submission.grade != null ? String(submission.grade) : '')
                || feedbackVal !== (submission.feedback || '');
            if (isAdmin && gradeValRaw !== '' && gradeEdited) {
                const { grade, error } = parseGradeInput(gradeValRaw, getAssignmentPoints(submission));
                const result = error ? { ok: false, message: error } : await saveManualGrade({
                    javaURI,
                    fetchOptions,
                    submissionId: activeEditSubmissionId,
                    grade,
                    feedback: feedbackVal,
                    revision: updated?.grading?.revision
                });
                if (!result.ok) {
                    await loadSubmissions();
                    setEditModalStatus(`Submission saved, but the grade was not: ${result.message}`, 'error');
                    return;
                }
            }

            await loadSubmissions();
            closeEditModal();
        } catch (error) {
            console.error('Error updating submission:', error);
            setEditModalStatus(error.message, 'error');
        } finally {
            submitButton.disabled = false;
        }
    }

    function displayUserSubmissions() {
        const container = document.getElementById('my-submissions-container');
        const mySubmissions = allSubmissions.filter(submission => {
            if (currentUserId !== null && submission.submitterId !== undefined && submission.submitterId !== null) {
                return submission.submitterId === currentUserId;
            }
            if (currentUsername) {
                return (submission.submitterName || '').toLowerCase() === currentUsername.toLowerCase();
            }
            return false;
        });

        if (!allSubmissions || allSubmissions.length === 0) {
            console.log('No submissions to display');
            container.innerHTML = '<div class="no-submissions">No submissions yet.</div>';
            return;
        }

        console.log('Displaying', mySubmissions.length, 'user submissions');

        if (mySubmissions.length === 0) {
            container.innerHTML = '<div class="no-submissions">No submissions yet.</div>';
            return;
        }

        try {
            const tableHTML = `
                <table class="submissions-table ocs__table">
                    <thead>
                        <tr>
                            <th>Assignment</th>
                            <th>Submission</th>
                            <th>Status</th>
                            <th>Grade</th>
                            <th>Feedback</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${mySubmissions.map((submission, idx) => {
                            try {
                                const assignmentPoints = getAssignmentPoints(submission);
                                const pills = gradePills(submission, escapeHtml);
                                const gradeDisplay = (submission.grade != null
                                    ? `<span class="grade-display">${submission.grade}${assignmentPoints != null ? `/${assignmentPoints}` : ''}</span>`
                                    : '<em style="color:#6b7280">Not graded</em>') + (pills ? `<div>${pills}</div>` : '');
                                return `
                                    <tr>
                                        <td><strong>${escapeHtml(submission.assignmentName || 'Unknown')}</strong></td>
                                        <td>${renderContent(submission.content)}</td>
                                        <td>${getStatusBadge(submission)}</td>
                                        <td>${gradeDisplay}</td>
                                        <td>${submission.feedback ? escapeHtml(submission.feedback) : '<em style="color:#6b7280">No feedback yet</em>'}</td>
                                        <td>
                                            <div class="submission-actions ocs__links">
                                                ${isFinal(submission) ? '' : `<button type="button" class="ocs__btn small accent fill" onclick="openEditModal(${submission.id})">Edit</button>`}
                                                <button type="button" class="ocs__btn small" onclick="showSubmissionHistory(${submission.id}, true)">History</button>
                                                ${canPetition(submission) ? `<button type="button" class="ocs__btn small" title="Ask your teacher to reconsider this grade" onclick="petitionGrade(${submission.id})">Petition</button>` : ''}
                                            </div>
                                        </td>
                                    </tr>
                                `;
                            } catch (rowError) {
                                console.error('Error rendering row', idx, ':', rowError);
                                return `<tr><td colspan="6" style="color: red;">Error rendering submission</td></tr>`;
                            }
                        }).join('')}
                    </tbody>
                </table>
            `;

            container.innerHTML = tableHTML;
            console.log('Successfully rendered submissions table');
        } catch (error) {
            console.error('Error rendering submissions table:', error);
            container.innerHTML = '<div class="error-message">Error rendering submissions table. Please try again.</div>';
        }
    }

    function getAdminAssignmentKey(submission) {
        const id = submission.assignmentId ?? submission.assignment?.id;
        return id != null
            ? `id:${id}`
            : `name:${submission.assignmentName || 'Unknown assignment'}`;
    }

    function displayAllSubmissions() {
        const assignmentFilter = document.getElementById('admin-filter-assignment');
        const selectedAssignment = assignmentFilter.value;
        const assignments = new Map();

        allSubmissions.forEach(submission => {
            const key = getAdminAssignmentKey(submission);
            if (!assignments.has(key)) {
                assignments.set(key, {
                    key,
                    name: submission.assignmentName || 'Unknown assignment',
                    count: 0
                });
            }
            assignments.get(key).count++;
        });

        assignmentFilter.innerHTML = '<option value="">All assignments</option>'
            + [...assignments.values()]
                .sort((left, right) => left.name.localeCompare(right.name))
                .map(assignment =>
                    `<option value="${escapeHtml(assignment.key)}">${escapeHtml(assignment.name)} (${assignment.count})</option>`
                )
                .join('');
        assignmentFilter.value = [...assignmentFilter.options].some(option => option.value === selectedAssignment)
            ? selectedAssignment
            : '';

        applyFilters();
    }

    function setSummarizeStatus(message, type = 'info') {
        const status = document.getElementById('summarize-batch-status');
        if (!status) return;
        status.textContent = message || '';
        status.style.color = type === 'error' ? 'rgb(248, 113, 113)' : type === 'success' ? 'rgb(134, 239, 172)' : '#9ca3af';
    }

    function getNextSummaryBatch() {
        return allSubmissions.filter(submission => !submission.aiSummary).slice(0, MAX_SUMMARY_BATCH_ITEMS);
    }

    // Kept well under nginx's default 1MB request-body cap (which production is
    // still running until the size-limit PR ships) so batches with file
    // attachments don't get rejected outright. Tracks the running total across
    // the whole batch, not just one file at a time, since it's the combined
    // multipart request that gets measured -- one file under the limit plus
    // another under the limit can still add up to a rejected request.
    const MAX_BATCH_FILE_BYTES = 800 * 1024;

    async function buildSummaryFormData(batch) {
        const formData = new FormData();
        let totalFileBytes = 0;
        const skippedForSize = [];

        for (let i = 0; i < batch.length; i++) {
            const submission = batch[i];
            const content = submission.content;
            const contentIsString = typeof content === 'string';
            const isFile = !contentIsString && content && (content.type === 'file' || content.filename);
            const isLink = !contentIsString && content && (content.type === 'link' || content.url);

            formData.append(`id_${i}`, String(submission.id));
            formData.append(`assignmentName_${i}`, submission.assignmentName || 'Unknown');
            formData.append(`submitterName_${i}`, submission.submitterName || 'Unknown');

            if (isFile) {
                formData.append(`type_${i}`, 'file');
                const filename = content.filename || content.storedFilename || 'submission-file';
                formData.append(`filename_${i}`, filename);
                const downloadUrl = getSubmissionFileDownloadUrl(content);
                if (downloadUrl) {
                    try {
                        const fileResponse = await fetch(downloadUrl, fetchOptions);
                        if (fileResponse.ok) {
                            const declaredSize = Number(fileResponse.headers.get('Content-Length')) || 0;

                            if (declaredSize && totalFileBytes + declaredSize > MAX_BATCH_FILE_BYTES) {
                                console.warn(`Skipping file for submission ${submission.id}: would push batch over the size budget (${declaredSize} bytes)`);
                                skippedForSize.push(submission.id);
                            } else {
                                const blob = await fileResponse.blob();
                                if (totalFileBytes + blob.size > MAX_BATCH_FILE_BYTES) {
                                    console.warn(`Skipping file for submission ${submission.id}: would push batch over the size budget (${blob.size} bytes)`);
                                    skippedForSize.push(submission.id);
                                } else {
                                    formData.append(`file_${i}`, blob, filename);
                                    totalFileBytes += blob.size;
                                }
                            }
                        }
                    } catch (fileError) {
                        console.warn(`Could not fetch file for submission ${submission.id}:`, fileError);
                    }
                }
            } else if (isLink) {
                formData.append(`type_${i}`, 'link');
                formData.append(`text_${i}`, content.url || '');
            } else {
                formData.append(`type_${i}`, 'text');
                const text = contentIsString ? content : (content && content.text) || submission.comment || '';
                formData.append(`text_${i}`, text || '');
            }
        }

        return { formData, skippedForSize };
    }

    async function summarizeOneBatch(batch) {
        const { formData, skippedForSize } = await buildSummaryFormData(batch);

        const response = await fetch(summarizeUrl, {
            method: 'POST',
            mode: 'cors',
            credentials: 'include',
            headers: { 'X-Origin': 'client' },
            body: formData
        });

        if (!response.ok) {
            let message = `HTTP ${response.status}`;
            try {
                const errorData = await response.json();
                if (errorData.message) message = errorData.message;
            } catch (parseError) {
                console.warn('Could not parse summarize error response');
            }
            throw new Error(message);
        }

        const data = await response.json();
        const summaries = Array.isArray(data.summaries) ? data.summaries : [];

        let savedCount = 0;
        for (const item of summaries) {
            const submission = getSubmissionById(item.id);
            if (!submission || !item.summary) continue;

            try {
                const params = new URLSearchParams({ summary: item.summary });
                if (item.quality_score) params.set('qualityScore', item.quality_score);
                const saveUrl = `${javaURI}/api/submissions/summary/${encodeURIComponent(submission.id)}?${params.toString()}`;
                const saveResponse = await fetch(saveUrl, {
                    method: 'POST',
                    mode: 'cors',
                    credentials: 'include',
                    headers: { 'X-Origin': 'client' }
                });

                if (saveResponse.ok) {
                    submission.aiSummary = item.summary;
                    if (item.quality_score) submission.qualityScore = item.quality_score;
                    savedCount++;
                } else {
                    console.warn(`Failed to persist summary for submission ${submission.id}:`, saveResponse.status);
                }
            } catch (saveError) {
                console.warn(`Error persisting summary for submission ${submission.id}:`, saveError);
            }
        }

        return { savedCount, skippedForSize };
    }

    async function runSummarizeBatch() {
        const button = document.getElementById('summarize-batch-btn');
        const totalToProcess = allSubmissions.filter(submission => !submission.aiSummary).length;

        if (totalToProcess === 0) {
            setSummarizeStatus('All submissions already have a summary.', 'success');
            return;
        }

        button.disabled = true;
        const totalBatches = Math.ceil(totalToProcess / MAX_SUMMARY_BATCH_ITEMS);
        let batchNum = 0;
        let totalSaved = 0;
        let totalAttempted = 0;
        let totalSkippedForSize = 0;

        const rerender = () => {
            applyFilters();
        };

        try {
            while (true) {
                const batch = getNextSummaryBatch();
                if (batch.length === 0) break;

                batchNum++;
                setSummarizeStatus(
                    `Summarizing batch ${batchNum}/${totalBatches} ` +
                    `(${totalAttempted + 1}-${totalAttempted + batch.length} of ${totalToProcess})...`
                );

                const result = await summarizeOneBatch(batch);
                totalSaved += result.savedCount;
                totalSkippedForSize += result.skippedForSize.length;
                totalAttempted += batch.length;
                rerender();
            }

            const failedCount = totalAttempted - totalSaved;
            const skippedNote = totalSkippedForSize > 0
                ? ` (${totalSkippedForSize} file${totalSkippedForSize === 1 ? '' : 's'} skipped for size — too large to include in a batch right now.)`
                : '';
            if (failedCount > 0) {
                setSummarizeStatus(`Summarized ${totalSaved}/${totalAttempted}. ${failedCount} could not be saved — try again.${skippedNote}`, 'error');
            } else {
                setSummarizeStatus(`Summarized all ${totalSaved} submission${totalSaved === 1 ? '' : 's'}.${skippedNote}`, skippedNote ? 'info' : 'success');
            }
        } catch (error) {
            console.error('Error summarizing submissions:', error);
            rerender();
            setSummarizeStatus(
                `Stopped after ${totalSaved}/${totalAttempted}: ${error.message}. Click again to resume.`,
                'error'
            );
        } finally {
            button.disabled = false;
        }
    }

    function setupSummarizeButton() {
        const button = document.getElementById('summarize-batch-btn');
        if (button) {
            button.addEventListener('click', runSummarizeBatch);
        }
        const fixButton = document.getElementById('fix-grades-btn');
        if (fixButton) {
            fixButton.addEventListener('click', runFixOutOfRangeGrades);
        }
    }

    // Re-grades submissions graded above their assignment's points. The backend tries each one
    // once in the background; this just starts it, shows progress, and reloads when done.
    async function runFixOutOfRangeGrades() {
        const button = document.getElementById('fix-grades-btn');
        const status = document.getElementById('fix-grades-status');
        const show = (message, type = 'info') => {
            status.textContent = message;
            status.style.color = type === 'error' ? 'rgb(248, 113, 113)' : type === 'success' ? 'rgb(134, 239, 172)' : '#9ca3af';
        };
        const endpoint = `${javaURI}/api/submissions/fix-out-of-range-grades`;
        const request = async (method) => {
            const response = await fetch(endpoint, { method, mode: 'cors', credentials: 'include', headers: { 'X-Origin': 'client' } });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return response.json();
        };

        button.disabled = true;
        try {
            let progress = await request('POST');
            if (progress.total === 0) {
                show('No grades are above their assignment points.', 'success');
                return;
            }
            while (progress.running) {
                show(`Re-grading ${progress.done}/${progress.total}...`);
                await new Promise(resolve => setTimeout(resolve, 3000));
                progress = await request('GET');
            }
            show(`Re-graded ${progress.fixed} of ${progress.total}`
                + (progress.failed ? ` · ${progress.failed} failed, click again to retry` : ''),
                progress.failed ? 'error' : 'success');
            await loadSubmissions();
        } catch (error) {
            show(`Could not fix grades: ${error.message}`, 'error');
        } finally {
            button.disabled = false;
        }
    }

    function setupCellExpansion() {
        document.addEventListener('click', (event) => {
            const cell = event.target.closest('.cell-clamp');
            if (cell) {
                cell.classList.toggle('expanded');
            }
        });
    }

    window.saveGrade = async function(idx, submissionId) {
        if (!isAdmin) {
            return;
        }

        const input = document.getElementById(`grade-input-${idx}`);
        const status = document.getElementById(`grade-status-${idx}`);
        const feedbackInput = document.getElementById(`feedback-input-${idx}`);
        const submission = allSubmissions.find(current => String(current.id) === String(submissionId));
        const assignmentPoints = submission ? getAssignmentPoints(submission) : null;
        const { grade: gradeValue, error } = parseGradeInput(input.value, assignmentPoints);

        if (error) {
            status.textContent = `⚠ ${error}`;
            return;
        }

        await runGradingAction(status, submission, () => saveManualGrade({
            javaURI,
            fetchOptions,
            submissionId,
            grade: gradeValue,
            feedback: feedbackInput ? feedbackInput.value : '',
            revision: submission?.grading?.revision
        }));
    };

    window.clearGrade = async function(idx, submissionId) {
        if (!isAdmin) {
            return;
        }
        const submission = allSubmissions.find(current => String(current.id) === String(submissionId));
        await runGradingAction(document.getElementById(`grade-status-${idx}`), submission, () => clearManualGrade({
            javaURI,
            fetchOptions,
            submissionId,
            revision: submission?.grading?.revision
        }));
    };

    window.aiRegrade = async function(idx, submissionId) {
        if (!isAdmin) {
            return;
        }
        const submission = allSubmissions.find(current => String(current.id) === String(submissionId));
        await runGradingAction(document.getElementById(`grade-status-${idx}`), submission, () => requestAiRegrade({
            javaURI,
            fetchOptions,
            submissionId
        }));
    };

    window.petitionGrade = async function(submissionId) {
        const message = window.prompt('Why should your teacher reconsider this grade?');
        if (message == null) {
            return;
        }
        try {
            const result = await filePetition({ javaURI, fetchOptions, submissionId, message });
            alert(result.ok ? `${result.message} Open History to see the decision.` : result.message);
        } catch (e) {
            alert('Network error');
        }
    };

    // `mine` is set on the student's own rows, so the modal also lists their petitions.
    window.showSubmissionHistory = function(submissionId, mine = false) {
        const submission = allSubmissions.find(current => String(current.id) === String(submissionId));
        showGradingHistory({
            javaURI,
            fetchOptions,
            submissionId,
            title: `${submission?.submitterName || 'Submission'} · ${submission?.assignmentName || ''}`,
            points: submission ? getAssignmentPoints(submission) : null,
            escapeHtml,
            petitions: mine
        });
    };

    async function runGradingAction(status, submission, action) {
        status.textContent = 'Working…';
        try {
            const result = await action();
            if (!result.ok) {
                status.textContent = `✗ ${result.message}`;
                return;
            }
            status.textContent = `✓ ${result.message}`;
            applyGradingState(submission, result.grading);
            await loadSubmissions();
        } catch (e) {
            status.textContent = '✗ Network error';
        }
    }

    window.deleteSubmission = async function(submissionId, idx) {
        if (!isAdmin) {
            return;
        }

        const confirmed = window.confirm('Delete this submission? This cannot be undone.');
        if (!confirmed) {
            return;
        }

        const status = document.getElementById(`delete-status-${idx}`);
        if (status) {
            status.textContent = 'Deleting…';
            status.style.color = '#9ca3af';
        }

        try {
            const resp = await fetch(`${javaURI}/api/submissions/${encodeURIComponent(submissionId)}`, {
                ...fetchOptions,
                method: 'DELETE'
            });

            if (resp.ok) {
                if (status) {
                    status.textContent = 'Deleted';
                    status.style.color = '#34d399';
                }
                await loadSubmissions();
            } else {
                const err = await resp.json().catch(() => ({}));
                const message = err.error || err.message || `HTTP ${resp.status}`;
                if (status) {
                    status.textContent = `✗ ${message}`;
                    status.style.color = '#f87171';
                }
            }
        } catch (error) {
            if (status) {
                status.textContent = '✗ Network error';
                status.style.color = '#f87171';
            }
        }
    };

    function getStatusBadge(submission) {
        const isGraded = submission.grade !== null && submission.grade !== undefined;
        if (isGraded) {
            return '<span class="status-badge status-graded">Graded</span>';
        } else if (submission.isLate) {
            return '<span class="status-badge status-late">Late</span>';
        } else {
            return '<span class="status-badge status-pending">Pending Review</span>';
        }
    }

    function showErrorMessage(message) {
        const myContainer = document.getElementById('my-submissions-container');
        const allContainer = document.getElementById('all-submissions-container');
        const errorHTML = `<div class="error-message">${escapeHtml(message)}</div>`;

        if (myContainer) myContainer.innerHTML = errorHTML;
        if (allContainer) allContainer.innerHTML = errorHTML;
    }

    // One section shows at a time. The URL hash picks it: the sidebar's Submissions
    // links and the Grades hub open one. Without a hash teachers and admins land on the
    // Teacher Dashboard and everyone else on My Submissions. All Submissions and Requirements
    // are for teachers and admins, so a link to them leaves anyone else on their default section.
    // Every section starts hidden, so nothing shows until the viewer's role is known.
    function setupSections() {
        const sections = [...document.querySelectorAll('.tab-content')];
        const names = sections.map((section) => section.dataset.section);
        const first = isAdmin ? 'created-assignments' : 'my-submissions';
        const show = (name) => {
            sections.forEach((section) => {
                const shown = section.dataset.section === name;
                section.classList.toggle('hidden', !shown);
                section.classList.toggle('block', shown);
            });
            document.getElementById('submissions-page-loading')?.remove();
        };
        followSectionHash([first, ...names.filter((name) => name !== first)], show,
            (name) => !TEACHER_SECTIONS.includes(name) || isAdmin);
    }

    // Loaded only for teachers and admins (user-info's isAdmin includes ROLE_TEACHER); Spring
    // refuses everyone else too. Not awaited, so a slow list never holds up the rest of the page.
    function mountRequirementsSection() {
        if (!isAdmin) return;
        Promise.all([
            import('{{ site.baseurl }}/assets/js/projects/grades/requirements/requirements-api.js'),
            import('{{ site.baseurl }}/assets/js/projects/grades/requirements/requirements-view.js'),
        ]).then(([{ RequirementsApi }, { mountRequirements }]) => mountRequirements({
            root: document.getElementById('tab-content-requirements'),
            api: new RequirementsApi({ javaURI, fetchOptions }),
            escapeHtml,
            baseUrl: '{{ site.baseurl }}',
            // Unit names, the same Topics data the Teacher Dashboard's unit filter uses.
            primaryTopics: {{ site.data.projects.topics.topics_primary | jsonify }} || [],
            unitNames: {{ site.data.projects.topics.topics_units | jsonify }} || {},
        })).catch((error) => console.error('Requirements section failed to load:', error));
    }

     {
        const filterAssignment = document.getElementById('admin-filter-assignment');
        const filterStudent = document.getElementById('admin-filter-student');
        const filterStatus = document.getElementById('admin-filter-status');
        const filterQuality = document.getElementById('admin-filter-quality');
        const clearFilters = document.getElementById('admin-clear-filters');

        [filterStudent, filterStatus, filterQuality].forEach(filter => {
            if (filter) {
                filter.addEventListener(filter.tagName === 'SELECT' ? 'change' : 'input', applyFilters);
            }
        });
let currentFilteredSubmissions = [];
    let adminBatchRunning = false;
    let adminBatchCancelled = false;
    let adminLastFailedBatch = null;

    function updateAdminBatchCounts() {
        const aiBtn = document.getElementById('admin-bulk-ai-regrade');
        const clearBtn = document.getElementById('admin-bulk-clear-manual');
        if (!aiBtn || !clearBtn || adminBatchRunning) return;
        aiBtn.textContent = `Re-run AI grading (${aiRegradeCandidates(currentFilteredSubmissions).length})`;
        clearBtn.textContent = `Use AI grade (${clearManualCandidates(currentFilteredSubmissions).length})`;
    }

    function setAdminBatchControls({ running, failedCount = 0 }) {
        adminBatchRunning = running;
        document.getElementById('admin-bulk-ai-regrade').disabled = running;
        document.getElementById('admin-bulk-clear-manual').disabled = running;
        document.getElementById('admin-bulk-stop').hidden = !running;
        const retryBtn = document.getElementById('admin-bulk-retry');
        retryBtn.hidden = running || failedCount === 0;
        retryBtn.textContent = `Retry failed (${failedCount})`;
        document.getElementById('admin-bulk-progress').hidden = !running;
    }

    async function runAdminBatch(mode, explicitItems = null) {
        if (!isAdmin || adminBatchRunning) return;
        const status = document.getElementById('admin-bulk-status');
        const progress = document.getElementById('admin-bulk-progress');

        const isAi = mode === 'ai';
        const candidates = explicitItems
            || (isAi ? aiRegradeCandidates(currentFilteredSubmissions) : clearManualCandidates(currentFilteredSubmissions));

        if (!candidates.length) {
            status.textContent = isAi
                ? 'Nothing to re-grade: every filtered submission is final or has an instructor grade.'
                : 'No filtered submissions have a manual instructor grade to clear.';
            return;
        }

        const noun = `submission${candidates.length === 1 ? '' : 's'}`;
        const prompt = isAi
            ? `Re-run AI grading on ${candidates.length} filtered ${noun}? Instructor grades and closed assignments are skipped.`
            : `Remove manual instructor grades on ${candidates.length} filtered ${noun} so AI grading applies? Closed assignments are skipped.`;
        if (!window.confirm(prompt)) return;

        adminBatchCancelled = false;
        adminLastFailedBatch = null;
        progress.max = candidates.length;
        progress.value = 0;
        setAdminBatchControls({ running: true });

        const result = await runBatchGradingAction({
            items: candidates,
            isCancelled: () => adminBatchCancelled,
            onProgress: (step, total) => {
                progress.value = step;
                status.textContent = `${isAi ? 'Re-grading' : 'Clearing manual grade'} ${step} of ${total}…`;
            },
            runItem: (submission) => (isAi
                ? requestAiRegrade({ javaURI, fetchOptions, submissionId: submission.id })
                : clearManualGrade({
                    javaURI,
                    fetchOptions,
                    submissionId: submission.id,
                    revision: submission.grading?.revision
                }))
        });

        if (result.failed.length) {
            adminLastFailedBatch = { mode, items: result.failed.map(entry => entry.submission) };
        }
        setAdminBatchControls({ running: false, failedCount: result.failed.length });
        applyFilters();
        status.textContent = formatBatchSummary({
            verb: isAi ? 'AI re-graded' : 'Cleared manual grade for',
            ...result
        });
    }

    function setupFilters() {
        const filterAssignment = document.getElementById('admin-filter-assignment');
        const filterStudent = document.getElementById('admin-filter-student');
        const filterStatus = document.getElementById('admin-filter-status');
        const filterQuality = document.getElementById('admin-filter-quality');
        const clearFilters = document.getElementById('admin-clear-filters');

        [filterStudent, filterStatus, filterQuality].forEach(filter => {
            if (filter) {
                filter.addEventListener(filter.tagName === 'SELECT' ? 'change' : 'input', applyFilters);
            }
        });
        filterAssignment.addEventListener('change', () => {
            filterStatus.value = filterAssignment.value ? '' : 'pending';
            applyFilters();
        });
        clearFilters.addEventListener('click', () => {
            filterAssignment.value = '';
            filterStudent.value = '';
            filterStatus.value = 'pending';
            filterQuality.value = '';
            applyFilters();
        });
        document.getElementById('admin-bulk-ai-regrade')?.addEventListener('click', () => runAdminBatch('ai'));
        document.getElementById('admin-bulk-clear-manual')?.addEventListener('click', () => runAdminBatch('clear'));
        document.getElementById('admin-bulk-stop')?.addEventListener('click', () => {
            adminBatchCancelled = true;
            document.getElementById('admin-bulk-status').textContent = 'Stopping after the current request…';
        });
        document.getElementById('admin-bulk-retry')?.addEventListener('click', () => {
            if (adminLastFailedBatch) runAdminBatch(adminLastFailedBatch.mode, adminLastFailedBatch.items);
        });
    }

    function applyFilters() {
        const assignmentFilter = document.getElementById('admin-filter-assignment').value;
        const studentFilter = (document.getElementById('admin-filter-student').value || '').toLowerCase();
        const statusFilter = document.getElementById('admin-filter-status').value;
        const qualityFilter = document.getElementById('admin-filter-quality').value;

        const filtered = allSubmissions.filter(submission => {
            const assignmentKey = getAdminAssignmentKey(submission);
            const assignmentMatch = !assignmentFilter || assignmentKey === assignmentFilter;
            const studentText = `${submission.submitterName || ''} ${submission.submitterUid || ''}`.toLowerCase();
            const studentMatch = studentText.includes(studentFilter);
            const statusMatch = !statusFilter || getFilterStatus(submission) === statusFilter;
            const qualityMatch = !qualityFilter
                || (qualityFilter === 'none' ? !submission.qualityScore : submission.qualityScore === Number(qualityFilter));

            return assignmentMatch && studentMatch && statusMatch && qualityMatch;
        });

        currentFilteredSubmissions = filtered;
        updateAdminBatchCounts();

        const numberedSubmissions = filtered.map((submission, idx) => ({ submission, idx }));
        const assignments = new Map();
        numberedSubmissions.forEach(row => {
            const key = getAdminAssignmentKey(row.submission);
            if (!assignments.has(key)) {
                assignments.set(key, {
                    key,
                    name: row.submission.assignmentName || 'Unknown assignment',
                    rows: []
                });
            }
            assignments.get(key).rows.push(row);
        });

        const summary = document.getElementById('admin-submissions-summary');
        summary.textContent = `${assignments.size} assignment${assignments.size === 1 ? '' : 's'} · ${filtered.length} submission${filtered.length === 1 ? '' : 's'}`;

        if (filtered.length === 0) {
            document.getElementById('all-submissions-container').innerHTML =
                '<div class="ocs__admin-submissions-empty">No submissions match these filters.</div>';
            return;
        }

        const tableHTML = [...assignments.values()]
            .sort((left, right) => left.name.localeCompare(right.name))
            .map(assignment => {
                const statuses = assignment.rows.reduce((counts, { submission }) => {
                    counts[getFilterStatus(submission)]++;
                    return counts;
                }, { pending: 0, late: 0, graded: 0 });
                const rowsHTML = assignment.rows.map(({ submission, idx }) => {
                    const final = isFinal(submission);
                    const pills = gradePills(submission, escapeHtml);
                    const gradeVal = submission.grade != null ? submission.grade : '';
                    const assignmentPoints = getAssignmentPoints(submission);
                    const feedbackVal = submission.feedback != null ? submission.feedback : '';
                    return `
                        <tr>
                            <td><strong>${escapeHtml(submission.submitterName || 'Unknown')}</strong></td>
                            <td>${renderContent(submission.content)}</td>
                            <td>${getStatusBadge(submission)}</td>
                            <td>
                                <input class="ocs__input ocs__admin-grade-input" type="number" min="0"
                                    ${assignmentPoints != null ? `max="${assignmentPoints}"` : ''} step="0.01"
                                    value="${escapeHtml(String(gradeVal))}"
                                    id="grade-input-${idx}"
                                    placeholder="${assignmentPoints != null ? `0–${assignmentPoints}` : 'Points'}"
                                    ${final ? 'readonly' : ''}>
                                ${pills ? `<div>${pills}</div>` : ''}
                            </td>
                            <td>
                                <textarea class="ocs__input ocs__admin-feedback-input" id="feedback-input-${idx}"
                                    rows="2" placeholder="Feedback" ${final ? 'readonly' : ''}>${escapeHtml(String(feedbackVal))}</textarea>
                            </td>
                            <td><div class="cell-clamp"${cellTitle(submission.comment)}>${submission.comment ? escapeHtml(submission.comment) : '<em style="color:#6b7280">No comment</em>'}</div></td>
                            <td><div class="cell-clamp"${cellTitle(submission.aiSummary)}>${renderAiSummary(submission)}</div></td>
                            <td>${renderQualityScore(submission)}</td>
                            <td>
                                <div class="submission-actions ocs__admin-submission-actions">
                                    ${final ? '' : `<button type="button" class="ocs__btn medium accent fill" onclick="saveGrade(${idx}, ${submission.id})">Save grade</button>
                                    <button type="button" class="ocs__btn small" title="Ask the AI to grade this again" onclick="aiRegrade(${idx}, ${submission.id})">AI re-grade</button>
                                    ${hasManualOverride(submission) ? `<button type="button" class="ocs__btn small" title="Remove the instructor grade so the AI grade applies" onclick="clearGrade(${idx}, ${submission.id})">Use AI grade</button>` : ''}`}
                                    <button type="button" class="ocs__btn small" onclick="showSubmissionHistory(${submission.id})">History</button>
                                    ${final ? '' : `<button type="button" class="ocs__btn small accent fill" onclick="openEditModal(${submission.id})">Edit</button>`}
                                    <button type="button" class="ocs__btn small alert-red fill ocs__admin-delete-submission"
                                        onclick="deleteSubmission(${submission.id}, ${idx})">Delete</button>
                                    <span id="grade-status-${idx}" class="ocs__admin-action-status"></span>
                                    <span id="delete-status-${idx}" class="ocs__admin-action-status"></span>
                                </div>
                            </td>
                        </tr>`;
                }).join('');

                return `
                    <section class="ocs__admin-assignment" aria-labelledby="admin-assignment-${escapeHtml(assignment.key)}">
                        <header class="ocs__admin-assignment-header">
                            <div>
                                <h3 id="admin-assignment-${escapeHtml(assignment.key)}">${escapeHtml(assignment.name)}</h3>
                                <p>${statuses.pending} pending · ${statuses.late} late · ${statuses.graded} graded</p>
                            </div>
                            <span>${assignment.rows.length} submission${assignment.rows.length === 1 ? '' : 's'}</span>
                        </header>
                        ${assignment.rows.some(({ submission }) => isFinal(submission)) ? `
                        <div class="ocs__callout">
                            Closed: these grades are final and in the gradebook. A re-grade request, similarity check
                            or petition now goes through a teacher review in the
                            <a href="${javaURI}/mvc/assignments/tracker" target="_blank" rel="noopener">assignment tracker</a>.
                        </div>` : ''}
                        <div class="ocs__admin-assignment-table ocs__table-wrap">
                            <table class="submissions-table ocs__table">
                                <thead><tr>
                                    <th>Student</th><th>Submission</th><th>Status</th><th>Grade</th>
                                    <th>Feedback</th><th>Comment</th><th>AI summary</th><th>Quality</th><th>Actions</th>
                                </tr></thead>
                                <tbody>${rowsHTML}</tbody>
                            </table>
                        </div>
                    </section>`;
            })
            .join('');

        document.getElementById('all-submissions-container').innerHTML = tableHTML;
    }

    function applyFilters() {
        const assignmentFilter = document.getElementById('admin-filter-assignment').value;
        const studentFilter = (document.getElementById('admin-filter-student').value || '').toLowerCase();
        const statusFilter = document.getElementById('admin-filter-status').value;
        const qualityFilter = document.getElementById('admin-filter-quality').value;

        const filtered = allSubmissions.filter(submission => {
            const assignmentKey = getAdminAssignmentKey(submission);
            const assignmentMatch = !assignmentFilter || assignmentKey === assignmentFilter;
            const studentText = `${submission.submitterName || ''} ${submission.submitterUid || ''}`.toLowerCase();
            const studentMatch = studentText.includes(studentFilter);
            const statusMatch = !statusFilter || getFilterStatus(submission) === statusFilter;
            const qualityMatch = !qualityFilter
                || (qualityFilter === 'none' ? !submission.qualityScore : submission.qualityScore === Number(qualityFilter));

            return assignmentMatch && studentMatch && statusMatch && qualityMatch;
        });

        const numberedSubmissions = filtered.map((submission, idx) => ({ submission, idx }));
        const assignments = new Map();
        numberedSubmissions.forEach(row => {
            const key = getAdminAssignmentKey(row.submission);
            if (!assignments.has(key)) {
                assignments.set(key, {
                    key,
                    name: row.submission.assignmentName || 'Unknown assignment',
                    rows: []
                });
            }
            assignments.get(key).rows.push(row);
        });

        const summary = document.getElementById('admin-submissions-summary');
        summary.textContent = `${assignments.size} assignment${assignments.size === 1 ? '' : 's'} · ${filtered.length} submission${filtered.length === 1 ? '' : 's'}`;

        if (filtered.length === 0) {
            document.getElementById('all-submissions-container').innerHTML =
                '<div class="ocs__admin-submissions-empty">No submissions match these filters.</div>';
            return;
        }

        const tableHTML = [...assignments.values()]
            .sort((left, right) => left.name.localeCompare(right.name))
            .map(assignment => {
                const statuses = assignment.rows.reduce((counts, { submission }) => {
                    counts[getFilterStatus(submission)]++;
                    return counts;
                }, { pending: 0, late: 0, graded: 0 });
                const rowsHTML = assignment.rows.map(({ submission, idx }) => {
                    const final = isFinal(submission);
                    const pills = gradePills(submission, escapeHtml);
                    const gradeVal = submission.grade != null ? submission.grade : '';
                    const assignmentPoints = getAssignmentPoints(submission);
                    const feedbackVal = submission.feedback != null ? submission.feedback : '';
                    return `
                        <tr>
                            <td><strong>${escapeHtml(submission.submitterName || 'Unknown')}</strong></td>
                            <td>${renderContent(submission.content)}</td>
                            <td>${getStatusBadge(submission)}</td>
                            <td>
                                <input class="ocs__input ocs__admin-grade-input" type="number" min="0"
                                    ${assignmentPoints != null ? `max="${assignmentPoints}"` : ''} step="0.01"
                                    value="${escapeHtml(String(gradeVal))}"
                                    id="grade-input-${idx}"
                                    placeholder="${assignmentPoints != null ? `0–${assignmentPoints}` : 'Points'}"
                                    ${final ? 'readonly' : ''}>
                                ${pills ? `<div>${pills}</div>` : ''}
                            </td>
                            <td>
                                <textarea class="ocs__input ocs__admin-feedback-input" id="feedback-input-${idx}"
                                    rows="2" placeholder="Feedback" ${final ? 'readonly' : ''}>${escapeHtml(String(feedbackVal))}</textarea>
                            </td>
                            <td><div class="cell-clamp"${cellTitle(submission.comment)}>${submission.comment ? escapeHtml(submission.comment) : '<em style="color:#6b7280">No comment</em>'}</div></td>
                            <td><div class="cell-clamp"${cellTitle(submission.aiSummary)}>${renderAiSummary(submission)}</div></td>
                            <td>${renderQualityScore(submission)}</td>
                            <td>
                                <div class="submission-actions ocs__admin-submission-actions">
                                    ${final ? '' : `<button type="button" class="ocs__btn medium accent fill" onclick="saveGrade(${idx}, ${submission.id})">Save grade</button>
                                    <button type="button" class="ocs__btn small" title="Ask the AI to grade this again" onclick="aiRegrade(${idx}, ${submission.id})">AI re-grade</button>
                                    ${hasManualOverride(submission) ? `<button type="button" class="ocs__btn small" title="Remove the instructor grade so the AI grade applies" onclick="clearGrade(${idx}, ${submission.id})">Use AI grade</button>` : ''}`}
                                    <button type="button" class="ocs__btn small" onclick="showSubmissionHistory(${submission.id})">History</button>
                                    ${final ? '' : `<button type="button" class="ocs__btn small accent fill" onclick="openEditModal(${submission.id})">Edit</button>`}
                                    <button type="button" class="ocs__btn small alert-red fill ocs__admin-delete-submission"
                                        onclick="deleteSubmission(${submission.id}, ${idx})">Delete</button>
                                    <span id="grade-status-${idx}" class="ocs__admin-action-status"></span>
                                    <span id="delete-status-${idx}" class="ocs__admin-action-status"></span>
                                </div>
                            </td>
                        </tr>`;
                }).join('');

                return `
                    <section class="ocs__admin-assignment" aria-labelledby="admin-assignment-${escapeHtml(assignment.key)}">
                        <header class="ocs__admin-assignment-header">
                            <div>
                                <h3 id="admin-assignment-${escapeHtml(assignment.key)}">${escapeHtml(assignment.name)}</h3>
                                <p>${statuses.pending} pending · ${statuses.late} late · ${statuses.graded} graded</p>
                            </div>
                            <span>${assignment.rows.length} submission${assignment.rows.length === 1 ? '' : 's'}</span>
                        </header>
                        ${assignment.rows.some(({ submission }) => isFinal(submission)) ? `
                        <div class="ocs__callout">
                            Closed: these grades are final and in the gradebook. A re-grade request, similarity check
                            or petition now goes through a teacher review in the
                            <a href="${javaURI}/mvc/assignments/tracker" target="_blank" rel="noopener">assignment tracker</a>.
                        </div>` : ''}
                        <div class="ocs__admin-assignment-table ocs__table-wrap">
                            <table class="submissions-table ocs__table">
                                <thead><tr>
                                    <th>Student</th><th>Submission</th><th>Status</th><th>Grade</th>
                                    <th>Feedback</th><th>Comment</th><th>AI summary</th><th>Quality</th><th>Actions</th>
                                </tr></thead>
                                <tbody>${rowsHTML}</tbody>
                            </table>
                        </div>
                    </section>`;
            })
            .join('');

        document.getElementById('all-submissions-container').innerHTML = tableHTML;
    }

    function getFilterStatus(submission) {
        if (submission.grade !== null && submission.grade !== undefined) {
            return 'graded';
        } else if (submission.isLate) {
            return 'late';
        } else {
            return 'pending';
        }
    }

    function hideLoadingSpinners() {
        const myLoading = document.getElementById('my-submissions-loading');
        const allLoading = document.getElementById('all-submissions-loading');

        if (myLoading) myLoading.style.display = 'none';
        if (allLoading) allLoading.style.display = 'none';
    }

    function escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    function setupEditModal() {
        const modal = document.getElementById('submission-edit-modal');
        const form = document.getElementById('submission-edit-form');

        if (form) {
            form.addEventListener('submit', saveSubmissionEdit);
        }

        if (modal) {
            modal.querySelectorAll('[data-close-edit-modal]').forEach(button => {
                button.addEventListener('click', closeEditModal);
            });

            modal.addEventListener('keydown', (event) => {
                if (event.key === 'Escape' && !modal.classList.contains('hidden')) {
                    closeEditModal();
                }
            });
        }
    }

    // Initialize on load
    document.addEventListener('DOMContentLoaded', init);
</script>
{:/}

<!-- markdownlint-restore -->
