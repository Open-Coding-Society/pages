// Loads what the Journey Check-in record is built from. Guests keep their unlocks in this
// browser only, so they get a record of unlocks and no account progress; a signed-in student's
// game profile (Flask) and level scores (Spring) must both load, or the record would call
// progress "not saved" that was saved.

/**
 * @param {Object} deps
 * @param {{read: Function}} deps.store an OnboardingStore
 * @param {{gameProfile: Function}} deps.profile a FlaskProfile
 * @param {Function} deps.fetchScores PathwayScoreApi's fetchLevelScores
 * @returns {Promise<{signedIn: boolean, offline: boolean, gameProfile: Object|null, unlocked: string[], scores: Array}>}
 */
export async function loadJourneyProgress({ store, profile, fetchScores }) {
  const progress = await store.read();
  const offline = progress.offline === true;
  if (!progress.user) {
    return { signedIn: false, offline, gameProfile: null, unlocked: progress.unlocked, scores: [] };
  }
  const [gameProfile, scores] = await Promise.all([profile.gameProfile(), fetchScores()]);
  return { signedIn: true, offline, gameProfile, unlocked: progress.unlocked, scores };
}
