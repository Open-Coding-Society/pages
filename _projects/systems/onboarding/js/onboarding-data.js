export const CHALLENGES = [
  { id: 'identity-forge', title: 'Identity Forge', description: 'Create your identity, choose an avatar and make the world your own.', image: '/images/tools/accounts.png', gate: 'identity-cookie' },
  { id: 'toolchain-trail', title: 'Toolchain Trail', description: 'Explore the tools and stations that bring your development environment to life.', image: '/images/tools/os.png', url: '/cs-pathway/toolchain-trail', gate: 'toolchain-snake', instructions: 'Steer with WASD, arrow keys, or the touch controls. Collect five apples; hitting a wall or your tail resets the score.' },
  { id: 'wayfinding-world', title: 'Wayfinding World', description: 'Find your place in the community and share your story.', image: '/images/projects/onboarding/wayfinding.svg', url: '/cs-pathway/wayfinding', gate: 'wayfinding-signposts', instructions: 'Walk with WASD, arrow keys, or the touch controls. Visit signposts 1 to 5 in order; a wrong one resets the score.' },
  { id: 'mission-tools', title: 'AI Review Challenge', description: 'Answer AI-generated questions about tools, files, the SDLC and teamwork to boost your score.', image: '/images/projects/onboarding/ai-review.svg', url: '/cs-pathway/mission-tools' },
  { id: 'assessment-observatory', title: 'Assessment Observatory', description: 'Explore your learning, progress and next steps.', image: '/images/toolkit-nav-buttons/grades.png', url: '/cs-pathway/assessment-observatory' },
  { id: 'journey-checkin', title: 'Journey Check-in', description: 'Show the Journey Keeper how far you came, answer two questions and submit your journey for AI grading.', image: '/images/toolkit-nav-buttons/submissions.png', checkIn: true, instructions: 'Walk with WASD to the Journey Keeper and press E. Your record and two questions appear under the game.' },
  { id: 'game-workbench', title: 'Game Workbench', description: 'Build a game world, configure its characters and explore the code.', image: '/images/projects/onboarding/game-workbench.svg', url: '/gamebuilder/v2/', direct: true },
  { id: 'ui-builder', title: 'UI Builder', description: 'Design a page from blocks and bring your project to life.', image: '/images/tools/github_pages.png', url: '/ui-builder/', direct: true },
  { id: 'ocs-vr', title: 'OCS VR', description: 'Build computers and networks in a game for your laptop or a VR headset, and see your missions and scores.', image: '/images/projects/onboarding/ocs-vr.svg', url: '/vrexperience/', direct: true, action: 'Open hub' },
];

export function challengeById(id) {
  return CHALLENGES.find(challenge => challenge.id === id);
}

/**
 * The card's label. A game without a gate opens directly, so it has nothing to unlock.
 * A direct card that isn't a builder brings its own label as `action`.
 */
export function challengeStatus(challenge, unlocked) {
  if (challenge.direct) return challenge.action ?? 'Open builder';
  if (!challenge.gate) return 'Open game';
  return unlocked.includes(challenge.id) ? 'Unlocked' : 'Play to unlock';
}

export function viewerPath(id, baseurl = '') {
  const challenge = challengeById(id);
  if (challenge?.direct) return `${baseurl}${challenge.url}`;
  const query = new URLSearchParams({ onboarding_view: '1', challenge: id });
  return `${baseurl}/onboarding/view/?${query}`;
}
