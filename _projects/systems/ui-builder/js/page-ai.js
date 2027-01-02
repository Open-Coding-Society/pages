// Build with AI, one page from start to finish: ask for it, turn the answer into a page
// (ai-page.js), then ask which of its lines the notes don't back up. PageAi knows the steps;
// SpringPageAi knows how to ask. A site without Spring has no PageAi, and so no Build with AI:
// people save their own key in Spring, and OCS Intelligence answers there.
import { AiJson } from './ai-json.js';
import { AiNotes } from './ai-notes.js';
import { AiAnswerError, AiPage } from './ai-page.js';

const TRIES = 2; // an answer that isn't a page is asked for once more
const MAX_OUTLINE = 30000; // Spring takes 40,000 characters of notes; a page this long is changed by section

// Why there is no page. reason: declined, off (nothing can write one now), own_key (their key gave no answer and
// OCS Intelligence is off), groq (Groq could write it, but the person wasn't told yet), unavailable, unreadable,
// limit, busy, still_writing, signed_out, timeout, network, too_long (a page to change) or too_much (words for
// a new one); the editor has words for each (editor.ai_failed_<reason>).
export class AiError extends Error {
  constructor(reason, cause) {
    super(`UI Builder AI: ${reason}`, cause ? { cause } : undefined);
    this.name = 'AiError';
    this.reason = reason;
  }
}

export class PageAi {
  // A new page → {page, notes: {guesses, unproven}}. page: {ids, validators, baseurl, pageOrigin}.
  // onStep('writing' | 'checking', page) says what is happening, with the page once it is written; signal stops it with an AbortError.
  // writers: the AiWriters the person was told about. Groq is only asked when they were.
  async build(wanted, { capabilities, page, writers = null, signal, onStep = () => {} }) {
    const brief = wanted.within(PageAi.#most(wanted, writers), capabilities);
    if (!brief) throw new AiError('too_much');
    const types = brief.blocks(capabilities);
    const asking = { signal, groq: Boolean(writers && writers.groq) };
    onStep('writing');
    const made = await this.#page(brief.instructions(capabilities), brief, asking, (answer) => AiPage.create(answer, brief, { ...page, types }))
      .catch((error) => { throw error.reason === 'too_long' ? new AiError('too_much', error) : error; });
    onStep('checking', made);
    return { page: made, notes: await this.#notes(made, brief, asking) };
  }

  // A page changed as the brief says. The brief holds AiPage.outline of what is sent; sectionId
  // when that is one section.
  async change(current, brief, { capabilities, page, sectionId = null, writers = null, signal, onStep = () => {} }) {
    const keep = [...new Set(current.sections.flatMap((section) => section.cells.flatMap((cell) => cell.blocks.map((block) => block.type))))];
    const types = brief.blocks(capabilities, keep);
    const instructions = brief.changeInstructions(capabilities, { keep, section: Boolean(sectionId) });
    if (brief.outline.length > MAX_OUTLINE || instructions.length + brief.text().length > PageAi.#most(brief, writers)) throw new AiError('too_long');
    const asking = { signal, groq: Boolean(writers && writers.groq) };
    onStep('writing');
    const made = await this.#page(instructions, brief, asking, (answer) => AiPage.change(answer, current, brief, { ...page, types, sectionId }));
    onStep('checking');
    return { page: made, notes: await this.#notes(AiNotes.changed(current, made), brief, asking) };
  }

  // How many characters of instructions and notes fit in one request.
  static #most(brief, writers) {
    return writers && writers.onlyGroq ? brief.registry.ai.limits.groq_max : Infinity;
  }

  // Resolves with the answer's text, or rejects with an AiError. Called with (kind, instructions, text,
  // {signal, groq}); groq is true when the person was told that Groq may write it.
  async ask() {
    throw new Error('PageAi: ask() is for the class that knows the server');
  }

  // What would write a page for this person now: AiWriters, or null when nobody says.
  async writers() {
    return null;
  }

  async #page(instructions, brief, asking, read) {
    for (let left = TRIES; ; left -= 1) {
      try {
        return read(await this.ask('page', instructions, brief.text(), asking));
      } catch (error) {
        const again = error instanceof AiAnswerError || error.reason === 'unreadable';
        if (!again) throw error;
        if (left <= 1) throw new AiError('unreadable', error);
      }
    }
  }

  // What the person should look at on `page`: all of a new one, the changed blocks of another. A check that fails never costs them the page: it comes back `unchecked`, so they are told to read it.
  async #notes(page, brief, asking) {
    const { ai } = brief.registry;
    const unproven = AiNotes.unproven(page, brief.facts, ai.tools);
    const sentences = AiNotes.sentences(page);
    if (!sentences.length) return { guesses: [], unproven };
    const lines = sentences.map(({ text }, index) => `${index + 1}. ${text}`).join('\n');
    try {
      const answer = await this.ask('check', ai.check, `NOTES\n${brief.text()}\n\nTHE PAGE\n${lines}`, asking);
      return { guesses: AiNotes.guesses(sentences, AiJson.read(answer)), unproven };
    } catch (error) {
      if (asking.signal && asking.signal.aborted) throw error;
      console.warn('UI Builder: the AI could not check the page', error);
      return { guesses: [], unproven, unchecked: true };
    }
  }
}
