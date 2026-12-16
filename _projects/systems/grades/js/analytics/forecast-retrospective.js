// Forecast Retrospective on the Retrospective page (/retrospective).
//
// Every Smart Predict on the analytics dashboard's Grade Predictor tab is logged to Spring
// (/api/grade-forecasts) by recordForecast. This panel turns those
// forecasts into a growth loop a student can act on:
//   1. Growth goal: pick one skill and one small action, then check in on a date and see what
//      changed in your rating, your teacher's rating and your records (/api/grade-forecasts/goals).
//   2. Where to focus: a suggested skill, which skill moves the model's forecast most, and
//      questions to ask your teacher where your ratings disagree.
//   3. How well you judge yourself: whether your grade guesses are getting closer to your real
//      grade (from your Grade Calculator; the official gradebook has no API).
//
// The markup is the shared ocs__ grammar (_sass/open-coding/README.md): cards that hold ocs__grid cells.
// The few page rules are in sass/retrospective.scss.
import { javaURI, fetchOptions, baseurl } from '../../../api/config.js';

// Grade Predictor slider name -> Spring field name and label, in dashboard order.
export const SKILLS = [
    ['attendance', 'attendance', 'Attendance'],
    ['work_habits', 'workHabits', 'Work Habits'],
    ['behavior', 'behavior', 'Behavior'],
    ['timeliness', 'timeliness', 'Timeliness'],
    ['tech_sense', 'techSense', 'Tech Sense'],
    ['tech_talk', 'techTalk', 'Tech Talk'],
    ['tech_growth', 'techGrowth', 'Tech Growth'],
    ['advocacy', 'advocacy', 'Advocacy'],
    ['communication', 'communication', 'Communication'],
    ['integrity', 'integrity', 'Integrity'],
    ['organization', 'organization', 'Organization'],
];
const LABEL = Object.fromEntries(SKILLS.map(([, field, label]) => [field, label]));
const SLIDER = Object.fromEntries(SKILLS.map(([slider, field]) => [field, slider]));
const NOTABLE_GAP = 1; // matches GradeForecastService.NOTABLE_GAP
const DEFAULT_GOAL_DAYS = 14; // matches GrowthGoalService.DEFAULT_DAYS
const PREDICTOR_LINK = `<a href="${baseurl}/analytics-dashboard">Grade Predictor tab of the Analytics Dashboard</a>`;

// Skills a growth goal can target, with a short definition shown when one is picked. AI
// Orchestration is not rated by the predictor, so its goals have no ratings to compare.
export const GOAL_SKILLS = [
    ['attendance', 'Attendance', 'Being in class, on time, and ready to work.'],
    ['workHabits', 'Work Habits', 'Using class time productively and making steady progress.'],
    ['behavior', 'Behavior', 'Respectful, focused conduct that supports the class and your team.'],
    ['timeliness', 'Timeliness', 'Pacing your work so it is finished and turned in by the deadline.'],
    ['techSense', 'Tech Sense', 'Understanding technical concepts and applying them correctly.'],
    ['techTalk', 'Tech Talk', 'Explaining technical ideas clearly, using the right vocabulary.'],
    ['techGrowth', 'Tech Growth', 'Building new technical skills over time and pushing past what you already know.'],
    ['advocacy', 'Advocacy', 'Speaking up for what you need and helping others get what they need.'],
    ['communication', 'Communication', 'Keeping your team and teacher informed, clearly and on time.'],
    ['integrity', 'Integrity', 'Doing honest work: crediting sources and AI help, and owning your code and mistakes.'],
    ['organization', 'Organization', 'Keeping your tasks, files and code planned, tidy and easy to follow.'],
    ['aiOrchestration', 'AI Orchestration', 'Directing AI tools well: clear prompts, checking and testing what they produce, and understanding what you use.'],
];
const GOAL_LABEL = Object.fromEntries(GOAL_SKILLS.map(([field, label]) => [field, label]));
const DEFINITION = Object.fromEntries(GOAL_SKILLS.map(([field, , definition]) => [field, definition]));
const RATED = new Set(SKILLS.map(([, field]) => field)); // skills the predictor rates

const api = `${javaURI}/api/grade-forecasts`;
let state = { root: null, chart: null, retro: null, goals: null };

/** Renders the panel into root and loads the signed-in user's forecasts and goals. */
export async function initForecastRetrospective(root) {
    if (!root) return;
    state.root = root;
    root.innerHTML = `
      <header class="ocs__card">
        <h2 class="ocs__section-title">Forecast Retrospective</h2>
        <p class="ocs__text">Use your forecasts to grow: pick one skill, try one small action, and check back to see what changed. Every Smart Predict you run adds to the picture.</p>
        <p class="ocs__text" data-fr="status" role="status">Loading…</p>
      </header>
      <div class="hidden" data-fr="body">
        <section class="ocs__card">
          <h3 class="ocs__section-title">1. Your growth goal</h3>
          <div class="ocs__stack">
            <div data-fr="goal"></div>
            <div data-fr="past-goals"></div>
          </div>
        </section>

        <section class="ocs__card">
          <h3 class="ocs__section-title">2. Where to focus</h3>
          <p class="ocs__text hidden" data-fr="focus-empty">Run Smart Predict on the ${PREDICTOR_LINK} to see how your ratings compare with your teacher's and your records.</p>
          <div class="ocs__stack" data-fr="focus-body">
            <div class="ocs__grid ocs__grid--col2">
              <div class="ocs__grid-cell ocs__grid-cell--accent hidden" data-fr="focus"></div>
              <div class="ocs__grid-cell ocs__stack">
                <div class="ocs__links"><button type="button" class="ocs__btn" data-fr-action="levers">Which skill would raise my forecast most?</button></div>
                <p class="ocs__text" data-fr="levers" role="status"></p>
              </div>
            </div>
            <div class="ocs__table-wrap"><table class="ocs__table" data-fr="skills"></table></div>
            <p class="ocs__text">You · your latest Smart Predict ratings. Teacher · your teacher's evaluation. Records · measured from your submissions (on-time rate). Differences of ${NOTABLE_GAP}+ point are highlighted.</p>
            <div data-fr="questions"></div>
          </div>
        </section>

        <section class="ocs__card">
          <h3 class="ocs__section-title">3. How well do you judge yourself?</h3>
          <div class="ocs__stack">
            <p class="ocs__text">Knowing where you stand is a skill. Enter the grade you expect before each Smart Predict; this compares it with your grade in the Grade Calculator at that moment.</p>
            <div data-fr="calibration"></div>
            <div class="ocs__grid ocs__grid--card" data-fr="tiles"></div>
            <div class="hidden" data-fr="chart-wrap"><div data-fr="chart"></div></div>
          </div>
        </section>

        <details class="ocs__card">
          <summary>Forecast log</summary>
          <div data-fr="log"></div>
        </details>
      </div>`;
    bind();
    await refreshForecastRetrospective();
}

/**
 * Logs one forecast. sliderValues is {slider_name: 1-5} from the Grade Predictor form; guess
 * may be null. Returns the saved forecast, or null when it could not be saved.
 */
export async function recordForecast(sliderValues, modelGrade, guess) {
    const body = { modelGrade, studentGuess: guess };
    SKILLS.forEach(([slider, field]) => { body[field] = sliderValues[slider]; });
    try {
        const res = await fetch(api, { ...fetchOptions, method: 'POST', body: JSON.stringify(body) });
        if (!res.ok) {
            console.warn('Forecast not saved:', res.status, await res.text().catch(() => ''));
            return null;
        }
        return await res.json();
    } catch (e) {
        console.warn('Forecast not saved:', e);
        return null;
    }
}

/** Reloads and redraws the panel. */
export async function refreshForecastRetrospective() {
    if (!state.root) return;
    const status = state.root.querySelector('[data-fr="status"]');
    const body = state.root.querySelector('[data-fr="body"]');
    try {
        const [retroRes, goalsRes] = await Promise.all([fetch(`${api}/retrospective`, fetchOptions), fetch(`${api}/goals`, fetchOptions)]);
        if (retroRes.status === 401 || goalsRes.status === 401) {
            status.textContent = 'Sign in to set growth goals and keep a history of your forecasts.';
            body.classList.add('hidden');
            return;
        }
        if (!retroRes.ok || !goalsRes.ok) throw new Error(`HTTP ${retroRes.status}/${goalsRes.status}`);
        state.retro = await retroRes.json();
        state.goals = await goalsRes.json();
    } catch (e) {
        console.error('Forecast retrospective failed to load:', e);
        status.textContent = 'Could not load your forecasts and goals from the server.';
        body.classList.add('hidden');
        return;
    }
    status.textContent = '';
    body.classList.remove('hidden');
    const hasForecasts = state.retro.forecasts.length > 0;
    renderGoal();
    renderPastGoals();
    state.root.querySelector('[data-fr="focus-empty"]').classList.toggle('hidden', hasForecasts);
    state.root.querySelector('[data-fr="focus-body"]').classList.toggle('hidden', !hasForecasts);
    if (hasForecasts) {
        renderFocus(state.retro.focus);
        renderSkills(state.retro.skills);
        renderQuestions(state.retro.skills);
    }
    renderCalibration(state.retro);
    renderTiles(state.retro);
    renderChart(state.retro);
    renderLog(state.retro.forecasts);
}

// ---------- 1. growth goal ----------

function renderGoal() {
    const box = state.root.querySelector('[data-fr="goal"]');
    const active = state.goals.active;
    if (active) {
        box.innerHTML = activeGoalHtml(active);
        return;
    }
    // The suggested focus can be a skill goals don't offer; then start from the default instead.
    const focus = GOAL_LABEL[state.retro.focus?.skill] ? state.retro.focus : null;
    const suggested = focus?.skill || 'timeliness';
    box.innerHTML = `
      <form data-fr="goal-form" class="ocs__stack">
        <p class="ocs__text">Choose <b>one</b> skill and <b>one</b> small action to try for the next two weeks. Small and specific beats big and vague.</p>
        ${focus ? `<p class="ocs__callout">💡 Suggested: <b>${GOAL_LABEL[suggested]}</b>. ${escapeHtml(focus.reason)}</p>` : ''}
        <div class="ocs__grid ocs__grid--col2">
          <label class="ocs__field"><b class="ocs__label">Skill</b>
            <select name="skill" class="ocs__input">${GOAL_SKILLS.map(([f, l]) => `<option value="${f}" ${f === suggested ? 'selected' : ''}>${l}${f === suggested && focus ? ' (suggested)' : ''}</option>`).join('')}</select>
            <small data-fr="skill-definition">${escapeHtml(DEFINITION[suggested])}</small>
          </label>
          <label class="ocs__field"><b class="ocs__label">Check in on</b>
            <input type="date" name="checkInDate" class="ocs__input" value="${isoDate(addDays(new Date(), DEFAULT_GOAL_DAYS))}" min="${isoDate(addDays(new Date(), 1))}" max="${isoDate(addDays(new Date(), 60))}">
          </label>
        </div>
        <label class="ocs__field"><b class="ocs__label">Your action</b>
          <textarea name="action" rows="2" maxlength="200" class="ocs__input" placeholder="What will you do differently, and how will you know it worked?"></textarea>
        </label>
        <div class="ocs__links">
          <button type="submit" class="ocs__btn accent fill">Start my goal</button>
          <p class="ocs__text" data-fr="goal-error" role="alert"></p>
        </div>
      </form>`;
}

function activeGoalHtml(g) {
    const days = daysUntil(g.checkInDate);
    const when = g.due ? '<b class="ocs__status-pill ocs__status-pill--good">Time to check in</b>'
        : `<b class="ocs__status-pill">Check in on ${fmtDate(g.checkInDate)} · ${days} day${days === 1 ? '' : 's'} to go</b>`;
    const now = g.now || {};
    const cell = (label, start, current, detail) => `
      <div class="ocs__grid-cell">
        <b class="ocs__label">${label}</b>
        <strong class="ocs__hub-card-title">${fmt(start)} → ${fmt(current)}</strong>
        ${change(start, current)}
        ${detail ? `<p class="ocs__text">${escapeHtml(detail)}</p>` : ''}
      </div>`;
    return `
      <div class="ocs__stack">
        <div class="ocs__grid-cell ocs__grid-cell--accent">
          <div class="ocs__card-header"><div><b class="ocs__label">Working on</b><strong class="ocs__hub-card-title">${GOAL_LABEL[g.skill]}</strong></div>${when}</div>
          <p class="ocs__text">“${withBreaks(g.action)}”</p>
        </div>
        ${!RATED.has(g.skill) ? `<p class="ocs__text">${GOAL_LABEL[g.skill]} isn't rated by the predictor, so your check-in is about what you did and what you learned.</p>` : `
        <p class="ocs__text">Start → now, since ${fmtDate(g.createdAt)}.</p>
        <div class="ocs__grid ocs__grid--card">
          ${cell('Your rating', g.startSelf, now.self, 'update it with Smart Predict')}
          ${cell("Teacher's rating", g.startTeacher, now.teacher, now.teacher == null ? 'not evaluated yet' : '')}
          ${g.skill === 'timeliness' ? cell('Records', g.startEvidence, now.evidence, now.evidenceDetail || '') : ''}
        </div>`}
        <form data-fr="checkin-form" class="ocs__stack">
          <div class="ocs__grid ocs__grid--col2">
            <div class="ocs__field" role="radiogroup" aria-label="How did it go?"><b class="ocs__label">How did it go?</b>
              <label class="ocs__keypoint"><input type="radio" name="outcome" value="DID_IT">✅ I did it</label>
              <label class="ocs__keypoint"><input type="radio" name="outcome" value="PARTLY">🌗 Partly</label>
              <label class="ocs__keypoint"><input type="radio" name="outcome" value="NOT_YET">⏳ Not yet</label>
            </div>
            <label class="ocs__field"><b class="ocs__label">What did you learn? What will you keep doing? (optional)</b>
              <textarea name="note" rows="3" maxlength="300" class="ocs__input"></textarea></label>
          </div>
          <div class="ocs__links">
            <button type="submit" class="ocs__btn accent fill">${g.due ? 'Check in' : 'Check in early'}</button>
            <button type="button" class="ocs__btn alert-red" data-fr-action="drop-goal" data-id="${g.id}">Drop this goal</button>
            <p class="ocs__text" data-fr="checkin-error" role="alert"></p>
          </div>
        </form>
      </div>`;
}

function renderPastGoals() {
    const box = state.root.querySelector('[data-fr="past-goals"]');
    const { finished, completed, improved } = state.goals;
    if (!finished.length) {
        box.innerHTML = '';
        return;
    }
    const outcome = { DID_IT: ['✅ Did it', 'good'], PARTLY: ['🌗 Partly', 'neutral'], NOT_YET: ['⏳ Not yet', 'warn'] };
    box.innerHTML = `
      <details>
        <summary>Past goals · ${completed} finished, ${improved} improved a rating</summary>
        <div class="ocs__grid ocs__grid--col2">${finished.map((g) => `
          <article class="ocs__grid-cell ocs__stack">
            <div><strong>${GOAL_LABEL[g.skill]}</strong><p class="ocs__text">${fmtDate(g.createdAt)} – ${fmtDate(g.checkedInAt)}</p></div>
            <div class="ocs__links">
              <b class="ocs__status-pill ocs__status-pill--${outcome[g.outcome][1]}">${outcome[g.outcome][0]}</b>
              ${g.improved ? '<b class="ocs__status-pill ocs__status-pill--good">rating went up</b>' : ''}
            </div>
            <p class="ocs__text">“${withBreaks(g.action)}”</p>
            ${!RATED.has(g.skill) ? '' : `<p class="ocs__text">Teacher ${fmt(g.startTeacher)} → ${fmt(g.endTeacher)}${g.skill === 'timeliness' ? ` · Records ${fmt(g.startEvidence)} → ${fmt(g.endEvidence)}` : ''} · You ${fmt(g.startSelf)} → ${fmt(g.endSelf)}</p>`}
            ${g.note ? `<p class="ocs__callout">${withBreaks(g.note)}</p>` : ''}
          </article>`).join('')}
        </div>
      </details>`;
}

async function startGoal(form) {
    const error = state.root.querySelector('[data-fr="goal-error"]');
    const action = form.elements.action.value;
    if (!action.trim()) {
        error.textContent = 'Write the action you will take.';
        return;
    }
    const res = await fetch(`${api}/goals`, {
        ...fetchOptions, method: 'POST',
        body: JSON.stringify({ skill: form.elements.skill.value, action, checkInDate: form.elements.checkInDate.value || null }),
    });
    if (!res.ok) {
        error.textContent = (await res.json().catch(() => ({}))).error || `Could not start the goal (${res.status}).`;
        return;
    }
    await refreshForecastRetrospective();
}

async function checkIn(form) {
    const error = state.root.querySelector('[data-fr="checkin-error"]');
    const outcome = form.querySelector('input[name="outcome"]:checked')?.value;
    if (!outcome) {
        error.textContent = 'Choose how it went.';
        return;
    }
    const res = await fetch(`${api}/goals/${state.goals.active.id}/check-in`, {
        ...fetchOptions, method: 'POST', body: JSON.stringify({ outcome, note: form.elements.note.value }),
    });
    if (!res.ok) {
        error.textContent = (await res.json().catch(() => ({}))).error || `Could not check in (${res.status}).`;
        return;
    }
    await refreshForecastRetrospective();
    state.root.querySelector('[data-fr="past-goals"] details')?.setAttribute('open', '');
}

// ---------- 2. where to focus ----------

function renderFocus(focus) {
    const box = state.root.querySelector('[data-fr="focus"]');
    box.classList.toggle('hidden', !focus);
    if (focus) {
        box.innerHTML = `<b class="ocs__label">Suggested focus</b><strong class="ocs__hub-card-title">${escapeHtml(LABEL[focus.skill] || focus.skill)}</strong><p class="ocs__text">${escapeHtml(focus.reason)}</p>`;
    }
}

function renderSkills(skills) {
    const gapCell = (gap) => {
        if (gap == null) return '<td>—</td>';
        if (gap >= NOTABLE_GAP) return `<td><b class="ocs__status-pill ocs__status-pill--warn" title="You rate yourself higher">you +${gap}</b></td>`;
        if (gap <= -NOTABLE_GAP) return `<td><b class="ocs__status-pill ocs__status-pill--good" title="You rate yourself lower">you ${gap}</b></td>`;
        return '<td><b class="ocs__status-pill ocs__status-pill--neutral">agree</b></td>';
    };
    const moved = (d) => (d == null || d === 0 ? '' : ` <b class="ocs__status-pill ocs__status-pill--${d > 0 ? 'good' : 'warn'}" title="Since your first forecast">${d > 0 ? '▲' : '▼'}${Math.abs(d)}</b>`);
    state.root.querySelector('[data-fr="skills"]').innerHTML = `
      <thead><tr><th>Skill</th><th>You</th><th>Teacher</th><th>Gap</th><th>Records</th><th>Gap</th></tr></thead>
      <tbody>${skills.map((s) => `
        <tr>
          <td>${LABEL[s.skill] || escapeHtml(s.skill)}</td>
          <td>${fmt(s.self)}${moved(s.changeSinceFirst)}</td>
          <td>${fmt(s.teacher)}</td>
          ${gapCell(s.teacherGap)}
          <td title="${escapeHtml(s.evidenceDetail || '')}">${s.evidence == null ? '—' : `${s.evidence} <small>${escapeHtml(s.evidenceDetail)}</small>`}</td>
          ${gapCell(s.evidenceGap)}
        </tr>`).join('')}
      </tbody>`;
}

/** Turns rating gaps with the teacher into questions the student can bring to a conference. */
function renderQuestions(skills) {
    const box = state.root.querySelector('[data-fr="questions"]');
    const questions = skills.filter((s) => s.teacherGap != null && Math.abs(s.teacherGap) >= NOTABLE_GAP)
        .sort((a, b) => Math.abs(b.teacherGap) - Math.abs(a.teacherGap))
        .slice(0, 3)
        .map((s) => (s.teacherGap > 0
            ? `I rated myself ${s.self} in ${LABEL[s.skill]} and you rated me ${fmt(s.teacher)}. What would a ${s.self} look like in class?`
            : `You rated me ${fmt(s.teacher)} in ${LABEL[s.skill]}, higher than my ${s.self}. What are you seeing that I should keep doing?`));
    state.questions = questions;
    box.innerHTML = !questions.length ? '' : `
      <div class="ocs__stack">
        <b class="ocs__label">Questions to ask your teacher</b>
        <div class="ocs__grid ocs__grid--card">${questions.map((q, i) => `
          <div class="ocs__grid-cell ocs__stack"><p class="ocs__text">“${escapeHtml(q)}”</p><div class="ocs__links"><button type="button" class="ocs__btn small" data-fr-action="copy" data-index="${i}">Copy</button></div></div>`).join('')}
        </div>
      </div>`;
}

/**
 * Asks the grade model how much one more point in each skill would raise the forecast, from
 * the latest ratings. The model learned from sample records, so this is a hint, not a promise.
 */
async function showLevers() {
    const out = state.root.querySelector('[data-fr="levers"]');
    const ratings = Object.fromEntries(state.retro.skills.map((s) => [SLIDER[s.skill], s.self]));
    if (Object.values(ratings).some((v) => v == null)) {
        out.textContent = 'Run Smart Predict first so there are ratings to test.';
        return;
    }
    out.textContent = 'Asking the model…';
    try {
        const predict = async (body) => {
            const call = () => fetch(`${javaURI}/api/grade-prediction/predict`, { ...fetchOptions, method: 'POST', body: JSON.stringify(body) });
            let res = await call();
            if (res.status === 400) { // the model lives in memory and needs training again after a restart
                await fetch(`${javaURI}/api/grade-prediction/train`, fetchOptions);
                res = await call();
            }
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return (await res.json()).predicted_final_grade;
        };
        const base = await predict(ratings);
        const results = [];
        for (const [slider, field] of SKILLS) {
            if (ratings[slider] >= 5) continue;
            const raised = await predict({ ...ratings, [slider]: ratings[slider] + 1 });
            results.push({ field, gain: Math.round((raised - base) * 10) / 10 });
        }
        const top = results.filter((r) => r.gain > 0).sort((a, b) => b.gain - a.gain).slice(0, 3);
        out.innerHTML = !top.length
            ? 'One more point in any single skill barely moves the model right now. Pick the skill that matters most to you.'
            : `One more point would raise your forecast most in: ${top.map((r) => `<b>${LABEL[r.field]}</b> (+${r.gain})`).join(', ')}. The model learned from sample data, so treat this as a hint.`;
    } catch (e) {
        console.warn('Lever check failed:', e);
        out.textContent = 'The grade model is not available right now.';
    }
}

// ---------- 3. how well you judge yourself ----------

function renderCalibration(retro) {
    const box = state.root.querySelector('[data-fr="calibration"]');
    const c = retro.calibration;
    const lean = retro.guess.bias == null || Math.abs(retro.guess.bias) < 1 ? ''
        : ` On average you guess <b>${Math.abs(retro.guess.bias)} pts ${retro.guess.bias > 0 ? 'high' : 'low'}</b>${retro.guess.bias > 0 ? ', so check your recent scores before you guess.' : ', so you may be underselling yourself.'}`;
    let message;
    if (!c.gaps.length) {
        message = retro.forecasts.length
            ? 'No guesses to compare yet. Type the grade you expect next to Smart Predict, and add scores to the Grade Calculator.'
            : 'Run Smart Predict with a guess to start.';
    } else if (c.gaps.length === 1) {
        message = `Your guess was <b>${c.latest} pts</b> from your grade at the time. Guess again next time to see a trend.`;
    } else if (c.change < 0) {
        message = `<b>Getting sharper.</b> Your guesses went from <b>${c.first}</b> to <b>${c.latest} pts</b> off.`;
    } else if (c.change > 0) {
        message = `<b>Drifting.</b> Your guesses went from <b>${c.first}</b> to <b>${c.latest} pts</b> off.`;
    } else {
        message = `Steady: your guesses are about <b>${c.latest} pts</b> off.`;
    }
    const spark = c.gaps.length >= 2 ? sparkline(c.gaps) : '';
    box.innerHTML = `<div class="ocs__callout ocs__card-header"><p class="ocs__text">${message}${lean}</p>${spark}</div>`;
}

function sparkline(values) {
    const w = 140;
    const h = 36;
    const max = Math.max(...values, 1);
    const pts = values.map((v, i) => `${(i / (values.length - 1)) * (w - 4) + 2},${h - 2 - (v / max) * (h - 6)}`).join(' ');
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Gap between your guess and your grade, oldest to newest"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
}

function renderTiles(retro) {
    const tile = (label, value, note) => `
      <div class="ocs__grid-cell"><b class="ocs__label">${label}</b><strong class="ocs__hub-card-title">${value}</strong><p class="ocs__text">${note}</p></div>`;
    state.root.querySelector('[data-fr="tiles"]').innerHTML = [
        tile('Your grade now', fmt(retro.currentGrade, '%'), retro.currentGrade == null ? 'add scores in the Grade Calculator' : 'from your Grade Calculator'),
        tile('Your guesses', biasText(retro.guess), accuracyNote(retro.guess, 'guess')),
        tile('The model', biasText(retro.model), accuracyNote(retro.model, 'forecast')),
    ].join('');
}

function biasText(accuracy) {
    if (accuracy.bias == null) return '—';
    if (Math.abs(accuracy.bias) < 1) return 'On target';
    return `${Math.abs(accuracy.bias)} pts ${accuracy.bias > 0 ? 'high' : 'low'}`;
}

function accuracyNote(accuracy, noun) {
    if (!accuracy.forecasts) return `no ${plural(noun, 2)} yet`;
    const count = `${accuracy.forecasts} ${plural(noun, accuracy.forecasts)}`;
    if (accuracy.meanError == null) return `${count}; add scores in the Grade Calculator to check them`;
    return `vs. your grade now, over ${count}`;
}

function plural(noun, count) {
    if (count === 1) return noun;
    return noun.endsWith('s') ? `${noun}es` : `${noun}s`;
}

function renderChart(retro) {
    const wrap = state.root.querySelector('[data-fr="chart-wrap"]');
    if (state.chart) state.chart.destroy();
    state.chart = null;
    if (!window.ApexCharts || retro.forecasts.length < 2) {
        wrap.classList.add('hidden');
        return;
    }
    wrap.classList.remove('hidden');
    const options = {
        chart: { type: 'line', height: 260, toolbar: { show: false }, background: 'transparent', zoom: { enabled: false } },
        series: [
            { name: 'Your guess', data: retro.forecasts.map((f) => f.studentGuess) },
            { name: 'Your grade at the time', data: retro.forecasts.map((f) => f.currentGrade) },
            { name: 'Model forecast', data: retro.forecasts.map((f) => f.modelGrade) },
        ],
        colors: ['#f59e0b', '#34d399', '#60a5fa'],
        stroke: { width: [2, 2, 2], dashArray: [0, 0, 4], curve: 'straight' },
        markers: { size: 4 },
        xaxis: { categories: retro.forecasts.map((f) => fmtDate(f.createdAt)), labels: { style: { colors: '#9ca3af' } } },
        yaxis: { min: 0, max: 100, tickAmount: 5, labels: { style: { colors: '#9ca3af' } } },
        grid: { borderColor: 'rgba(148,163,184,0.25)' },
        legend: { labels: { colors: '#d1d5db' } },
        theme: { mode: 'dark' },
        tooltip: { theme: 'dark', y: { formatter: (v) => (v == null ? '—' : `${v}%`) } },
    };
    state.chart = new window.ApexCharts(state.root.querySelector('[data-fr="chart"]'), options);
    state.chart.render();
}

function renderLog(forecasts) {
    state.root.querySelector('[data-fr="log"]').innerHTML = !forecasts.length ? '<p class="ocs__text">No forecasts yet.</p>' : `
      <div class="ocs__table-wrap"><table class="ocs__table">
        <thead><tr><th>When</th><th>Model</th><th>Your guess</th><th>Your grade then</th><th></th></tr></thead>
        <tbody>${[...forecasts].reverse().map((f) => `
          <tr>
            <td>${fmtDate(f.createdAt, true)}</td>
            <td>${fmt(f.modelGrade, '%')}</td>
            <td>${fmt(f.studentGuess, '%')}</td>
            <td>${fmt(f.currentGrade, '%')}</td>
            <td><button type="button" class="ocs__btn small alert-red" data-fr-action="delete-forecast" data-id="${f.id}">Remove</button></td>
          </tr>`).join('')}
        </tbody>
      </table></div>`;
}

// ---------- events ----------

function bind() {
    const root = state.root;
    root.addEventListener('submit', (e) => {
        if (e.target.matches('[data-fr="goal-form"]')) {
            e.preventDefault();
            startGoal(e.target);
        } else if (e.target.matches('[data-fr="checkin-form"]')) {
            e.preventDefault();
            checkIn(e.target);
        }
    });
    root.addEventListener('change', (e) => {
        if (e.target.name === 'skill' && e.target.closest('[data-fr="goal-form"]')) {
            state.root.querySelector('[data-fr="skill-definition"]').textContent = DEFINITION[e.target.value];
        }
    });
    root.addEventListener('click', async (e) => {
        const button = e.target.closest('[data-fr-action]');
        if (!button) return;
        const id = button.dataset.id;
        switch (button.dataset.frAction) {
            case 'levers':
                await showLevers();
                break;
            case 'copy':
                try {
                    await navigator.clipboard.writeText(state.questions[Number(button.dataset.index)]);
                    button.textContent = 'Copied';
                } catch (err) {
                    button.textContent = 'Select and copy';
                }
                break;
            case 'drop-goal':
                if (!confirm('Drop this goal? It will be removed without a check-in.')) return;
                await fetch(`${api}/goals/${id}`, { ...fetchOptions, method: 'DELETE' });
                await refreshForecastRetrospective();
                break;
            case 'delete-forecast':
                if (!confirm('Remove this forecast from your history?')) return;
                await fetch(`${api}/${id}`, { ...fetchOptions, method: 'DELETE' });
                await refreshForecastRetrospective();
                break;
            default:
        }
    });
}

// ---------- helpers ----------

function fmt(value, suffix = '') {
    return value == null ? '—' : `${value}${suffix}`;
}

function change(before, after) {
    if (before == null || after == null) return '';
    const d = Math.round((after - before) * 10) / 10;
    if (d === 0) return '<b class="ocs__status-pill ocs__status-pill--neutral">no change</b>';
    return `<b class="ocs__status-pill ocs__status-pill--${d > 0 ? 'good' : 'warn'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)}</b>`;
}

function parseDate(iso) {
    // A bare yyyy-mm-dd is a calendar date; parse it as local midnight, not UTC.
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
        const [y, m, d] = iso.split('-').map(Number);
        return new Date(y, m - 1, d);
    }
    return new Date(iso);
}

function fmtDate(iso, withTime = false) {
    if (!iso) return '';
    const options = withTime ? { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' } : { month: 'short', day: 'numeric' };
    return parseDate(iso).toLocaleString(undefined, options);
}

function daysUntil(iso) {
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    return Math.round((parseDate(iso) - start) / 86400000);
}

function addDays(date, days) {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
}

function isoDate(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Escapes text and keeps its line breaks as <br>. */
function withBreaks(text) {
    return escapeHtml(text).replace(/\r?\n/g, '<br>');
}
