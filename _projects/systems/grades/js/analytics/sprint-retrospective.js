// Sprint Reflection and Growth Over Time, the first two tabs of the Retrospective page (/retrospective).
//
// Sprints come from the school calendar (_data/school_calendar.yml, embedded by the layout): when a
// teacher opens the page, any calendar sprint that is missing or whose dates moved is saved to
// Spring. Teachers and admins can also add, edit and delete sprints by hand under Manage sprints.
// A sprint is for every class or for one class (CSA, CSP, CSH or CSSE, Spring's courses.class-groups);
// a calendar note such as "CSA Sprint 4 Start" makes a sprint for that class only. Students see the
// sprints for every class and for the classes on their profile; Spring decides which.
// For each sprint a student ranks the Ground 0 evaluation items
// (T01-T12 technical, P01-P10 professional, 0 = not entered, 1-5), writes a summary per section,
// and answers the retrospective questions. The teacher adds their own rank and a comment beside
// every item, and the student sees both. Each section counts
// what is ranked. Growth Over Time charts each item across the year's sprints. Everything is stored in
// Spring (/api/sprint-retros); the items come from SprintRetroTemplate there, so this file only
// relies on their ids.
//
// The markup is the shared ocs__ grammar (_sass/open-coding/README.md): cards that hold ocs__grid cells.
// The few page rules are in sass/retrospective.scss.
import { javaURI, fetchOptions, baseurl } from '../../../api/config.js';

const api = `${javaURI}/api/sprint-retros`;
const SPRINT_KEY = 'sprint-retro:sprint';
const COLORS = ['#60a5fa', '#34d399', '#f59e0b', '#f472b6', '#a78bfa', '#22d3ee', '#f87171', '#a3e635'];
// Answers shown side by side in "Your words over time".
const STORY_KEYS = ['techRetro', 'proRetro', 'techGoal', 'commitBehavior'];

class SignedOut extends Error {}

const shared = { loaded: null, template: null, sprints: [], canManage: false, classes: [], yourClasses: [], calendarKeys: new Set() };
const ref = { root: null, sprintId: null, mode: 'mine', studentId: null, roster: [], view: null, dirty: false, editingId: null, collapsed: new Set() };
const growth = { root: null, personId: null, progress: null, chart: null, viewKey: 'sections', perspective: 'self' };

// ---------- shared ----------

async function call(path, options = {}) {
    const res = await fetch(`${api}${path}`, { ...fetchOptions, cache: 'no-store', ...options });
    if (res.status === 401) throw new SignedOut();
    if (!res.ok) {
        let message = '';
        try { message = (await res.json()).error || ''; } catch { /* not JSON */ }
        throw new Error(message || (res.status === 403 ? 'Only teachers can do this.' : `Request failed (${res.status})`));
    }
    return res.status === 204 ? null : res.json();
}

/**
 * The sprints in the school calendar: each starts the Monday of its "Sprint N Start" week and ends
 * the Friday of its "Sprint N Retrospective" week. A note that starts with a class code, such as
 * "CSA Sprint 4 Start", is for that class only; a code not in classes is skipped. weeks is the
 * calendar file's weeks map; course is null for every class.
 */
export function calendarSprints(weeks, classes = []) {
    const found = new Map();
    Object.keys(weeks || {}).map(Number).sort((a, b) => a - b).forEach((number) => {
        const week = weeks[number];
        const match = /^(?:([A-Z]+) )?Sprint (\d+) (Start|Retrospective)\b/.exec((week.notes || '').trim());
        if (!match || (match[1] && !classes.includes(match[1]))) return;
        const course = match[1] || null;
        const name = `Sprint ${match[2]}`;
        const key = sprintKey({ course, name });
        const sprint = found.get(key) || { name, course };
        if (match[3] === 'Start') sprint.startDate = week.monday;
        else sprint.endDate = week.friday;
        found.set(key, sprint);
    });
    return [...found.values()].filter((sprint) => sprint.startDate && sprint.endDate);
}

/** Calendar sprints match stored ones by class and name. */
function sprintKey(sprint) {
    return `${sprint.course || ''}|${sprint.name}`;
}

/** A sprint's name with its class in front when it is for one class, such as "CSA · Sprint 4". */
function sprintLabel(sprint) {
    return sprint.course ? `${sprint.course} · ${sprint.name}` : sprint.name;
}

function readCalendar(classes) {
    const element = document.getElementById('retro-school-calendar');
    try {
        return calendarSprints(element ? JSON.parse(element.textContent) : {}, classes);
    } catch (e) {
        console.warn('Could not read the school calendar:', e);
        return [];
    }
}

/**
 * A teacher's visit saves any calendar sprint that is missing or whose dates moved. Spring matches
 * by class and name, keeps sprints added by hand, and leaves out calendar sprints a teacher deleted. Returns every stored sprint.
 */
async function syncedSprints(stored, calendar) {
    const inStep = calendar.every((entry) => stored.some((s) => sprintKey(s) === sprintKey(entry)
        && s.startDate === entry.startDate && s.endDate === entry.endDate));
    if (inStep) return stored;
    try {
        return await call('/calendar', { method: 'PUT', body: JSON.stringify({ sprints: calendar }) });
    } catch (e) {
        console.warn('Could not update the sprints from the calendar:', e);
        return stored;
    }
}

/** Loads the template and sprint list once per page, or again when force is true. */
async function loadShared(force = false) {
    if (!shared.loaded || force) {
        shared.loaded = Promise.all([call('/template'), call('')]).then(async ([template, list]) => {
            shared.template = template;
            shared.canManage = list.canManage;
            shared.classes = list.classes || [];
            shared.yourClasses = list.yourClasses || [];
            const calendar = readCalendar(shared.classes);
            shared.calendarKeys = new Set(calendar.map(sprintKey));
            shared.sprints = list.canManage && calendar.length ? await syncedSprints(list.sprints, calendar) : list.sprints;
        });
        shared.loaded.catch(() => { shared.loaded = null; });
    }
    return shared.loaded;
}

function sections() {
    return shared.template.evaluations.flatMap((evaluation) => evaluation.sections.map((section) => ({ ...section, evaluation })));
}

function itemsById() {
    const map = {};
    sections().forEach((section) => section.items.forEach((item) => { map[item.id] = { ...item, section }; }));
    return map;
}

function prompts() {
    return Object.fromEntries(shared.template.evaluations.flatMap((e) => e.prompts.map((p) => [p.key, p.label])));
}

function readStore(key) {
    try { return localStorage.getItem(key); } catch { return null; }
}

function writeStore(key, value) {
    try { localStorage.setItem(key, value); } catch { /* storage unavailable */ }
}

/** The remembered sprint if it still exists, else the latest one that has started, else the first. */
function defaultSprintId() {
    const remembered = Number(readStore(SPRINT_KEY));
    if (shared.sprints.some((s) => s.id === remembered)) return remembered;
    const today = new Date().toISOString().slice(0, 10);
    const started = shared.sprints.filter((s) => s.startDate <= today);
    const pick = started.length ? started[started.length - 1] : shared.sprints[0];
    return pick ? pick.id : null;
}

function sprintDates(sprint) {
    const fmtDay = (d) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    return sprint.endDate ? `${fmtDay(sprint.startDate)} – ${fmtDay(sprint.endDate)}` : `from ${fmtDay(sprint.startDate)}`;
}

function fmtWhen(value) {
    if (!value) return '';
    return new Date(value).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function escapeHtml(text) {
    return String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Shows a save or load message: a short success as a good pill, a problem as a callout so the sentence wraps. */
function setStatus(element, text, tone) {
    const style = { good: 'ocs__status-pill ocs__status-pill--good', warn: 'ocs__callout' };
    element.className = (text && style[tone]) || 'ocs__text';
    element.textContent = text;
}

const note = (text) => `<p class="ocs__text">${text}</p>`;

function signedOutMessage(status, body) {
    status.textContent = 'Sign in to reflect on your sprints and see your growth.';
    status.classList.remove('hidden');
    body.classList.add('hidden');
}

// ---------- Sprint Reflection ----------

/** Renders the Sprint Reflection tab into root. */
export async function initSprintReflection(root) {
    if (!root) return;
    ref.root = root;
    root.innerHTML = `
      <header class="ocs__card">
        <h2 class="ocs__section-title">Sprint Reflection</h2>
        <p class="ocs__text">Rank yourself on each item, write about the evidence behind your ranks, and compare them with your teacher's. 0 means not entered yet.</p>
        <p class="ocs__text" data-sr="status" role="status">Loading…</p>
      </header>
      <div class="hidden" data-sr="body">
        <details class="ocs__card hidden" data-sr="manage">
          <summary>Manage sprints (teachers)</summary>
          <div class="ocs__stack">
            <div data-sr="manage-list"></div>
            <div class="ocs__links">
              <button type="button" class="ocs__btn" data-sr="manage-add">Add a sprint</button>
              <p class="ocs__text" data-sr="manage-status" role="status"></p>
            </div>
            <form class="ocs__stack hidden" data-sr="manage-form">
              <div class="ocs__grid ocs__grid--col2">
                <label class="ocs__field"><b class="ocs__label">Name</b><input class="ocs__input" name="sprintName" maxlength="100" placeholder="Sprint 3" required></label>
                <label class="ocs__field"><b class="ocs__label">Class</b><select class="ocs__input" name="sprintCourse" data-sr="manage-course"></select></label>
                <label class="ocs__field"><b class="ocs__label">Start</b><input class="ocs__input" type="date" name="startDate" required></label>
                <label class="ocs__field"><b class="ocs__label">End (optional)</b><input class="ocs__input" type="date" name="endDate"></label>
              </div>
              <div class="ocs__links">
                <button type="submit" class="ocs__btn accent fill" data-sr="manage-submit">Add sprint</button>
                <button type="button" class="ocs__btn" data-sr="manage-cancel">Cancel</button>
              </div>
            </form>
            <p class="ocs__callout">Every sprint uses the Ground 0 items, so students can compare their ranks across the year. A sprint students have reflected on cannot be deleted. A deleted sprint stays deleted, even one from the school calendar; add it again with the same name and class to bring it back. Sprints marked School calendar are added from the school calendar each time a teacher opens this page, and their dates follow it; add a sprint by hand for anything the calendar does not list. A sprint for one class is shown only to students with that class on their profile; a calendar note such as "CSA Sprint 4 Start" makes one.</p>
          </div>
        </details>
        <section class="ocs__card" aria-label="Choose a sprint">
          <div class="ocs__grid ocs__grid--col2">
            <label class="ocs__field"><b class="ocs__label">Sprint</b><select class="ocs__input" data-sr="sprint"></select><small data-sr="sprint-meta"></small></label>
            <label class="ocs__field hidden" data-sr="student-wrap"><b class="ocs__label">Student</b><select class="ocs__input" data-sr="student"></select></label>
          </div>
          <p class="ocs__callout hidden" data-sr="class-hint">Your class's own sprints appear once your class is on your <a href="${baseurl}/profile">profile</a>.</p>
          <p class="ocs__callout hidden" data-sr="no-sprints"></p>
        </section>
        <form data-sr="form" novalidate></form>
      </div>`;
    bindReflection();
    try {
        await loadShared();
    } catch (e) {
        const status = root.querySelector('[data-sr="status"]');
        if (e instanceof SignedOut) return signedOutMessage(status, root.querySelector('[data-sr="body"]'));
        status.textContent = `Could not load sprint reflections: ${e.message}`;
        return;
    }
    root.querySelector('[data-sr="status"]').classList.add('hidden');
    root.querySelector('[data-sr="body"]').classList.remove('hidden');
    // Teachers and admins only review students; students fill in their own reflection.
    ref.mode = shared.canManage ? 'review' : 'mine';
    root.querySelector('[data-sr="student-wrap"]').classList.toggle('hidden', !shared.canManage);
    root.querySelector('[data-sr="manage"]').classList.toggle('hidden', !shared.canManage);
    root.querySelector('[data-sr="class-hint"]').classList.toggle('hidden', shared.canManage || shared.yourClasses.length > 0);
    root.querySelector('[data-sr="manage-course"]').innerHTML = `<option value="">All classes</option>${shared.classes
        .map((code) => `<option value="${escapeHtml(code)}">${escapeHtml(code)}</option>`).join('')}`;
    ref.sprintId = defaultSprintId();
    renderSprintSelect();
    renderManageList();
    await loadReflection();
}

function renderSprintSelect() {
    const select = ref.root.querySelector('[data-sr="sprint"]');
    select.innerHTML = shared.sprints.map((s) => `<option value="${s.id}">${escapeHtml(sprintLabel(s))}</option>`).join('');
    select.disabled = !shared.sprints.length;
    if (ref.sprintId) select.value = String(ref.sprintId);
    const sprint = shared.sprints.find((s) => s.id === ref.sprintId);
    ref.root.querySelector('[data-sr="sprint-meta"]').textContent = sprint ? sprintDates(sprint) : '';
    const none = ref.root.querySelector('[data-sr="no-sprints"]');
    none.classList.toggle('hidden', shared.sprints.length > 0);
    none.textContent = shared.canManage
        ? 'No sprints yet. Add one under Manage sprints and your students will see it here.'
        : 'Your teacher has not opened a sprint for reflection yet. Check back soon.';
}

async function loadReflection() {
    const form = ref.root.querySelector('[data-sr="form"]');
    ref.dirty = false;
    if (!ref.sprintId) {
        form.innerHTML = '';
        return;
    }
    form.innerHTML = note('Loading…');
    try {
        if (ref.mode === 'review') {
            await loadRoster();
            if (!ref.studentId) {
                form.innerHTML = note('No students to review yet.');
                return;
            }
            ref.view = await call(`/${ref.sprintId}/reflections/${ref.studentId}`);
        } else {
            ref.view = await call(`/${ref.sprintId}/reflection`);
        }
        renderForm();
    } catch (e) {
        form.innerHTML = `<p class="ocs__callout" role="alert">${escapeHtml(e instanceof SignedOut ? 'Sign in again to continue.' : e.message)}</p>`;
    }
}

async function loadRoster() {
    ref.roster = await call(`/${ref.sprintId}/reflections`);
    if (!ref.roster.some((r) => r.personId === ref.studentId)) {
        ref.studentId = ref.roster.length ? ref.roster[0].personId : null;
    }
    const select = ref.root.querySelector('[data-sr="student"]');
    select.innerHTML = ref.roster.map((r) => {
        const mark = r.reviewed ? '✓ reviewed' : r.submitted ? `submitted · ${r.ranked} ranked` : 'not started';
        return `<option value="${r.personId}">${escapeHtml(r.name || r.uid)} (${mark})</option>`;
    }).join('');
    if (ref.studentId) select.value = String(ref.studentId);
}

function renderForm() {
    const view = ref.view;
    const review = ref.mode === 'review';
    const student = view.student;
    const teacher = view.teacher;
    const form = ref.root.querySelector('[data-sr="form"]');
    const ranked = Object.keys(student.ranks).length;
    const totalItems = sections().reduce((n, s) => n + s.items.length, 0);
    // The teacher's columns stay out of a student's way until there is feedback to put in them.
    const showTeacher = review || Boolean(view.teacherUpdatedAt);

    const who = review ? escapeHtml(view.personName || 'This student') : 'You';
    const savedLine = view.updatedAt ? `${who} saved ${fmtWhen(view.updatedAt)} · ${ranked} of ${totalItems} ranked` : `${who} ${review ? 'has' : 'have'} not saved this reflection yet`;
    const feedbackLine = view.teacherUpdatedAt
        ? `Teacher feedback from ${escapeHtml(view.teacherName || 'your teacher')} · ${fmtWhen(view.teacherUpdatedAt)}`
        : 'No teacher feedback yet';

    form.innerHTML = `
      <section class="ocs__card" aria-label="Progress">
        <div class="ocs__grid ocs__grid--col2">
          <div class="ocs__grid-cell"><b class="ocs__label">${review ? 'Student' : 'Your reflection'}</b><p class="ocs__text">${savedLine}</p></div>
          <div class="ocs__grid-cell"><b class="ocs__label">Teacher</b><p class="ocs__text">${feedbackLine}</p></div>
        </div>
        ${!review && teacher.overall ? `
          <div class="ocs__callout"><b class="ocs__label">Overall comment from your teacher</b>${quote(teacher.overall)}</div>` : ''}
      </section>
      ${shared.template.evaluations.map((evaluation, i) => evaluationCard(evaluation, i + 1, student, teacher, review, showTeacher)).join('')}
      ${review ? `
        <section class="ocs__card">
          <label class="ocs__field"><b class="ocs__label">Overall comment for ${escapeHtml(view.personName || 'the student')}</b>
            <textarea class="ocs__input" rows="3" maxlength="2000" data-overall>${escapeHtml(teacher.overall || '')}</textarea></label>
        </section>` : ''}
      <div class="ocs__card ocs__retrospective-save">
        <div class="ocs__links">
          <button type="submit" class="ocs__btn accent fill">${review ? 'Save feedback' : 'Save reflection'}</button>
          <p class="ocs__text" data-sr="save-status" role="status"></p>
        </div>
      </div>`;
    updateProgress();
}

/** Recounts what is ranked in each section. */
function updateProgress() {
    const form = ref.root.querySelector('[data-sr="form"]');
    const rankSelector = ref.mode === 'review' ? '[data-trank]' : '[data-rank]';
    form.querySelectorAll('[data-section]').forEach((section) => {
        const ranks = [...section.querySelectorAll(rankSelector)];
        const filled = ranks.filter((el) => Number(el.value)).length;
        const count = section.querySelector('[data-section-count]');
        count.textContent = `${filled} of ${ranks.length} ranked`;
        count.classList.toggle('ocs__status-pill--good', filled === ranks.length);
    });
}

/** Text someone wrote, with its line breaks kept. */
function quote(text, empty = '—') {
    return text ? `<p class="ocs__text">${withBreaks(text)}</p>` : note(empty);
}

/** Escapes text and keeps its line breaks as <br>. */
function withBreaks(text) {
    return escapeHtml(text).replace(/\r?\n/g, '<br>');
}

/** A written answer: a text box for its student, plain text for the teacher reviewing it. */
function answerField(key, label, prompt, text, review, rows) {
    const help = prompt ? `<small>${escapeHtml(prompt)}</small>` : '';
    return review
        ? `<div class="ocs__field"><b class="ocs__label">${escapeHtml(label)}</b>${help}${quote(text, 'Nothing written yet.')}</div>`
        : `<label class="ocs__field"><b class="ocs__label">${escapeHtml(label)}</b>${help}<textarea class="ocs__input" rows="${rows}" maxlength="2000" data-text="${key}">${escapeHtml(text || '')}</textarea></label>`;
}

/** One evaluation item as a grid cell: the student's rank and, once there is feedback, the teacher's. */
function itemCell(item, levels, student, teacher, review, showTeacher) {
    const self = student.ranks[item.id];
    const theirs = teacher.ranks[item.id];
    const comment = teacher.comments[item.id] || '';
    const area = escapeHtml(item.area);
    const name = (rank) => `${rank} · ${escapeHtml(levels.find((l) => l.rank === rank)?.name)}`;
    const picker = (attribute, selected, label) => `<select class="ocs__input" ${attribute}="${item.id}" aria-label="${label} for ${area}">
        <option value="0">0 · not entered</option>
        ${levels.map((l) => `<option value="${l.rank}" ${l.rank === selected ? 'selected' : ''}>${name(l.rank)}</option>`).join('')}</select>`;
    const rankField = (label, editable, attribute, rank, aria) => `
        <div class="ocs__field"><b class="ocs__label">${label}</b>${editable ? picker(attribute, rank, aria) : note(rank ? name(rank) : '—')}</div>`;
    return `
      <div class="ocs__grid-cell ocs__stack">
        <div><b class="ocs__label">${item.id}</b><strong>${area}</strong></div>
        ${rankField(review ? 'Student' : 'You', !review, 'data-rank', self, 'Your rank')}
        ${showTeacher ? `
          ${rankField('Teacher', review, 'data-trank', theirs, 'Teacher rank')}
          <div data-match="${item.id}">${matchPill(self, theirs)}</div>
          ${review
              ? `<input class="ocs__input" maxlength="1000" data-tcomment="${item.id}" value="${escapeHtml(comment)}" placeholder="Comment" aria-label="Comment on ${area}">`
              : (comment ? quote(comment) : '')}` : ''}
      </div>`;
}

function sectionBlock(section, levels, student, teacher, review, showTeacher) {
    const comment = teacher.comments[section.key] || '';
    const feedback = review
        ? `<label class="ocs__field"><b class="ocs__label">Your comment on this summary</b><input class="ocs__input" maxlength="1000" data-tcomment="${section.key}" value="${escapeHtml(comment)}"></label>`
        : (comment ? `<div class="ocs__field"><b class="ocs__label">Teacher</b>${quote(comment)}</div>` : '');
    const summary = answerField(section.key, 'Summary', section.prompt, student.text[section.key], review, 3);
    return `
      <section data-section="${section.key}">
        <div class="ocs__card-header"><h4 class="ocs__section-title">${escapeHtml(section.title)}</h4><b class="ocs__status-pill" data-section-count></b></div>
        <div class="ocs__stack">
          <div class="ocs__grid ocs__grid--card">
            ${section.items.map((item) => itemCell(item, levels, student, teacher, review, showTeacher)).join('')}
          </div>
          ${feedback ? `<div class="ocs__grid ocs__grid--col2">${summary}${feedback}</div>` : summary}
        </div>
      </section>`;
}

function evaluationCard(evaluation, number, student, teacher, review, showTeacher) {
    return `
      <details class="ocs__card" data-eval="${evaluation.key}" ${ref.collapsed.has(evaluation.key) ? '' : 'open'}>
        <summary class="ocs__section-title">${number}. ${escapeHtml(evaluation.title)}</summary>
        <div class="ocs__stack ocs__stack--wide">
          ${showTeacher ? '' : note('Your teacher\'s rank and comments will appear beside yours once they review this sprint.')}
          <details>
            <summary>What the ranks mean</summary>
            <ul class="ocs__entity-list">
              ${evaluation.levels.map((l) => `<li><strong>${l.rank} · ${escapeHtml(l.name)}</strong><br>${escapeHtml(l.description)}</li>`).join('')}
            </ul>
          </details>
          ${evaluation.sections.map((section) => sectionBlock(section, evaluation.levels, student, teacher, review, showTeacher)).join('')}
          <section>
            <h4 class="ocs__section-title">${review ? 'Their reflection' : 'Reflect in writing'}</h4>
            <div class="ocs__grid ocs__grid--col2">
              ${evaluation.prompts.map((p) => answerField(p.key, p.label, '', student.text[p.key], review, 3)).join('')}
            </div>
          </section>
        </div>
      </details>`;
}

/** How the teacher's rank compares with the student's; empty until both have ranked the item. */
function matchPill(self, teacher) {
    if (!self || !teacher) return '';
    if (teacher < self) return '<b class="ocs__status-pill ocs__status-pill--warn">Teacher ranked lower</b>';
    if (teacher > self) return '<b class="ocs__status-pill ocs__status-pill--good">Teacher ranked higher</b>';
    return '<b class="ocs__status-pill ocs__status-pill--neutral">Same rank</b>';
}

function collect(form) {
    const ranks = {};
    const value = (el) => Number(el.value);
    if (ref.mode === 'review') {
        const comments = {};
        form.querySelectorAll('[data-trank]').forEach((el) => { if (value(el)) ranks[el.dataset.trank] = value(el); });
        form.querySelectorAll('[data-tcomment]').forEach((el) => { if (el.value.trim()) comments[el.dataset.tcomment] = el.value; });
        return { ranks, comments, overall: form.querySelector('[data-overall]').value };
    }
    const text = {};
    form.querySelectorAll('[data-rank]').forEach((el) => { if (value(el)) ranks[el.dataset.rank] = value(el); });
    form.querySelectorAll('[data-text]').forEach((el) => { if (el.value.trim()) text[el.dataset.text] = el.value; });
    return { ranks, text };
}

async function save(form) {
    const status = form.querySelector('[data-sr="save-status"]');
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    setStatus(status, 'Saving…');
    try {
        const path = ref.mode === 'review' ? `/${ref.sprintId}/reflections/${ref.studentId}/feedback` : `/${ref.sprintId}/reflection`;
        ref.view = await call(path, { method: 'PUT', body: JSON.stringify(collect(form)) });
        ref.dirty = false;
        if (ref.mode === 'review') await loadRoster();
        renderForm();
        const saved = ref.root.querySelector('[data-sr="save-status"]');
        setStatus(saved, `Saved ${fmtWhen(new Date())}`, 'good');
        if (growth.root) refreshGrowth();
    } catch (e) {
        button.disabled = false;
        setStatus(status, e instanceof SignedOut ? 'Your session ended. Sign in again, then save.' : e.message, 'warn');
    }
}

function confirmLeave() {
    return !ref.dirty || window.confirm('You have unsaved changes. Leave without saving?');
}

function bindReflection() {
    const root = ref.root;
    root.addEventListener('change', async (event) => {
        const target = event.target;
        if (target.matches('[data-sr="sprint"]')) {
            if (!confirmLeave()) { target.value = String(ref.sprintId); return; }
            ref.sprintId = Number(target.value);
            writeStore(SPRINT_KEY, String(ref.sprintId));
            renderSprintSelect();
            await loadReflection();
        } else if (target.matches('[data-sr="student"]')) {
            if (!confirmLeave()) { target.value = String(ref.studentId); return; }
            ref.studentId = Number(target.value);
            await loadReflection();
        }
    });
    root.addEventListener('input', (event) => {
        if (!event.target.closest('[data-sr="form"]')) return;
        ref.dirty = true;
        const status = root.querySelector('[data-sr="save-status"]');
        if (status) setStatus(status, 'Unsaved changes');
        const id = event.target.dataset.rank || event.target.dataset.trank;
        const match = id && root.querySelector(`[data-match="${id}"]`);
        if (match) {
            const self = ref.mode === 'review' ? ref.view.student.ranks[id] : Number(event.target.value);
            const teacher = ref.mode === 'review' ? Number(event.target.value) : ref.view.teacher.ranks[id];
            match.innerHTML = matchPill(self, teacher);
        }
        updateProgress();
    });
    // Saving redraws the form, so remember which evaluations are closed. toggle does not bubble.
    root.addEventListener('toggle', (event) => {
        const key = event.target.dataset.eval;
        if (!key || !event.target.isConnected) return;
        if (event.target.open) ref.collapsed.delete(key);
        else ref.collapsed.add(key);
    }, true);
    root.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (event.target.matches('[data-sr="form"]')) await save(event.target);
        if (event.target.matches('[data-sr="manage-form"]')) await saveSprint(event.target);
    });
    root.addEventListener('click', async (event) => {
        const button = event.target.closest('button');
        if (!button) return;
        if (button.dataset.editSprint) {
            openSprintForm(Number(button.dataset.editSprint));
        } else if (button.dataset.deleteSprint) {
            await deleteSprint(Number(button.dataset.deleteSprint));
        } else if (button.matches('[data-sr="manage-add"]')) {
            openSprintForm(null);
        } else if (button.matches('[data-sr="manage-cancel"]')) {
            closeSprintForm();
        }
    });
    window.addEventListener('beforeunload', (event) => {
        if (ref.dirty) { event.preventDefault(); event.returnValue = ''; }
    });
}

// ---------- Manage sprints (teachers) ----------

function renderManageList() {
    const list = ref.root.querySelector('[data-sr="manage-list"]');
    list.innerHTML = !shared.sprints.length ? note('No sprints yet.') : `
      <div class="ocs__grid ocs__grid--card">${shared.sprints.map((s) => `
        <div class="ocs__grid-cell ocs__stack">
          <div><strong>${escapeHtml(s.name)}</strong>${note(sprintDates(s))}</div>
          <div class="ocs__links">
            <b class="ocs__status-pill ${s.course ? 'ocs__status-pill--good' : 'ocs__status-pill--neutral'}">${s.course ? escapeHtml(s.course) : 'All classes'}</b>
            ${shared.calendarKeys.has(sprintKey(s)) ? '<b class="ocs__status-pill">School calendar</b>' : ''}
          </div>
          <div class="ocs__links">
            <button type="button" class="ocs__btn small" data-edit-sprint="${s.id}">Edit</button>
            <button type="button" class="ocs__btn small alert-red" data-delete-sprint="${s.id}">Delete</button>
          </div>
        </div>`).join('')}
      </div>`;
}

/** Opens the sprint form, filled in to edit the sprint with this id or blank to add one. */
function openSprintForm(id) {
    const form = ref.root.querySelector('[data-sr="manage-form"]');
    const sprint = shared.sprints.find((s) => s.id === id);
    ref.editingId = sprint ? id : null;
    const { sprintName, sprintCourse, startDate, endDate } = form.elements;
    sprintName.value = sprint ? sprint.name : '';
    sprintCourse.value = sprint && sprint.course ? sprint.course : '';
    startDate.value = sprint ? sprint.startDate : '';
    endDate.value = sprint && sprint.endDate ? sprint.endDate : '';
    form.querySelector('[data-sr="manage-submit"]').textContent = sprint ? 'Save changes' : 'Add sprint';
    setStatus(ref.root.querySelector('[data-sr="manage-status"]'), sprint ? `Editing ${sprintLabel(sprint)}` : '');
    form.classList.remove('hidden');
    sprintName.focus();
}

function closeSprintForm() {
    ref.editingId = null;
    ref.root.querySelector('[data-sr="manage-form"]').classList.add('hidden');
    setStatus(ref.root.querySelector('[data-sr="manage-status"]'), '');
}

async function saveSprint(form) {
    const status = ref.root.querySelector('[data-sr="manage-status"]');
    const { sprintName, sprintCourse, startDate, endDate } = form.elements;
    const body = { name: sprintName.value, course: sprintCourse.value || null, startDate: startDate.value || null, endDate: endDate.value || null };
    setStatus(status, 'Saving…');
    try {
        const editing = ref.editingId;
        const saved = await call(editing ? `/${editing}` : '', { method: editing ? 'PUT' : 'POST', body: JSON.stringify(body) });
        await loadShared(true);
        closeSprintForm();
        setStatus(status, editing ? `Saved ${sprintLabel(saved)}.` : `Added ${sprintLabel(saved)}. ${saved.course ? `Students in ${saved.course}` : 'Students'} can reflect on it now.`, editing ? 'good' : '');
        if (!editing && confirmLeave()) {
            ref.sprintId = saved.id;
            writeStore(SPRINT_KEY, String(saved.id));
            renderSprintSelect();
            renderManageList();
            await loadReflection();
        } else {
            renderSprintSelect();
            renderManageList();
        }
        if (growth.root) refreshGrowth();
    } catch (e) {
        setStatus(status, e.message, 'warn');
    }
}

async function deleteSprint(id) {
    const sprint = shared.sprints.find((s) => s.id === id);
    if (!sprint || !window.confirm(`Delete ${sprintLabel(sprint)}?`)) return;
    const status = ref.root.querySelector('[data-sr="manage-status"]');
    try {
        await call(`/${id}`, { method: 'DELETE' });
        await loadShared(true);
        if (ref.editingId === id) closeSprintForm();
        if (ref.sprintId === id) ref.sprintId = defaultSprintId();
        renderSprintSelect();
        renderManageList();
        setStatus(status, `Deleted ${sprintLabel(sprint)}.`, 'good');
        await loadReflection();
        if (growth.root) refreshGrowth();
    } catch (e) {
        setStatus(status, e.message, 'warn');
    }
}

// ---------- Growth Over Time ----------

/** Renders the Growth Over Time tab into root. */
export async function initGrowthOverTime(root) {
    if (!root) return;
    growth.root = root;
    root.innerHTML = `
      <header class="ocs__card">
        <h2 class="ocs__section-title">Growth Over Time</h2>
        <p class="ocs__text">How your Ground 0 ranks, and your teacher's, change from sprint to sprint, and what you wrote along the way.</p>
        <p class="ocs__text" data-sg="status" role="status">Loading…</p>
      </header>
      <div class="hidden" data-sg="body">
        <section class="ocs__card" aria-label="Summary">
          <div class="ocs__stack">
            <div class="ocs__grid ocs__grid--col2 hidden" data-sg="viewer">
              <label class="ocs__field"><b class="ocs__label">Showing</b><select class="ocs__input" data-sg="person"></select></label>
            </div>
            <div class="ocs__grid ocs__grid--card" data-sg="tiles"></div>
          </div>
        </section>
        <section class="ocs__card">
          <div class="ocs__card-header">
            <h3 class="ocs__section-title">Ranks across the year</h3>
            <div class="ocs__links">
              <select class="ocs__input" data-sg="view" aria-label="What to chart"></select>
              <div class="ocs__links" data-sg="perspective" role="group" aria-label="Whose ranks">
                <button type="button" class="ocs__btn accent fill" data-perspective="self" aria-pressed="true">Self</button>
                <button type="button" class="ocs__btn" data-perspective="teacher" aria-pressed="false">Teacher</button>
              </div>
            </div>
          </div>
          <p class="ocs__text" data-sg="chart-note"></p>
          <div data-sg="chart"></div>
        </section>
        <section class="ocs__card">
          <h3 class="ocs__section-title">Change since the first sprint</h3>
          <div class="ocs__stack">
            <p class="ocs__text">First rank → latest rank for each item, largest growth first.</p>
            <div data-sg="changes"></div>
          </div>
        </section>
        <details class="ocs__card">
          <summary>Every rank by sprint</summary>
          <div class="ocs__stack">
            <p class="ocs__text">Self · teacher for each item.</p>
            <div data-sg="all"></div>
          </div>
        </details>
        <section class="ocs__card">
          <h3 class="ocs__section-title">In your words</h3>
          <div class="ocs__stack">
            <p class="ocs__text">Your retrospective answers each sprint, and your teacher's overall comment.</p>
            <div data-sg="story"></div>
          </div>
        </section>
      </div>`;
    bindGrowth();
    await refreshGrowth();
}

async function refreshGrowth() {
    const root = growth.root;
    const status = root.querySelector('[data-sg="status"]');
    const body = root.querySelector('[data-sg="body"]');
    try {
        await loadShared();
        if (shared.canManage && !root.querySelector('[data-sg="person"]').options.length) await loadGrowthPeople();
        growth.progress = await call(growth.personId ? `/progress/${growth.personId}` : '/progress');
    } catch (e) {
        if (e instanceof SignedOut) return signedOutMessage(status, body);
        status.textContent = `Could not load your growth: ${e.message}`;
        status.classList.remove('hidden');
        return;
    }
    status.classList.add('hidden');
    body.classList.remove('hidden');
    renderViewSelect();
    renderGrowth();
}

async function loadGrowthPeople() {
    const select = growth.root.querySelector('[data-sg="person"]');
    growth.root.querySelector('[data-sg="viewer"]').classList.remove('hidden');
    const last = shared.sprints[shared.sprints.length - 1];
    const roster = last ? await call(`/${last.id}/reflections`) : [];
    select.innerHTML = `<option value="">My own growth</option>${roster.map((r) => `<option value="${r.personId}">${escapeHtml(r.name || r.uid)}</option>`).join('')}`;
}

function renderViewSelect() {
    const select = growth.root.querySelector('[data-sg="view"]');
    const options = [`<option value="sections">Section averages</option>`];
    shared.template.evaluations.forEach((evaluation) => {
        options.push(`<optgroup label="${escapeHtml(evaluation.title)}">${evaluation.sections.map((s) => `<option value="section:${s.key}">${escapeHtml(s.title)}</option>`).join('')}</optgroup>`);
    });
    options.push(`<optgroup label="One item, self vs teacher">${growth.progress.items.map((i) => `<option value="item:${i.id}">${i.id} ${escapeHtml(i.area)}</option>`).join('')}</optgroup>`);
    select.innerHTML = options.join('');
    select.value = growth.viewKey;
    if (select.value !== growth.viewKey) { growth.viewKey = 'sections'; select.value = 'sections'; }
}

const average = (values) => {
    const known = values.filter((v) => v != null);
    return known.length ? Math.round((known.reduce((a, b) => a + b, 0) / known.length) * 10) / 10 : null;
};
const first = (values) => values.find((v) => v != null) ?? null;
const last = (values) => [...values].reverse().find((v) => v != null) ?? null;

/** Per sprint, the average of every item's rank from one perspective. */
function overall(progress, perspective) {
    return progress.sprints.map((_, i) => average(progress.items.map((item) => item[perspective][i])));
}

function renderGrowth() {
    const progress = growth.progress;
    const person = growth.personId ? 'This student' : 'You';
    const reflected = progress.sprints.filter((_, i) => progress.items.some((item) => item.self[i] != null)
        || Object.keys(progress.text[i] || {}).length).length;
    const selfAvg = overall(progress, 'self');
    const teacherAvg = overall(progress, 'teacher');
    const changes = progress.items.map((item) => ({
        item,
        selfFrom: first(item.self), selfTo: last(item.self),
        teacherFrom: first(item.teacher), teacherTo: last(item.teacher),
        known: item.self.filter((v) => v != null).length,
        teacherKnown: item.teacher.filter((v) => v != null).length,
    }));
    const growing = changes.filter((c) => c.known > 1 && c.selfTo - c.selfFrom > 0).sort((a, b) => (b.selfTo - b.selfFrom) - (a.selfTo - a.selfFrom));
    const latestIndex = progress.sprints.map((_, i) => i).filter((i) => progress.items.some((item) => item.self[i] != null && item.teacher[i] != null)).pop();
    const gaps = latestIndex == null ? [] : progress.items
        .filter((item) => item.self[latestIndex] != null && item.teacher[latestIndex] != null)
        .map((item) => ({ item, gap: item.teacher[latestIndex] - item.self[latestIndex] }))
        .sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));

    const trend = (values) => {
        const from = first(values);
        const to = last(values);
        if (to == null) return { value: '—', note: 'no ranks yet' };
        if (from === to || values.filter((v) => v != null).length < 2) return { value: to.toFixed(1), note: 'average of all items' };
        const delta = Math.round((to - from) * 10) / 10;
        return { value: to.toFixed(1), note: `${delta > 0 ? '+' : ''}${delta} since the first sprint`, tone: delta > 0 ? 'good' : 'warn' };
    };
    const tile = (label, value, detail, tone) => `
        <div class="ocs__grid-cell">
          <b class="ocs__label">${label}</b><strong class="ocs__hub-card-title">${value}</strong>
          ${tone ? `<b class="ocs__status-pill ocs__status-pill--${tone}">${detail}</b>` : note(detail)}
        </div>`;
    const selfTrend = trend(selfAvg);
    const teacherTrend = trend(teacherAvg);
    growth.root.querySelector('[data-sg="tiles"]').innerHTML = [
        tile('Sprints reflected', `${reflected} of ${progress.sprints.length}`, reflected ? 'with ranks or writing' : 'start in Sprint Reflection'),
        tile('Self rank', selfTrend.value, selfTrend.note, selfTrend.tone),
        tile('Teacher rank', teacherTrend.value, teacherTrend.note, teacherTrend.tone),
        tile('Most growth', growing.length ? escapeHtml(growing[0].item.area) : '—',
            growing.length ? `${growing[0].selfFrom} → ${growing[0].selfTo} (self)` : 'needs ranks from two sprints'),
        tile('Biggest gap with teacher', gaps.length && gaps[0].gap !== 0 ? escapeHtml(gaps[0].item.area) : '—',
            gaps.length && gaps[0].gap !== 0 ? `teacher ${gaps[0].gap > 0 ? '+' : ''}${gaps[0].gap} vs self, ${escapeHtml(sprintLabel(progress.sprints[latestIndex]))}` : (gaps.length ? 'you and your teacher agree' : 'needs teacher ranks')),
    ].join('');

    renderChart();

    const delta = (from, to, count) => {
        if (from == null || to == null) return '—';
        if (count < 2) return `${to} (one sprint)`;
        const d = to - from;
        const tone = d > 0 ? 'good' : d < 0 ? 'warn' : 'neutral';
        return `${from} → ${to} <b class="ocs__status-pill ocs__status-pill--${tone}">${d > 0 ? '+' : ''}${d === 0 ? '±0' : d}</b>`;
    };
    const sorted = [...changes].filter((c) => c.selfTo != null || c.teacherTo != null)
        .sort((a, b) => ((b.selfTo ?? 0) - (b.selfFrom ?? 0)) - ((a.selfTo ?? 0) - (a.selfFrom ?? 0)));
    growth.root.querySelector('[data-sg="changes"]').innerHTML = !sorted.length
        ? note(`${person === 'You' ? 'Rank yourself in Sprint Reflection' : 'No ranks yet'}; changes appear once there are ranks from two sprints.`)
        : `<div class="ocs__table-wrap"><table class="ocs__table">
            <thead><tr><th>ID</th><th>Area</th><th>Self</th><th>Teacher</th></tr></thead>
            <tbody>${sorted.map((c) => `<tr><td>${c.item.id}</td><td>${escapeHtml(c.item.area)}</td><td>${delta(c.selfFrom, c.selfTo, c.known)}</td><td>${delta(c.teacherFrom, c.teacherTo, c.teacherKnown)}</td></tr>`).join('')}</tbody>
          </table></div>`;

    growth.root.querySelector('[data-sg="all"]').innerHTML = !progress.sprints.length ? note('No sprints yet.') : `
      <div class="ocs__table-wrap"><table class="ocs__table">
        <thead><tr><th>Item</th>${progress.sprints.map((s) => `<th>${escapeHtml(sprintLabel(s))}</th>`).join('')}</tr></thead>
        <tbody>${progress.items.map((item) => `<tr><td>${item.id} ${escapeHtml(item.area)}</td>${progress.sprints.map((_, i) =>
            `<td>${item.self[i] ?? '–'} · ${item.teacher[i] ?? '–'}</td>`).join('')}</tr>`).join('')}</tbody>
      </table></div>`;

    const labels = prompts();
    const story = progress.sprints.map((sprint, i) => ({ sprint, text: progress.text[i] || {}, overall: progress.teacherOverall[i] }))
        .filter((s) => STORY_KEYS.some((k) => s.text[k]) || s.overall);
    growth.root.querySelector('[data-sg="story"]').innerHTML = !story.length
        ? note('Nothing written yet. Your answers to the retrospective questions will collect here, sprint by sprint.')
        : `<div class="ocs__grid ocs__grid--col2">${story.map((s) => `
            <article class="ocs__grid-cell ocs__stack">
              <strong>${escapeHtml(sprintLabel(s.sprint))}</strong>
              ${STORY_KEYS.filter((k) => s.text[k]).map((k) => `<div><b class="ocs__label">${escapeHtml(labels[k])}</b>${quote(s.text[k])}</div>`).join('')}
              ${s.overall ? `<div class="ocs__callout"><b class="ocs__label">Teacher</b>${quote(s.overall)}</div>` : ''}
            </article>`).join('')}</div>`;
}

function chartSeries() {
    const progress = growth.progress;
    const key = growth.viewKey;
    const perspective = growth.perspective;
    if (key.startsWith('item:')) {
        const item = progress.items.find((i) => i.id === key.slice(5));
        return { series: [{ name: 'Self', data: item.self }, { name: 'Teacher', data: item.teacher }], dashed: [0, 4], note: `${item.id} ${item.area}: your rank and your teacher's.`, both: true };
    }
    if (key.startsWith('section:')) {
        const section = sections().find((s) => s.key === key.slice(8));
        const ids = new Set(section.items.map((i) => i.id));
        const series = progress.items.filter((i) => ids.has(i.id)).map((i) => ({ name: `${i.id} ${i.area}`, data: i[perspective] }));
        return { series, note: `${section.title}, ${perspective === 'self' ? 'self' : 'teacher'} ranks.` };
    }
    const series = sections().map((section) => {
        const ids = new Set(section.items.map((i) => i.id));
        const rows = progress.items.filter((i) => ids.has(i.id));
        return { name: section.title, data: progress.sprints.map((_, s) => average(rows.map((r) => r[perspective][s]))) };
    });
    return { series, note: `Average ${perspective === 'self' ? 'self' : 'teacher'} rank in each section.` };
}

function renderChart() {
    const target = growth.root.querySelector('[data-sg="chart"]');
    const caption = growth.root.querySelector('[data-sg="chart-note"]');
    if (growth.chart) { growth.chart.destroy(); growth.chart = null; }
    const progress = growth.progress;
    const { series, dashed, note: text, both } = chartSeries();
    growth.root.querySelector('[data-sg="perspective"]').classList.toggle('hidden', Boolean(both));
    const hasData = series.some((s) => s.data.some((v) => v != null));
    if (!progress.sprints.length || !hasData) {
        target.innerHTML = '';
        caption.textContent = progress.sprints.length ? 'No ranks to chart yet.' : 'No sprints yet.';
        return;
    }
    caption.textContent = `${text}${progress.sprints.length === 1 ? ' Lines appear once there is a second sprint.' : ''}`;
    if (!window.ApexCharts) {
        target.innerHTML = note('The chart library did not load; see "Every rank by sprint" below.');
        return;
    }
    target.innerHTML = '';
    growth.chart = new window.ApexCharts(target, {
        chart: { type: 'line', height: 300, toolbar: { show: false }, background: 'transparent', zoom: { enabled: false } },
        series,
        colors: both ? ['#f59e0b', '#34d399'] : COLORS,
        stroke: { width: 2, curve: 'straight', dashArray: dashed || 0 },
        markers: { size: 5 },
        xaxis: { categories: progress.sprints.map(sprintLabel), labels: { style: { colors: '#9ca3af' } } },
        yaxis: { min: 0, max: 5, tickAmount: 5, labels: { style: { colors: '#9ca3af' }, formatter: (v) => (v == null ? '' : Number(v).toFixed(0)) } },
        grid: { borderColor: 'rgba(148,163,184,0.25)' },
        legend: { labels: { colors: '#d1d5db' } },
        theme: { mode: 'dark' },
        tooltip: { theme: 'dark', y: { formatter: (v) => (v == null ? 'not ranked' : String(v)) } },
    });
    growth.chart.render();
}

function bindGrowth() {
    const root = growth.root;
    root.addEventListener('change', async (event) => {
        if (event.target.matches('[data-sg="view"]')) {
            growth.viewKey = event.target.value;
            renderChart();
        } else if (event.target.matches('[data-sg="person"]')) {
            growth.personId = event.target.value ? Number(event.target.value) : null;
            await refreshGrowth();
        }
    });
    root.addEventListener('click', (event) => {
        const button = event.target.closest('[data-perspective]');
        if (!button) return;
        growth.perspective = button.dataset.perspective;
        root.querySelectorAll('[data-perspective]').forEach((b) => {
            b.setAttribute('aria-pressed', String(b === button));
            b.classList.toggle('accent', b === button);
            b.classList.toggle('fill', b === button);
        });
        renderChart();
    });
}
