import { pythonURI, fetchOptions } from '@assets/js/api/config.js';
import { Backend } from '@assets/js/login/backend.js';
import { FlaskProfile } from '@assets/js/projects/profile/profile-backend.js';
import { CHALLENGES, challengeStatus, viewerPath } from './onboarding-data.js';
import { courseMenus } from './onboarding-courses.js';
import { renderCourses } from './onboarding-course-view.js';
import { OnboardingStore } from './onboarding-store.js';

const root = document.querySelector('[data-onboarding]');
const baseurl = root.dataset.baseurl;
const status = root.querySelector('[data-onboarding-status]');
const playGrid = root.querySelector('[data-onboarding-cards="play"]');
const buildGrid = root.querySelector('[data-onboarding-cards="build"]');
const intro = root.querySelector('[data-onboarding-intro]');
const courseList = root.querySelector('[data-onboarding-courses]');
const showAllButton = root.querySelector('[data-onboarding-show-all]');
const courses = JSON.parse(document.querySelector('[data-onboarding-course-data]').textContent);

// "Show all links" lasts for this visit only, so it never changes saved progress.
function showCourses(unlocked, showAll = false) {
  intro.hidden = courses.length === 0;
  showAllButton.setAttribute('aria-pressed', String(showAll));
  showAllButton.onclick = () => showCourses(unlocked, !showAll);
  renderCourses(courseList, courseMenus(courses, unlocked, showAll), baseurl);
}

function render(unlocked) {
  playGrid.replaceChildren();
  buildGrid.replaceChildren();
  for (const challenge of CHALLENGES) {
    const card = document.createElement('article');
    card.className = 'ocs__grid-cell';
    const link = document.createElement('a');
    link.href = viewerPath(challenge.id, baseurl);
    link.setAttribute('aria-label', `Open ${challenge.title}`);
    const image = document.createElement('img');
    image.className = 'ocs__image-frame ocs__image-frame--thumbnail';
    image.src = `${baseurl}${challenge.image}`;
    image.alt = '';
    image.loading = 'lazy';
    link.append(image);
    const heading = document.createElement('h3');
    const title = document.createElement('a');
    title.href = link.href;
    title.textContent = challenge.title;
    heading.append(title);
    const description = document.createElement('p');
    description.className = 'ocs__card-description';
    description.textContent = challenge.description;
    const progress = document.createElement('p');
    progress.className = 'ocs__status';
    progress.textContent = challengeStatus(challenge, unlocked);
    card.append(link, heading, description, progress);
    (challenge.direct ? buildGrid : playGrid).append(card);
  }
}

async function start() {
  try {
    const profile = new FlaskProfile({ flask: new Backend(pythonURI, fetchOptions) });
    const store = new OnboardingStore({ profile });
    const progress = await store.read();
    render(progress.unlocked);
    showCourses(progress.unlocked);
    status.textContent = progress.offline
      ? 'Account service unavailable. Offline unlocks stay in this browser and transfer to the next signed-in account.'
      : '';
  } catch (error) {
    console.error('Onboarding progress could not load:', error);
    status.textContent = `Progress could not load: ${error.message} Reload to try again.`;
    render([]);
    // Unknown progress must not hide links a student already earned.
    showCourses([], true);
  }
}

start();
