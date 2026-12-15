---
layout: opencsplus
title: Retrospective
permalink: /retrospective
active_tab: retrospective
sidebar: grades_sidebar
sidebar_project: grades
opencsplus: true
comments: false
---

<!-- markdownlint-capture -->
<!-- markdownlint-disable MD033 -->

{::nomarkdown}
<!-- Fonts loaded globally via head-custom.html -->
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/apexcharts/dist/apexcharts.css" />
<div class="ocs__container ocs__container--fill">
    <p class="ocs__callout">Three views of the same loop: reflect on the sprint you just finished, see how your ranks move across the year, then check your forecasts against what happened.</p>
    <div class="ocs__tabs-panels">
        <!-- Sprint Reflection -->
        <div id="retro-panel-sprint" data-section="sprint" class="retro-panel ocs__tabs-panel hidden"></div>

        <!-- Growth Over Time -->
        <div id="retro-panel-growth" data-section="growth" class="retro-panel ocs__tabs-panel hidden"></div>

        <!-- Forecast Retrospective -->
        <div id="retro-panel-forecast" data-section="forecast" class="retro-panel ocs__tabs-panel hidden"></div>
    </div>
    <button type="button" class="ocs__btn pill accent fill ocs__retrospective-top" id="retro-back-to-top" aria-label="Back to top" title="Back to top">↑</button>
</div>

<!-- The calendar's weeks, so a teacher's visit can add the calendar's sprints; sprints can also be added by hand -->
<script type="application/json" id="retro-school-calendar">{{ site.data.school_calendar.weeks | jsonify }}</script>
<script src="https://cdn.jsdelivr.net/npm/apexcharts/dist/apexcharts.min.js"></script>
<script type="module">
    import { initSprintReflection, initGrowthOverTime } from '{{ site.baseurl }}/assets/js/projects/grades/analytics/sprint-retrospective.js';
    import { initForecastRetrospective, refreshForecastRetrospective } from '{{ site.baseurl }}/assets/js/projects/grades/analytics/forecast-retrospective.js';
    import { followSectionHash } from '{{ site.baseurl }}/assets/js/pages/viewer/section-navigation.js';

    // Each panel loads the first time it opens; the forecast panel refreshes on every visit
    // because Smart Predict on the analytics dashboard may have logged a forecast since.
    const started = new Set();
    const loaders = {
        sprint: () => initSprintReflection(document.getElementById('retro-panel-sprint')),
        growth: () => initGrowthOverTime(document.getElementById('retro-panel-growth')),
        forecast: () => initForecastRetrospective(document.getElementById('retro-panel-forecast')),
    };

    async function show(panel) {
        document.querySelectorAll('.retro-panel').forEach((el) => { el.classList.toggle('hidden', el.id !== `retro-panel-${panel}`); });
        if (!started.has(panel)) {
            started.add(panel);
            await loaders[panel]();
        } else if (panel === 'forecast') {
            await refreshForecastRetrospective();
        }
    }

    document.getElementById('retro-back-to-top').addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

    // The sidebar's Retrospective links (#sprint, #growth, #forecast) pick the panel.
    followSectionHash(Object.keys(loaders), show);
</script>
{:/}

<!-- markdownlint-restore -->
