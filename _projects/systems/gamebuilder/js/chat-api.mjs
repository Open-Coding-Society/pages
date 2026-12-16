/**
 * @module chat-api
 * @description
 * Sends a Build Helper question to Spring's `POST /api/gamebuilder/chat`
 * (`mvc/gamebuilder` in Spring). Spring finds the student from the login
 * cookie and asks Gemini, using the workbench summary from `chat-context.mjs`.
 *
 * @usage
 * `createBuildHelperApi({ javaURI, fetchOptions })` returns an `ask` function.
 * The page passes the values from `assets/js/api/config.js`, so this module
 * imports no site configuration itself.
 */

/** Thrown when the server can't answer; `status` lets the UI pick a friendly message. */
export class BuildHelperError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'BuildHelperError';
    this.status = status;
  }
}

export function createBuildHelperApi({ javaURI, fetchOptions, fetchImpl = (...args) => fetch(...args) }) {
  if (!javaURI || !fetchOptions) {
    throw new Error('The build helper needs javaURI and fetchOptions from config.js');
  }
  const url = `${javaURI}/api/gamebuilder/chat`;

  /**
   * @param {{question: string, workbench: object, history: Array<{role: string, text: string}>}} request
   * @returns {Promise<string>} the helper's answer
   */
  return async function ask({ question, workbench, history }) {
    const response = await fetchImpl(url, {
      ...fetchOptions,
      method: 'POST',
      body: JSON.stringify({ question, workbench, history })
    });
    let body = null;
    try {
      body = await response.json();
    } catch {
      // A proxy error page is not JSON; the status code below still explains the failure.
    }
    if (!response.ok || typeof body?.answer !== 'string') {
      throw new BuildHelperError(body?.error || `The build helper failed (HTTP ${response.status})`, response.status);
    }
    return body.answer;
  };
}

/** What the chat shows when a question fails. Spring's own messages are written for students. */
export function describeFailure(error) {
  if (error?.status === 401 || error?.status === 403) {
    return 'Sign in so the helper can answer.';
  }
  if (error?.status && error.status !== 404 && error.message && !/HTTP \d+/.test(error.message)) {
    return error.message;
  }
  return "The helper isn't available right now. Ask your teacher for help.";
}
