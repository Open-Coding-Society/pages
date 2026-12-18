---
layout: opencsplus
title: Analytics Dashboard
permalink: /analytics-dashboard
comments: false
active_tab: analytics
sidebar: grades_sidebar
sidebar_project: grades
opencsplus: true
---

<!-- markdownlint-capture -->
<!-- markdownlint-disable MD033 -->

{::nomarkdown}
<!-- Fonts loaded globally via head-custom.html -->
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/apexcharts/dist/apexcharts.css" />
<link rel="stylesheet" href="https://preline.co/assets/css/main.min.css" />
<!-- Font Awesome 6, the same build head-custom.html loads site-wide -->
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.7.2/css/all.min.css" referrerpolicy="no-referrer">
<div class="ocs__analytics-page">
    <div class="ocs__stack ocs__stack--wide">
        <!-- sections, one shown at a time (see showSection) -->
        <div id="tab-content-container" class="ocs__tabs-panels">

            <!-- OCS Analytics tab content -->
            <div id="tab-content-ocs-analytics" data-section="ocs-analytics" class="tab-content block ocs__tabs-panel">
                <div class="ocs__loading">
                    <div class="ocs__spinner"></div>
                    <p class="ocs__text">Loading OCS analytics...</p>
                </div>
            </div>

            <!-- GitHub Analytics tab content -->
            <div id="tab-content-github" data-section="github" class="tab-content hidden ocs__tabs-panel">
                <!-- Grid -->
                <div class="ocs__analytics-stat-grid">
                    <!-- Avatar Card -->
                    <div class="ocs__card ocs__analytics-avatar-card">
                        <img src="" alt="User Avatar" id="avatar" class="ocs__analytics-avatar" />
                    </div>

                    <!-- Profile Info Card -->
                    <div class="ocs__card ocs__analytics-profile-card">
                        <p class="ocs__analytics-eyebrow">GitHub Info (Trimester)</p>
                        <h3 id="username" class="ocs__analytics-stat-value ocs__analytics-card-spaced-sm">Loading...</h3>
                        <p id="profile-url" class="ocs__text ocs__analytics-fineprint">Profile URL: Loading...</p>
                        <p id="repos-url" class="ocs__text ocs__analytics-fineprint">Repos URL: Loading...</p>
                        <p id="public-repos" class="ocs__text ocs__analytics-fineprint">Public Repos: Loading...</p>
                        <p id="public-gists" class="ocs__text ocs__analytics-fineprint">Public Gists: Loading...</p>
                        <p id="followers" class="ocs__text ocs__analytics-fineprint">Followers: Loading...</p>
                        <p id="following" class="ocs__text ocs__analytics-fineprint">Following: Loading...</p>
                    </div>

                    <!-- Commits Card -->
                    <div class="ocs__card ocs__analytics-tile-card">
                        <p class="ocs__analytics-eyebrow ocs__analytics-eyebrow-row">
                            Commits
                            <a href="#" class="info-link" id="commits-info" title="Click for details">
                                <i class="fas fa-info-circle info-icon"></i>
                            </a>
                        </p>
                        <h3 id="commits-count" class="ocs__analytics-stat-value">Loading...</h3>
                    </div>

                    <!-- Issues Card -->
                    <div class="ocs__card ocs__analytics-tile-card">
                        <p class="ocs__analytics-eyebrow ocs__analytics-eyebrow-row">
                            Issues
                            <a href="#" class="info-link" id="issues-info" title="Click for details">
                                <i class="fas fa-info-circle info-icon"></i>
                            </a>
                        </p>
                        <h3 id="issues-count" class="ocs__analytics-stat-value">Loading...</h3>
                    </div>

                    <!-- Pull Requests Card -->
                    <div class="ocs__card ocs__analytics-tile-card">
                        <p class="ocs__analytics-eyebrow ocs__analytics-eyebrow-row">
                            Pull Requests
                            <a href="#" class="info-link" id="prs-info" title="Click for details">
                                <i class="fas fa-info-circle info-icon"></i>
                            </a>
                        </p>
                        <h3 id="prs-count" class="ocs__analytics-stat-value">Loading...</h3>
                    </div>

                    <!-- Lines Changed Card -->
                    <div class="ocs__card ocs__analytics-tile-card">
                        <p class="ocs__analytics-eyebrow">Lines Changed</p>
                        <h3 id="lines-changed" class="ocs__analytics-stat-value">Loading...</h3>
                    </div>
                </div>

                <!-- Commits Over Time Graph -->
                <div class="ocs__card ocs__analytics-card-spaced">
                    <p class="ocs__analytics-eyebrow ocs__analytics-card-spaced-sm">Commits Over Time</p>

                    <div class="ocs__analytics-commits-layout">

                        <!-- Time Period Sidebar -->
                        <div class="ocs__analytics-period-sidebar">
                            <p class="ocs__analytics-eyebrow">Time Period</p>

                            <div id="commit-period-options" class="ocs__analytics-period-options">
                            </div>
                        </div>

                        <!-- Chart -->
                        <div class="ocs__analytics-chart-col">
                            <div id="commit-period-label" class="ocs__text ocs__analytics-card-spaced-sm">
                                All Time
                            </div>

                            <div id="commits-over-time-chart"></div>
                        </div>

                    </div>
                </div>

                <!-- Every Open-Coding-Society repository, with your commits in each (js/analytics/org-repos.js) -->
                <div class="ocs__card ocs__analytics-card-spaced">
                    <p class="ocs__analytics-eyebrow">Open-Coding-Society Repositories</p>
                    <p id="org-repos-status" class="ocs__text ocs__analytics-fineprint" role="status">Loading the Open-Coding-Society repositories...</p>
                    <div class="ocs__table-wrap ocs__analytics-repo-list">
                        <table class="ocs__table ocs__table--list">
                            <thead>
                                <tr>
                                    <th scope="col">Repository</th>
                                    <th scope="col" class="ocs__analytics-num">Your commits</th>
                                    <th scope="col" class="ocs__analytics-num">Lines</th>
                                    <th scope="col">Last push</th>
                                </tr>
                            </thead>
                            <tbody id="org-repos-body"></tbody>
                        </table>
                    </div>
                </div>

                <!-- Commit Cards Container -->
                <div id="commitCardsContainer" class="ocs__analytics-commit-cards ocs__analytics-card-spaced"></div>
            </div>

            <!-- Grade Predictor tab content -->
            <div id="tab-content-grade" data-section="grade" class="tab-content hidden ocs__tabs-panel">
                <h2 class="ocs__section-title ocs__analytics-page-title">Grade Predictor</h2>
                <div class="ocs__grid--col2">
                    <!-- Left: Technical analytics -->
                    <div class="ocs__card ocs__analytics-flex-card">
                        <h3 class="ocs__analytics-card-heading ocs__analytics-heading-blue">Technical Analytics</h3>
                        <p class="ocs__text ocs__analytics-card-desc">
                            Predict your grade based on your GitHub activity (commits, PRs, issues, code changes, etc).
                        </p>
                        <div class="ocs__analytics-card-desc">
                            <p class="ocs__text ocs__analytics-fineprint ocs__analytics-card-spaced-sm">
                                <strong>How is this grade calculated?</strong><br>
                                The technical grade uses a weighted formula based on your GitHub stats:
                            </p>
                            <pre class="ocs__analytics-formula">
score += commits * 2
score += additions * 0.15
score += deletions * 0.1
score += prs * 3
score += issues * 1.5
score += repos * 1.2
score += gists * 0.5
                            </pre>
                            <p class="ocs__text ocs__analytics-fineprint">
                                This formula rewards a mix of code contributions, collaboration, and repository activity.
                            </p>
                        </div>
                        <button id="predictTechGradeBtn" class="ocs__btn accent fill medium ocs__analytics-card-spaced-sm">
                            Predict Grade
                        </button>
                        <p id="techGradeResult" class="ocs__analytics-result-text"></p>
                    </div>

                    <!-- Right: Evaluation matrix -->
                    <div class="ocs__card ocs__analytics-flex-card">
                        <h3 class="ocs__analytics-card-heading ocs__analytics-heading-green">Evaluation Matrix</h3>
                        <p class="ocs__text ocs__analytics-card-desc">
                            Adjust each slider to reflect your self-assessment or teacher's assessment for each skill (1 = lowest, 5 = highest).
                        </p>
                        <form id="smart-grade-form" class="ocs__grid--col2 ocs__analytics-slider-form">
                            <div>
                                <label for="slider-attendance" class="ocs__label">Attendance</label>
                                <input type="range" id="slider-attendance" name="attendance" min="1" max="5" value="4" class="ocs__analytics-full-width" />
                                <span class="ocs__analytics-fineprint">Value: <span id="val-attendance">4</span></span>
                            </div>
                            <div>
                                <label for="slider-work_habits" class="ocs__label">Work Habits</label>
                                <input type="range" id="slider-work_habits" name="work_habits" min="1" max="5" value="5" class="ocs__analytics-full-width" />
                                <span class="ocs__analytics-fineprint">Value: <span id="val-work_habits">5</span></span>
                            </div>
                            <div>
                                <label for="slider-behavior" class="ocs__label">Behavior</label>
                                <input type="range" id="slider-behavior" name="behavior" min="1" max="5" value="4" class="ocs__analytics-full-width" />
                                <span class="ocs__analytics-fineprint">Value: <span id="val-behavior">4</span></span>
                            </div>
                            <div>
                                <label for="slider-timeliness" class="ocs__label">Timeliness</label>
                                <input type="range" id="slider-timeliness" name="timeliness" min="1" max="5" value="5" class="ocs__analytics-full-width" />
                                <span class="ocs__analytics-fineprint">Value: <span id="val-timeliness">5</span></span>
                            </div>
                            <div>
                                <label for="slider-tech_sense" class="ocs__label">Tech Sense</label>
                                <input type="range" id="slider-tech_sense" name="tech_sense" min="1" max="5" value="4" class="ocs__analytics-full-width" />
                                <span class="ocs__analytics-fineprint">Value: <span id="val-tech_sense">4</span></span>
                            </div>
                            <div>
                                <label for="slider-tech_talk" class="ocs__label">Tech Talk</label>
                                <input type="range" id="slider-tech_talk" name="tech_talk" min="1" max="5" value="4" class="ocs__analytics-full-width" />
                                <span class="ocs__analytics-fineprint">Value: <span id="val-tech_talk">4</span></span>
                            </div>
                            <div>
                                <label for="slider-tech_growth" class="ocs__label">Tech Growth</label>
                                <input type="range" id="slider-tech_growth" name="tech_growth" min="1" max="5" value="5" class="ocs__analytics-full-width" />
                                <span class="ocs__analytics-fineprint">Value: <span id="val-tech_growth">5</span></span>
                            </div>
                            <div>
                                <label for="slider-advocacy" class="ocs__label">Advocacy</label>
                                <input type="range" id="slider-advocacy" name="advocacy" min="1" max="5" value="4" class="ocs__analytics-full-width" />
                                <span class="ocs__analytics-fineprint">Value: <span id="val-advocacy">4</span></span>
                            </div>
                            <div>
                                <label for="slider-communication" class="ocs__label">Communication</label>
                                <input type="range" id="slider-communication" name="communication" min="1" max="5" value="5" class="ocs__analytics-full-width" />
                                <span class="ocs__analytics-fineprint">Value: <span id="val-communication">5</span></span>
                            </div>
                            <div>
                                <label for="slider-integrity" class="ocs__label">Integrity</label>
                                <input type="range" id="slider-integrity" name="integrity" min="1" max="5" value="5" class="ocs__analytics-full-width" />
                                <span class="ocs__analytics-fineprint">Value: <span id="val-integrity">5</span></span>
                            </div>
                            <div>
                                <label for="slider-organization" class="ocs__label">Organization</label>
                                <input type="range" id="slider-organization" name="organization" min="1" max="5" value="4" class="ocs__analytics-full-width" />
                                <span class="ocs__analytics-fineprint">Value: <span id="val-organization">4</span></span>
                            </div>
                        </form>
                        <label for="forecastGuess" class="ocs__label">
                            Before you predict, what grade do you expect? (optional, %)
                        </label>
                        <input type="number" id="forecastGuess" min="0" max="100" step="1" placeholder="e.g. 88"
                            class="ocs__input ocs__analytics-card-spaced-sm" style="max-width: 8rem;" />
                        <button id="smartPredictBtn" class="ocs__btn accent fill medium">
                            Smart Predict Grade
                        </button>
                        <p id="userGrade" class="ocs__analytics-result-text ocs__analytics-card-spaced-sm"></p>
                        <p id="forecastSaved" class="ocs__analytics-fineprint" hidden>
                            Forecast saved. See how your guesses compare over time in your
                            <a href="{{ site.baseurl }}/retrospective#forecast">Retrospective</a>.
                        </p>
                    </div>
                </div>

                <!-- Grade Calculator, rendered by the Grades project module -->
                <div id="grade-calculator-root" style="margin-top: 2rem;"></div>


                <!-- Help content -->
                <div class="ocs__analytics-card-spaced">
                    <h2 class="ocs__analytics-help-title ocs__analytics-heading-blue">Analytics Help</h2>
                    <details>
                        <summary class="ocs__analytics-help-summary ocs__analytics-heading-blue">Click to expand help</summary>
                        <div class="ocs__analytics-help-callout">
                            <p class="ocs__analytics-card-spaced-sm">
                                <strong>What is this dashboard?</strong>
                                <br>
                                <i>Making the portfolio easier to use with clickable contributions, better stats, and simple access to your profile so coders can show their work.</i>
                                <br>
                                This dashboard provides real-time analytics and grade predictions based on your GitHub activity. It uses a secure backend API to fetch your contributions, pull requests, issues, and more, then visualizes them for both students and admins.
                            </p>
                            <p>
                                <strong>Why use it?</strong>
                                <br>
                                - Get accurate, up-to-date insights into your coding activity.<br>
                                - Predict your grade based on real engagement.<br>
                                - Admins can review and compare user contributions.
                            </p>
                        </div>

                        <h3 class="ocs__analytics-help-subheading ocs__analytics-heading-blue">How It Works</h3>
                        <ul class="ocs__analytics-help-list">
                            <li>All API endpoints are <span class="ocs__analytics-heading-blue">JWT-secured</span> using <code>@token_required</code>.</li>
                            <li>Data is fetched from GitHub using both REST and GraphQL APIs for maximum detail.</li>
                        </ul>

                        <h3 class="ocs__analytics-help-subheading ocs__analytics-heading-blue">Grade Prediction Logic</h3>
                        <div class="ocs__analytics-card-spaced-sm">
                            <p>The dashboard predicts your grade using two models:</p>
                            <ul class="ocs__analytics-help-list">
                                <li><strong>Basic:</strong> Based only on commit count.</li>
                                <li><strong>Smart:</strong> Uses a weighted formula including commits, additions, deletions, PRs, issues, repos, and gists.</li>
                            </ul>
                            <p>The final score is mapped to a letter grade (A, B, C, F) based on thresholds.</p>
                        </div>
                    </details>
                </div>
            </div>

            <div id="tab-content-skill-passport" data-section="skill-passport" class="tab-content hidden ocs__tabs-panel">
                <div class="ocs__analytics-card-spaced-sm">
                    <h2 class="ocs__section-title">Skill Passport</h2>
                    <p class="ocs__text ocs__analytics-fineprint">Your skill levels and growth across projects</p>
                </div>

                <!-- empty state -->
                <div id="passport-empty" class="hidden ocs__analytics-empty-state">
                    <p class="ocs__analytics-empty-title">No snapshots yet.</p>
                    <p class="ocs__text ocs__analytics-fineprint">Go to your profile page and log your skills after completing a project.</p>
                </div>

                <!-- loading state -->
                <div id="passport-loading" class="ocs__loading">
                    <div class="ocs__spinner"></div>
                    <p class="ocs__text">Loading your passport...</p>
                </div>

                <!-- charts -->
                <div id="passport-charts" class="hidden">
                    <!-- current skills -->
                    <div class="ocs__grid--col2 ocs__analytics-card-spaced-sm">
                        <div class="ocs__card">
                            <h3 class="ocs__analytics-eyebrow ocs__analytics-card-spaced-sm">Current Skills</h3>
                            <div id="chart-radar"></div>
                        </div>

                        <!-- latest snapshot summary -->
                        <div class="ocs__card">
                            <h3 class="ocs__analytics-eyebrow ocs__analytics-card-spaced-sm">Latest Snapshot</h3>
                            <div id="passport-latest" class="ocs__analytics-column"></div>
                        </div>
                    </div>

                    <!-- growth over time -->
                    <div class="ocs__card">
                        <h3 class="ocs__analytics-eyebrow ocs__analytics-card-spaced-sm">Growth Over Time</h3>
                        <div id="chart-line"></div>
                    </div>

                    <!-- Skill Recommendation Card -->
                    <div class="ocs__card ocs__analytics-card-spaced-sm">

                        <div class="ocs__card-header">
                            <h3 class="ocs__analytics-eyebrow">
                                AI Skill Recommendation
                            </h3>

                            <!-- Badge -->
                            <span class="ocs__badge">
                                Personalized Insight
                            </span>
                        </div>

                        <div id="skill-recommendation" class="ocs__text">
                            Loading recommendation...
                        </div>

                    </div>
                </div>
            </div>

        </div>
    </div>
</div>

<!-- Modal for info details -->
<div id="dataModal" class="hidden ocs__modal" aria-hidden="true" role="dialog" aria-modal="true">
    <div class="ocs__modal-card ocs__modal-card--wide ocs__analytics-modal-card">
        <span class="close ocs__btn ocs__btn--icon small ocs__modal-close" title="Close modal">&times;</span>
        <div class="ocs__analytics-modal-body">
            <pre id="modalData" class="ocs__analytics-modal-pre"></pre>
        </div>
        <button id="modal-load-more" class="ocs__btn accent fill small" style="display:none;">
            Load More
        </button>
    </div>
</div>


                <!-- Required plugins -->
                <script src="https://cdn.jsdelivr.net/npm/preline/dist/index.js"></script>
                <script src="https://cdn.jsdelivr.net/npm/lodash/lodash.min.js"></script>
                <script src="https://cdn.jsdelivr.net/npm/apexcharts/dist/apexcharts.min.js"></script>
                <script src="https://cdn.jsdelivr.net/npm/preline/dist/helper-apexcharts.js"></script>

                <!-- Analytics JS -->
                <script type="module">
    import { pythonURI, javaURI, fetchOptions } from '{{ site.baseurl }}/assets/js/api/config.js';
    import { initOCSAnalyticsDashboard } from '{{ site.baseurl }}/assets/js/projects/grades/ocs-analytics-dashboard.js';
    import { recordForecast } from '{{ site.baseurl }}/assets/js/projects/grades/analytics/forecast-retrospective.js';
    import { initGradeCalculator } from '{{ site.baseurl }}/assets/js/projects/grades/analytics/grade-calculator.js';
    import { OCS_ORG, loadOrgRepos, repoActivity, repoStatusText, repoRowsHtml } from '{{ site.baseurl }}/assets/js/projects/grades/analytics/org-repos.js';
    import { followSectionHash } from '{{ site.baseurl }}/assets/js/pages/viewer/section-navigation.js';

    // Under the predictor: the student's own Grade Calculator (scores copied from their gradebook, plus
    // what-ifs). Each Smart Predict is logged for the Forecast Retrospective on the Retrospective page.
    let gradeCalculatorStarted = false;

    async function showGradeCalculator() {
        if (gradeCalculatorStarted) return;
        gradeCalculatorStarted = true;
        await initGradeCalculator(document.getElementById("grade-calculator-root"));
    }

    async function logForecast(sliderValues, modelGrade) {
        const guessInput = document.getElementById("forecastGuess");
        const guess = guessInput && guessInput.value !== "" ? Number(guessInput.value) : null;
        const saved = await recordForecast(sliderValues, Math.min(100, Math.max(0, modelGrade)), guess);
        if (saved) {
            if (guessInput) guessInput.value = "";
            document.getElementById("forecastSaved").hidden = false;
        }
    }

    // ===== Commits Over Time: sprint periods from the school calendar =====
    // Sprints and breaks come from _data/school_calendar.yml, so new sprint
    // tabs appear as the dates pass without editing this page.
    const SCHOOL_CALENDAR = {{ site.data.school_calendar | jsonify }};
    const DAY_MS = 86400000;

    const localDateKey = (date) =>
        `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

    const formatDate = (date) =>
        date.toLocaleDateString(undefined, {
            month: "short",
            day: "numeric"
        });

    // Sprints come from the "Sprint N ..." notes in _data/school_calendar.yml.
    // A sprint runs until the day before the next one starts (breaks included),
    // and only sprints that have started get a tab; the current one ends today.
    const dateFromKey = (key) => {
        const [year, month, day] = String(key).split("-").map(Number);
        return new Date(year, month - 1, day);
    };

    function buildCommitPeriods(calendar, today) {
        const now = new Date(today.getFullYear(), today.getMonth(), today.getDate());
        const weeks = Object.values(calendar.weeks || {})
            .filter((week) => week && week.monday)
            .sort((a, b) => String(a.monday).localeCompare(String(b.monday)));
        const yearEnd = dateFromKey(calendar.last_day);

        const starts = [];
        weeks.forEach((week) => {
            const match = /Sprint\s+(\d+)/i.exec(week.notes || "");
            if (match && !starts.some((s) => s.number === Number(match[1]))) {
                starts.push({ number: Number(match[1]), start: dateFromKey(week.monday) });
            }
        });

        const sprints = starts
            .map(({ number, start }, index) => {
                const next = starts[index + 1];
                const scheduledEnd = next
                    ? new Date(next.start.getFullYear(), next.start.getMonth(), next.start.getDate() - 1)
                    : yearEnd;
                const current = start <= now && now <= scheduledEnd;
                return {
                    id: `sprint-${number}`,
                    label: `Sprint ${number}`,
                    start,
                    end: current ? now : scheduledEnd,
                    current
                };
            })
            .filter((sprint) => sprint.start <= now);

        return [
            { id: "all", label: "All Time", start: dateFromKey(weeks[0].monday), end: now < yearEnd ? now : yearEnd, current: false },
            ...sprints
        ];
    }

    async function renderCommitsOverTimeChart(commitsArray) {
        const container = document.getElementById("commits-over-time-chart");
        const optionsEl = document.getElementById("commit-period-options");
        const labelEl = document.getElementById("commit-period-label");

        if (!container) return;

        // Group commits by local calendar day.
        // Only days that actually contain commits are added to the graph.
        const commitsByDay = {};

        commitsArray.forEach((commit) => {
            if (!commit.date) return;

            const date = new Date(commit.date);
            if (isNaN(date.getTime())) return;

            const key = localDateKey(date);
            commitsByDay[key] = (commitsByDay[key] || 0) + 1;
        });

        const commitDates = Object.keys(commitsByDay)
            .sort()
            .map(dateFromKey);

        const periods = buildCommitPeriods(SCHOOL_CALENDAR, new Date());

        const countCommits = (start, end) => {
            return commitDates.reduce((total, date) => {
                return date >= start && date <= end
                    ? total + (commitsByDay[localDateKey(date)] || 0)
                    : total;
            }, 0);
        };

        function draw(period) {
            // Always include the first day of the selected period, even if there
            // were zero commits that day. After that, only show days that
            // actually contain commits.
            const periodCommitDates = [
                period.start,
                ...commitDates.filter((date) =>
                    date >= period.start && date <= period.end
                )
            ].filter((date, index, dates) =>
                index === dates.findIndex(d => localDateKey(d) === localDateKey(date))
            );

            const totalCommits = periodCommitDates.reduce(
                (total, date) => total + (commitsByDay[localDateKey(date)] || 0),
                0
            );

            if (labelEl) {
                if (period.id === "all") {
                    labelEl.textContent = `All Time · ${formatDate(period.start)} – ${formatDate(period.end)} · ${totalCommits} commits`;
                } else {
                    const range = period.current
                        ? `${formatDate(period.start)} – today`
                        : `${formatDate(period.start)} – ${formatDate(period.end)}`;
                    labelEl.textContent = `${period.label} · ${range} · ${totalCommits} commits`;
                }
            }

            if (periodCommitDates.length === 0) {
                container.innerHTML = '<p class="text-sm text-neutral-400 py-8">No commits during this time period.</p>';
                if (window.commitsOverTimeChart) {
                    window.commitsOverTimeChart.destroy();
                    window.commitsOverTimeChart = null;
                }
                return;
            }

            // Categorical x-axis shows the first day of the period plus only
            // the days where commits were actually made.
            const categories = periodCommitDates.map(formatDate);
            const data = periodCommitDates.map(
                (date) => commitsByDay[localDateKey(date)] || 0
            );

            const options = {
                series: [{
                    name: "Commits",
                    data
                }],

                chart: {
                    type: "line",
                    height: 300,
                    toolbar: { show: false },
                    background: "transparent"
                },

                colors: ["#60a5fa"],

                xaxis: {
                    categories,
                    labels: {
                        style: { colors: "#9ca3af" },
                        rotate: 0,
                        hideOverlappingLabels: true
                    }
                },

                yaxis: {
                    min: 0,
                    forceNiceScale: true,
                    labels: {
                        style: { colors: "#9ca3af" }
                    }
                },

                stroke: {
                    width: 2,
                    curve: "smooth"
                },

                markers: {
                    size: 4
                },

                grid: {
                    borderColor: "#374151"
                },

                theme: {
                    mode: "dark"
                },

                tooltip: {
                    theme: "dark",
                    x: {
                        formatter: (_, { dataPointIndex }) =>
                            categories[dataPointIndex]
                    },
                    y: {
                        formatter: (value) =>
                            `${value} commit${value === 1 ? "" : "s"}`
                    }
                }
            };

            if (window.commitsOverTimeChart) {
                window.commitsOverTimeChart.destroy();
            }

            window.commitsOverTimeChart = new ApexCharts(container, options);
            window.commitsOverTimeChart.render();
        }

        const BTN_BASE =
            "px-3 py-2 rounded-lg text-sm text-left whitespace-nowrap transition border ";
        const BTN_ON =
            BTN_BASE + "border-blue-500 bg-blue-600 text-white";
        const BTN_OFF =
            BTN_BASE + "border-neutral-700 bg-neutral-900 text-neutral-300 hover:bg-neutral-700 hover:text-white";

        function select(id) {
            window.selectedCommitPeriod = id;

            optionsEl?.querySelectorAll("button").forEach((button) => {
                button.className = button.dataset.period === id
                    ? BTN_ON
                    : BTN_OFF;
            });

            const selectedPeriod =
                periods.find((period) => period.id === id) || periods[0];

            draw(selectedPeriod);
        }

        if (optionsEl) {
            optionsEl.innerHTML = "";

            periods.forEach((period) => {
                const button = document.createElement("button");
                button.type = "button";
                button.dataset.period = period.id;
                button.className = BTN_OFF;
                button.textContent = period.label;
                button.addEventListener("click", () => select(period.id));
                optionsEl.appendChild(button);
            });
        }

        select(
            periods.some((period) => period.id === window.selectedCommitPeriod)
                ? window.selectedCommitPeriod
                : (periods.find((period) => period.current)?.id || "all")
        );
    }

    const userProfileUrl = `${pythonURI}/api/analytics/github/user`;
    const commitsUrl = `${pythonURI}/api/analytics/github/user/commits`;
    const prsUrl = `${pythonURI}/api/analytics/github/user/prs`;
    const issuesUrl = `${pythonURI}/api/analytics/github/user/issues`;
    // Flask's token-backed proxy, used only when GitHub's signed-out limit stops the browser's own list.
    const orgReposUrl = `${pythonURI}/api/analytics/github/org/${OCS_ORG}/repos`;

    let springUserId = null;
    let hasExistingStudentEval = false;

    // Initialize OCS Analytics Dashboard
    initOCSAnalyticsDashboard(pythonURI, javaURI, fetchOptions).catch(e => {
        console.warn('OCS Analytics dashboard failed to initialize:', e);
    });

    async function getUserIdSpring() {
        if (springUserId) return springUserId;
        try {
            const pyRes = await fetch(`${pythonURI}/api/id`, fetchOptions);
            if (!pyRes.ok) throw new Error("Failed to fetch Python ID");
            const pyData = await pyRes.json();
            const uid = pyData.uid;

            const javaRes = await fetch(`${javaURI}/api/person/uid/${uid}`, fetchOptions);
            if (!javaRes.ok) throw new Error("Failed to fetch user from Spring");
            const person = await javaRes.json();

            if (!person || person.uid !== uid) throw new Error("User not found in Spring");

            springUserId = person.id;
            return springUserId;
        } catch (e) {
            console.error("Error getting Spring User ID:", e);
            return null;
        }
    }

    async function loadStudentEvaluation() {
        const id = await getUserIdSpring();
        if (!id) return;

        try {
            const res = await fetch(`${javaURI}/api/student-evaluation/get/${id}`, fetchOptions);
            if (res.ok) {
                const json = await res.json();
                const data = json.evaluation || json;
                if (data) {
                    hasExistingStudentEval = true;

                    const apiToSliderKey = {
                        attendance: "attendance",
                        workHabits: "work_habits",
                        behavior: "behavior",
                        timeliness: "timeliness",
                        techSense: "tech_sense",
                        techTalk: "tech_talk",
                        techGrowth: "tech_growth",
                        advocacy: "advocacy",
                        communication: "communication",
                        integrity: "integrity",
                        organization: "organization"
                    };

                    Object.keys(apiToSliderKey).forEach(apiKey => {
                        const sliderKey = apiToSliderKey[apiKey];
                        let val = 4;
                        if (typeof data[apiKey] !== "undefined") val = data[apiKey];
                        else if (typeof data[sliderKey] !== "undefined") val = data[sliderKey];

                        const slider = document.getElementById(`slider-${sliderKey}`);
                        const label = document.getElementById(`val-${sliderKey}`);
                        if (slider) {
                            slider.value = val;
                            if (label) label.textContent = val;
                        }
                    });
                }
            }
        } catch (e) {
            console.error("Error loading student evaluation:", e);
        }
    }

    // Smart Predict Button Handler
    const smartPredictBtn = document.getElementById("smartPredictBtn");
    smartPredictBtn.onclick = async () => {
        const userGradeEl = document.getElementById("userGrade");
        userGradeEl.textContent = "Processing...";

        const id = await getUserIdSpring();
        if (!id) {
            userGradeEl.textContent = "Error: Could not identify user.";
            return;
        }

        const fields = [
            "attendance", "work_habits", "behavior", "timeliness", "tech_sense",
            "tech_talk", "tech_growth", "advocacy", "communication", "integrity", "organization"
        ];
        const body = { "user_id": id };
        fields.forEach(f => {
            body[f] = Number(document.getElementById(`slider-${f}`).value);
        });

        try {
            let res;
            if (hasExistingStudentEval) {
                res = await fetch(`${javaURI}/api/student-evaluation/update/${id}`, {
                    ...fetchOptions,
                    method: 'PUT',
                    body: JSON.stringify(body)
                });
            } else {
                res = await fetch(`${javaURI}/api/student-evaluation/post`, {
                    ...fetchOptions,
                    method: 'POST',
                    body: JSON.stringify(body)
                });
            }

            if (res.ok) {
                hasExistingStudentEval = true;
                userGradeEl.textContent = "Evaluation saved. Predicting...";
            } else {
                console.error("Failed to save evaluation");
            }
        } catch (e) {
            console.error("Error saving evaluation:", e);
        }

        try {
            await fetch(`${javaURI}/api/grade-prediction/train`, fetchOptions);
        } catch (error) {
            console.error("Error with training:", error);
        }

        try {
            const predict = await fetch(`${javaURI}/api/grade-prediction/predict`, {
                ...fetchOptions,
                method: 'POST',
                body: JSON.stringify(body)
            });
            const data = await predict.json();
            userGradeEl.textContent = `Saved & Smart Grade: ${data.predicted_final_grade || 'N/A'}`;
            if (typeof data.predicted_final_grade === 'number') {
                await logForecast(body, data.predicted_final_grade);
            }
        } catch (error) {
            console.error("Error fetching prediction:", error);
            userGradeEl.textContent = "Saved, but error predicting grade.";
        }
    };

    // Update slider value labels live
    document.addEventListener('DOMContentLoaded', function () {
        [
            "attendance", "work_habits", "behavior", "timeliness", "tech_sense",
            "tech_talk", "tech_growth", "advocacy", "communication", "integrity", "organization"
        ].forEach(f => {
            const slider = document.getElementById(`slider-${f}`);
            const label = document.getElementById(`val-${f}`);
            if (slider && label) {
                slider.addEventListener('input', () => { label.textContent = slider.value; });
            }
        });
    });

    // Each GitHub request fills its own cards. One that fails marks only those cards
    // "Unavailable", instead of leaving the whole page on "Loading..." behind an alert.
    async function getJson(url) {
        const res = await fetch(url, fetchOptions);
        if (!res.ok) throw new Error(`${url} returned ${res.status}`);
        return res.json();
    }

    function markUnavailable(ids) {
        ids.forEach((id) => {
            const el = document.getElementById(id);
            if (el) el.textContent = "Unavailable";
        });
    }

    // Each card fills in as soon as its own request returns, so the slow commits read doesn't hold up the rest.
    async function fetchData() {
        const load = (url) => getJson(url).catch((e) => {
            console.error("Error fetching GitHub data:", e);
            return null;
        });
        const commitsLoaded = load(commitsUrl);
        await Promise.all([
            load(userProfileUrl).then(renderProfile),
            load(issuesUrl).then(renderIssues),
            load(prsUrl).then(renderPrs),
            commitsLoaded.then(renderCommits),
            loadOrgRepoTable(commitsLoaded),
        ]);
    }

    // The repository table shows as soon as the list arrives, and fills in the commit counts
    // when the (slower) commits read returns. It never stays blank: a failure is said in the status line.
    async function loadOrgRepoTable(commitsLoaded) {
        let loaded;
        try {
            loaded = await loadOrgRepos({ org: OCS_ORG, fallback: () => getJson(orgReposUrl) });
        } catch (e) {
            console.error("Error listing the organization's repositories:", e);
            loaded = { repos: null, source: "none", problem: "failed" };
        }
        let commitsData;
        const show = () => {
            const commits = commitsData ? (commitsData.details_of_commits || []) : null;
            const activity = loaded.repos ? repoActivity(loaded.repos, commits, OCS_ORG) : null;
            document.getElementById("org-repos-status").textContent = repoStatusText(loaded, activity, commitsData, OCS_ORG);
            document.getElementById("org-repos-body").innerHTML = activity ? repoRowsHtml(activity.rows) : "";
        };
        show();
        commitsData = await commitsLoaded;
        show();
    }

    function renderProfile(userProfile) {
        if (userProfile) {
            const username = userProfile.login || "N/A";
            const avatarUrl = userProfile.avatar_url || "";
            const profileUrl = userProfile.html_url || "#";
            const reposUrl = userProfile.repos_url || "#";

            // Fill in profile info
            document.getElementById("avatar").src = avatarUrl;
            document.getElementById("username").textContent = `Username: ${username}`;
            document.getElementById("profile-url").innerHTML = `Profile URL: <a href="${profileUrl}" target="_blank" class="text-blue-400 hover:underline">${profileUrl}</a>`;
            document.getElementById("repos-url").innerHTML = `Repos URL: <a href="${reposUrl}" target="_blank" class="text-blue-400 hover:underline">${reposUrl}</a>`;
            document.getElementById("public-repos").textContent = `Public Repos: ${userProfile.public_repos || 0}`;
            document.getElementById("public-gists").textContent = `Public Gists: ${userProfile.public_gists || 0}`;
            document.getElementById("followers").textContent = `Followers: ${userProfile.followers || 0}`;
            document.getElementById("following").textContent = `Following: ${userProfile.following || 0}`;
        } else {
            markUnavailable(["username", "profile-url", "repos-url", "public-repos", "public-gists", "followers", "following"]);
        }
    }

    function renderIssues(issuesData) {
        if (issuesData) {
            document.getElementById("issues-count").textContent = (issuesData.issues || []).length;
            setupInfoModal("issues-info", issuesData);
        } else {
            markUnavailable(["issues-count"]);
        }
    }

    function renderPrs(prsData) {
        if (prsData) {
            document.getElementById("prs-count").textContent = (prsData.pull_requests || []).length;
            setupInfoModal("prs-info", prsData);
        } else {
            markUnavailable(["prs-count"]);
        }
    }

    async function renderCommits(commitsData) {
        if (!commitsData) {
            markUnavailable(["commits-count", "lines-changed"]);
            return;
        }
        try {
            const commitsArray = commitsData.details_of_commits || [];
            const commitsCount = commitsData.total_commit_contributions || 0;
            const totalAdditions = commitsData.total_lines_added || 0;
            const totalDeletions = commitsData.total_lines_deleted || 0;

            document.getElementById("lines-changed").textContent = `+${totalAdditions} / -${totalDeletions}`;
            document.getElementById("commits-count").textContent = commitsCount;

            // Commits over time chart (sprints computed from calendar breaks)
            await renderCommitsOverTimeChart(commitsArray);

            // Clear commit cards container
            const commitCardsContainer = document.getElementById("commitCardsContainer");
            commitCardsContainer.innerHTML = "";

            // Show the 15 most recent commits
            commitsArray.slice(0, 15).forEach((commit) => {
                const card = document.createElement("div");
                card.className = "flex flex-col border shadow-2xs rounded-xl bg-neutral-800 border-neutral-700 p-4";

                card.innerHTML = `
                    <h4 class="text-sm font-medium mb-1"></h4>
                    <p class="text-xs mb-1">
                        <strong>Message:</strong>
                        <a target="_blank" class="text-blue-400 hover:underline"></a>
                    </p>
                    <p class="text-xs mb-1"><strong>Date:</strong> ${new Date(commit.date).toLocaleString() || "Unknown"}</p>
                    <p class="text-xs mb-1">
                        <span class="text-green-400">+${commit.additions || 0}</span>
                        /
                        <span class="text-red-400">-${commit.deletions || 0}</span>
                    </p>
                `;
                // Commit text is shown as text, so a message like "Use <details>" isn't parsed as HTML.
                card.querySelector("h4").textContent = commit.repository || "Unknown Repo";
                const link = card.querySelector("a");
                link.href = commit.url || "#";
                link.textContent = commit.message || "No message";
                commitCardsContainer.appendChild(card);
            });

            // Tech Grade Prediction Button
            const predictTechGradeBtn = document.getElementById("predictTechGradeBtn");
            if (predictTechGradeBtn) {
                predictTechGradeBtn.onclick = () => {
                    const grade = calculateGradeFromCommits(commitsCount);
                    const techResult = document.getElementById("techGradeResult");
                    if (techResult) techResult.textContent = `Grade based on commits: ${grade}`;
                };
            }

            // Info link to show modal details
            setupInfoModal("commits-info", commitsData);

        } catch (error) {
            console.error("Error showing GitHub commits:", error);
        }
    }

    function calculateGradeFromCommits(commitCount) {
        if (commitCount > 20) return "90% (A)";
        if (commitCount >= 10) return "85% (B)";
        if (commitCount >= 5) return "75% (C)";
        return "55% (F)";
    }
    async function loadSkillPassport() {
        const loading = document.getElementById('passport-loading');
        const empty = document.getElementById('passport-empty');
        const charts = document.getElementById('passport-charts');

        try {
            const res = await fetch(`${pythonURI}/api/user/skill-passport`, fetchOptions);
            if (!res.ok) throw new Error('Failed to fetch passport');
            const data = await res.json();

            const history = data.history || [];

            loading.classList.add('hidden');

            if (history.length === 0) {
                empty.classList.remove('hidden');
                return;
            }

            charts.classList.remove('hidden');

            const latest = data.current_skills;
            const skills = ['coding_ability', 'collaboration', 'problem_solving', 'initiative'];
            const skillLabels = ['Coding Ability', 'Collaboration', 'Problem Solving', 'Initiative'];

            // latest snapshot summary cards
            const latestEl = document.getElementById('passport-latest');
            latestEl.innerHTML = skills.map((s, i) => `
                <div class="flex items-center justify-between">
                    <span class="text-sm text-neutral-300">${skillLabels[i]}</span>
                    <div class="flex items-center gap-2">
                        <div class="w-32 h-2 bg-neutral-700 rounded-full overflow-hidden">
                            <div class="h-2 bg-indigo-500 rounded-full" style="width: ${(latest[s] / 6) * 100}%"></div>
                        </div>
                        <span class="text-sm font-semibold text-indigo-400">${latest[s]}/6</span>
                    </div>
                </div>
            `).join('');

            // radar chart - current skills
            const radarOptions = {
                series: [{
                    name: 'Current Skills',
                    data: skills.map(s => latest[s])
                }],
                chart: { type: 'radar', height: 300, toolbar: { show: false }, background: 'transparent' },
                colors: ['#6366f1'],
                xaxis: { categories: skillLabels },
                yaxis: { min: 0, max: 6, tickAmount: 6, show: false },
                fill: { opacity: 0.2 },
                stroke: { width: 2 },
                markers: { size: 4 },
                theme: { mode: 'dark' },
                plotOptions: { radar: { polygons: { strokeColors: '#404040', fill: { colors: ['#262626', '#2a2a2a'] } } } }
            };
            new ApexCharts(document.getElementById('chart-radar'), radarOptions).render();

            // line chart - growth over time
            const projects = history.map(s => s.project_name);
            const lineOptions = {
                series: skills.map((s, i) => ({
                    name: skillLabels[i],
                    data: history.map(snap => snap[s])
                })),
                chart: { type: 'line', height: 320, toolbar: { show: false }, background: 'transparent' },
                colors: ['#6366f1', '#22d3ee', '#f59e0b', '#10b981'],
                xaxis: { categories: projects, labels: { style: { colors: '#9ca3af' } } },
                yaxis: { min: 0, max: 6, tickAmount: 6, labels: { style: { colors: '#9ca3af' } } },
                stroke: { width: 2, curve: 'smooth' },
                markers: { size: 4 },
                legend: { labels: { colors: '#d1d5db' } },
                grid: { borderColor: '#374151' },
                theme: { mode: 'dark' },
                tooltip: { theme: 'dark' }
            };
            new ApexCharts(document.getElementById('chart-line'), lineOptions).render();

        } catch (error) {
            console.error('Passport error:', error);
            loading.classList.add('hidden');
            empty.classList.remove('hidden');
        }
        // fetch recommendation
        try {
            const recRes = await fetch(`${pythonURI}/api/user/skill-recommendation`, fetchOptions);
            if (recRes.ok) {
                const recData = await recRes.json();

                const recEl = document.getElementById("skill-recommendation");
                if (recEl && recData.recommendation) {
                    recEl.innerHTML = `
                        <p class="text-lg font-semibold text-blue-400 mb-2">
                            Focus Area: ${recData.recommendation.focus}
                        </p>
                        <p class="text-sm text-neutral-300">
                            ${recData.recommendation.advice}
                        </p>
                        <p class="text-xs text-neutral-500 mt-2">
                            Current score: ${recData.recommendation.score}/6
                        </p>
                    `;
                }
            }
        } catch (e) {
            console.warn("Recommendation failed:", e);
    }
    }
    // Modal code
    const dataModal = document.getElementById("dataModal");
    const modalData = document.getElementById("modalData");
    const closeModal = dataModal.querySelector(".close");

    let currentModalData = null;
    let currentItemsDisplayed = 0;
    const ITEMS_PER_PAGE = 20;

    function setupInfoModal(elementId, data) {
        const el = document.getElementById(elementId);
        if (el) {
            el.addEventListener("click", (e) => {
                e.preventDefault();
                currentModalData = data;
                currentItemsDisplayed = 0;
                displayModalData();
            });
        }
    }

    function displayModalData() {
        if (!currentModalData) return;

        // Determine which array to use (commits, issues, pull_requests, etc)
        let items = [];
        if (currentModalData.details_of_commits) items = currentModalData.details_of_commits;
        else if (currentModalData.issues) items = currentModalData.issues;
        else if (currentModalData.pull_requests) items = currentModalData.pull_requests;
        else {
            // Fallback: show entire object as JSON
            modalData.textContent = JSON.stringify(currentModalData, null, 2);
            dataModal.classList.remove("hidden");
            dataModal.setAttribute("aria-hidden", "false");
            return;
        }

        // Calculate which items to show
        const nextBatch = currentItemsDisplayed + ITEMS_PER_PAGE;
        const itemsToShow = items.slice(0, nextBatch);
        const hasMore = nextBatch < items.length;

        // Format items as readable list
        let content = `Found ${items.length} total items\n\n`;
        content += `Showing ${itemsToShow.length} of ${items.length}\n`;
        content += `${'='.repeat(50)}\n\n`;

        itemsToShow.forEach((item, index) => {
            content += `--- Item ${index + 1} ---\n`;
            content += JSON.stringify(item, null, 2) + '\n\n';
        });

        if (hasMore) {
            content += `${'='.repeat(50)}\n`;
            content += `[Click "Load More" to see next ${Math.min(ITEMS_PER_PAGE, items.length - nextBatch)} items]`;
        }

        modalData.textContent = content;

        // Update button visibility
        const loadMoreBtn = document.getElementById("modal-load-more");
        if (loadMoreBtn) {
            if (hasMore) {
                loadMoreBtn.style.display = "block";
                loadMoreBtn.onclick = () => {
                    currentItemsDisplayed = nextBatch;
                    displayModalData();
                };
            } else {
                loadMoreBtn.style.display = "none";
            }
        }

        dataModal.classList.remove("hidden");
        dataModal.setAttribute("aria-hidden", "false");
    }

    closeModal.onclick = () => {
        dataModal.classList.add("hidden");
        dataModal.setAttribute("aria-hidden", "true");
        currentModalData = null;
        currentItemsDisplayed = 0;
    };

    window.onclick = (event) => {
        if (event.target === dataModal) {
            dataModal.classList.add("hidden");
            dataModal.setAttribute("aria-hidden", "true");
            currentModalData = null;
            currentItemsDisplayed = 0;
        }
    };

    // One section shows at a time. The URL hash picks it: the sidebar's Analytics
    // Dashboard links and the Grades hub's Grade Predictor link (#grade) open one.
    const sections = document.querySelectorAll(".tab-content");

    async function showSection(name) {
        sections.forEach((section) => {
            const shown = section.dataset.section === name;
            section.classList.toggle("hidden", !shown);
            section.classList.toggle("block", shown);
        });
        // OCS Analytics, the Grade Predictor and the Skill Passport load when they open.
        if (name === "ocs-analytics" && window.OCSAnalytics?.loadAnalyticsSummary) {
            await window.OCSAnalytics.loadAnalyticsSummary();
        }
        if (name === "grade") await showGradeCalculator();
        if (name === "skill-passport") await loadSkillPassport();
    }

    // Initialize on load
    window.onload = async () => {
        followSectionHash([...sections].map((section) => section.dataset.section), showSection);

        // The sections don't depend on each other, so they load at the same time.
        await Promise.all([fetchData(), loadStudentEvaluation()]);
    };
                </script>

                <style>
                    .info-icon {
                        font-size: 0.875rem;
                        color: #60a5fa;
                        cursor: pointer;
                        transition: color 0.2s;
                    }

                    .info-icon:hover {
                        color: #3b82f6;
                    }
                </style>
{:/}

<!-- markdownlint-restore -->
