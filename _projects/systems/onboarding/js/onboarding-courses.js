import { challengeById } from './onboarding-data.js';

/**
 * Each course's introduction menus, marked open or locked. Winning a challenge's
 * gate opens its menu; showAll opens every menu without changing saved progress.
 * Locks only guide navigation: the linked pages are never blocked.
 * @param {{code: string, title: string, menus: object[]}[]} courses from the course data files
 * @param {string[]} unlocked challenge ids from OnboardingStore
 * @param {boolean} [showAll]
 */
export function courseMenus(courses, unlocked, showAll = false) {
  return courses.map(({ code, title, menus }) => ({
    code,
    title,
    menus: menus.map((menu) => {
      const challenge = challengeById(menu.challenge);
      // Without a gate nothing is ever saved, so the menu could never open.
      if (!challenge?.gate) {
        throw new Error(`${code} menu "${menu.title}" needs a challenge with a gate, not "${menu.challenge}".`);
      }
      const earned = unlocked.includes(challenge.id);
      return { title: menu.title, links: menu.links, challenge, earned, open: earned || showAll };
    }),
  }));
}
