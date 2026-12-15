// Browser wiring for the Journey Check-in: builds the panel once, with the real backends.
// The panel, record, progress and submission modules take these as arguments, so only this
// file knows about config.js, the Flask profile, Spring scores, gist.js and grading.js.
import { pythonURI, javaURI, fetchOptions } from '@assets/js/api/config.js';
import { Backend } from '@assets/js/login/backend.js';
import { FlaskProfile } from '@assets/js/projects/profile/profile-backend.js';
import { fetchLevelScores } from '@assets/js/projects/cs-pathway/services/PathwayScoreApi.js';
import { exportToGist } from '@assets/js/gist.js';
import { gradingMessage } from '@assets/js/projects/grades/submissions/grading.js';
import { OnboardingStore } from './onboarding-store.js';
import { loadJourneyProgress } from './journey-progress.js';
import { JourneySubmission } from './journey-submission.js';
import { JourneyCheckinPanel } from './journey-checkin-panel.js';

let panel = null;

/** The page's one Journey Check-in panel, created on first use. */
export function journeyCheckinPanel() {
  if (panel) return panel;
  const root = document.querySelector('[data-journey-checkin]');
  const baseurl = root?.closest('[data-onboarding-view]')?.dataset.baseurl || '';
  const profile = new FlaskProfile({ flask: new Backend(pythonURI, fetchOptions) });
  const store = new OnboardingStore({ profile });
  panel = new JourneyCheckinPanel({
    root,
    baseurl,
    storage: window.localStorage,
    loadSaved: () => loadJourneyProgress({ store, profile, fetchScores: fetchLevelScores }),
    submission: new JourneySubmission({ javaURI, pythonURI, fetchOptions, exportToGist, gradingMessage }),
  });
  return panel;
}
