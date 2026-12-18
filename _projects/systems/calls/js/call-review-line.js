// A walkthrough's review note in chat (docs/code-together.md). Spring's CallReviewChatLine writes
// [[review|<the line on GitHub>]] <note> as the note's author; Messages draws a kind it doesn't know as a pill and
// its words, so a page that shows a chat where calls are on registers this kind before the chat mounts. Then the
// line reads "Note on src/Login.java line 42", linking to that line at the pull request's commit, and the note's
// words follow as text. A link that isn't a GitHub line draws the words alone.
import { CallModel } from './call-model.js';
import { WalkthroughReview } from './walkthrough-review.js';

/** CallReviewLine.register(RecordMarkers, {label, on}): words from data/code_together.yml review_line. */
export class CallReviewLine {
  static KIND = 'review';

  static register(RecordMarkers, { label, on } = {}) {
    if (typeof RecordMarkers?.register !== 'function' || typeof RecordMarkers.textOf !== 'function') {
      throw new TypeError('CallReviewLine.register needs Messages’ RecordMarkers');
    }
    if ([label, on].some((words) => typeof words !== 'string' || !words.trim())) {
      throw new TypeError('CallReviewLine.register needs its words (data/code_together.yml review_line)');
    }
    RecordMarkers.register(CallReviewLine.KIND, {
      label,
      render: (record) => CallReviewLine.draw(record, { on, textOf: RecordMarkers.textOf }),
    });
  }

  /** The nodes after the pill: the line's place as a link, then the note's words. */
  static draw(record, { on, textOf }) {
    const words = textOf(record?.body);
    const args = Array.isArray(record?.args) ? record.args : [];
    const place = args.length === 1 ? WalkthroughReview.fromLink(args[0]) : null;
    if (!place) return [document.createTextNode(words)];
    const link = document.createElement('a');
    link.textContent = CallModel.format(on, { path: place.path, line: place.line });
    link.setAttribute('href', args[0]);
    link.setAttribute('target', '_blank');
    link.setAttribute('rel', 'noopener noreferrer');
    return words ? [link, document.createTextNode(`: ${words}`)] : [link];
  }
}
