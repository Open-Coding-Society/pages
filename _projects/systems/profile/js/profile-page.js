// Starts every part of /profile (index.md in this system) and keeps the
// identity card and the setup checklist at the top of the page in step with them.
// `profile` (js/profile-backend.js) is what every part loads and saves through: a
// FlaskProfile, or a SpringProfile on a site that runs Spring. The layout's starter builds
// it, so these modules only import each other, with ./ paths. A Flask-only site has no
// Face ID or Gist card, and changes the password here.
import { initAccountForm } from './profile-account.js';
import { initClasses } from './profile-classes.js';
import { initFaceRegistration } from './profile-face.js';
import { initPasswordForm } from './profile-password.js';
import { initPersonas } from './profile-personas.js';
import { initSkillCheckIn } from './profile-skills.js';
import { initialsOf, setupSteps } from './profile-model.js';

const byId = id => document.getElementById(id);

function renderIdentity(user, coursesEnabled) {
    const name = user.name?.trim() || 'Your profile';
    byId('profileName').textContent = name;
    const avatar = byId('profileAvatar');
    avatar.textContent = initialsOf(user.name);
    avatar.title = name;
    byId('profileHandle').textContent = [user.uid && `@${user.uid}`, user.email].filter(Boolean).join(' · ');
    if (coursesEnabled) byId('profileSchool').textContent = user.school || '';
}

// Returns update(partial): merge what one part of the page learned and redraw the list. A site with
// nothing to set up has no list.
function createSetupChecklist(list, features) {
    if (!list) return () => {};
    const state = {};
    function render() {
        list.replaceChildren(...setupSteps(state, features).map(step => {
            const item = document.createElement('li');
            const mark = document.createElement('span');
            mark.className = 'ocs__check';
            mark.setAttribute('aria-hidden', 'true');
            mark.textContent = step.done ? '✓' : '○';
            const link = document.createElement('a');
            link.href = step.href;
            link.textContent = step.label;
            const value = document.createElement('span');
            value.className = `ocs__status-pill ocs__status-pill--${step.done ? 'good' : 'neutral'}`;
            value.textContent = step.value;
            item.append(mark, link, value);
            return item;
        }));
    }
    render();
    return partial => {
        Object.assign(state, partial);
        render();
    };
}

// The Gist include (_includes/profile-gist-connection.html) sets data-connected on its
// state line when GitHub answers. A new state line without it means the check failed.
function watchGistConnection(updateSetup) {
    const state = byId('gist-connection-state');
    if (!state) return;
    const read = () => updateSetup({ gistConnected: state.dataset.connected === 'true' });
    new MutationObserver(read)
        .observe(state, { attributes: true, attributeFilter: ['data-connected'], childList: true, characterData: true, subtree: true });
    // GitHub may have answered before this module ran.
    if (state.dataset.connected !== undefined) read();
}

function readCourses() {
    try {
        return JSON.parse(byId('profileCourses').textContent);
    } catch (error) {
        console.error('The course list is not valid JSON:', error);
        return [];
    }
}

// passwordRules is Login's password rule for the Password card, which only a Flask-only site has.
// tour is the site tour's row in the setup list ({ url, finished }), or null on a site without one.
export function initProfilePage({ profile, coursesEnabled = true, personasEnabled = true, passwordRules = null, tour = null }) {
    const updateSetup = createSetupChecklist(byId('profileSetup'), { usesSpring: profile.usesSpring, coursesEnabled, personasEnabled, tour });
    const report = part => error => console.error(`Error starting the ${part}:`, error);

    initAccountForm({
        profile,
        form: byId('profileSettingsForm'),
        saveButton: byId('saveChangesBtn'),
        status: byId('saveStatus'),
        coursesEnabled,
        onSaved: user => renderIdentity(user, coursesEnabled),
    }).then(user => {
        if (user) renderIdentity(user, coursesEnabled);
    }).catch(report('account form'));

    if (coursesEnabled) {
        initClasses({
            profile,
            list: byId('classesContainer'),
            form: byId('addClassForm'),
            select: byId('addClassSelect'),
            status: byId('classesStatus'),
            courses: readCourses(),
            onChange: classes => updateSetup({ classes }),
        }).catch(report('classes'));
    }

    if (personasEnabled) {
        initPersonas({
            profile,
            container: byId('personaSelectionContainer'),
            progress: byId('personaProgress'),
            editButton: byId('personaEditBtn'),
            onChange: (personaCount, complete) => {
                updateSetup({ personaCount });
                byId('skillsCard').hidden = !complete;
            },
        }).catch(report('personas'));

        initSkillCheckIn({
            profile,
            form: byId('skillSnapshotForm'),
            project: byId('snapshotProjectName'),
            status: byId('snapshotStatus'),
        });
    }

    if (!profile.usesSpring) {
        initPasswordForm({
            profile,
            form: byId('passwordForm'),
            current: byId('currentPasswordInput'),
            next: byId('newPasswordInput'),
            button: byId('changePasswordBtn'),
            status: byId('passwordStatus'),
            rules: passwordRules,
        });
        return;
    }

    // Face ID and the Gist connection are saved in Spring.

    initFaceRegistration({
        profile,
        pill: byId('regStatusText'),
        openButton: byId('openScannerBtn'),
        modal: byId('webcamOverlay'),
        video: byId('webcamControl'),
        canvas: byId('captureCanvas'),
        status: byId('scannerStatus'),
        captureButton: byId('captureFaceBtn'),
        onChange: faceRegistered => updateSetup({ faceRegistered }),
    }).catch(report('Face ID check'));

    watchGistConnection(updateSetup);
}
