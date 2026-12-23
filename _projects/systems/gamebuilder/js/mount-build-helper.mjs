/**
 * @module mount-build-helper
 * @description
 * Adds the Build Helper chat to the workbench when the site runs Spring.
 * Loads the site's `config.js` (javaURI, fetchOptions, springEnabled) and CS
 * Pathway's answer splitter from the published site paths, because the
 * workbench modules are served without Liquid.
 *
 * @usage
 * `mountBuildHelper({ root, siteUrl, getWorkbench, runnerContainer })` resolves
 * to the `BuildHelper`, or to null on a Flask-only site (`spring: false`).
 * `getWorkbench(runError)` receives the last uncaught error and returns
 * `buildWorkbenchSummary(...)`. A failure to load is logged and never breaks
 * the workbench.
 */
import { BuildHelper, createRunErrorLog } from './build-helper.mjs';
import { createBuildHelperApi } from './chat-api.mjs';

export async function mountBuildHelper({ root, siteUrl, getWorkbench, runnerContainer }) {
  try {
    const [config, answerParts] = await Promise.all([
      import(siteUrl('/assets/js/api/config.js')),
      import(siteUrl('/assets/js/projects/cs-pathway/model/chatAnswerParts.js'))
    ]);
    if (!config.springEnabled) return null;

    const runErrors = createRunErrorLog(window);
    // A new run starts clean, so an old error is not blamed on the new code.
    runnerContainer?.querySelector('[data-hook="run"]')?.addEventListener('click', () => runErrors.clear());

    return new BuildHelper({
      mountTo: root,
      ask: createBuildHelperApi({ javaURI: config.javaURI, fetchOptions: config.fetchOptions }),
      getWorkbench: () => getWorkbench(runErrors.latest()),
      splitAnswer: answerParts.splitAnswerIntoParts
    });
  } catch (error) {
    console.warn('[BuildHelper] could not start:', error);
    return null;
  }
}
