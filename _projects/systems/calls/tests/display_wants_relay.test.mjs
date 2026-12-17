// Which TV modules want the call's relay (CallDisplayHost's relay.wanted): captions while they are on
// the TV, shared code while the feed shows it, a video while one plays. With the kit's relay hub the
// TV joins the screen group for them even with no screen shown, so their copies arrive at once instead
// of with the next feed. Pointer and ink draw only on a shown screen, which brings the TV in anyway.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { DisplayCaptions } from '../js/display-captions.js';
import { DisplayCode } from '../js/display-code.js';
import { DisplayPointer } from '../js/display-pointer.js';
import { DisplayVideo } from '../js/display-video.js';

function layer() {
  const { document } = installFakeDom();
  const section = document.createElement('section');
  document.body.appendChild(section);
  return { section, context: { text: {}, document, relay: { on: () => () => {} } } };
}

const feed = (sections) => ({ kind: 'paired', room: { id: 41, live: true, media: 'galene' }, sections });

test('captions want the relay only while they are on the TV', () => {
  const { section, context } = layer();
  const captions = DisplayCaptions.mount(section, context);
  assert.equal(captions.wantsRelay(feed({ captions: { on: true, language: 'en' } })), true);
  assert.equal(captions.wantsRelay(feed({})), false);
});

test('code wants the relay while the feed shows shared code', () => {
  const { section, context } = layer();
  const code = DisplayCode.mount(section, context);
  assert.equal(code.wantsRelay(feed({ code: { title: 'Main.java', lines: ['int x = 0;'], line: 1, sentAt: '2026-12-16T21:00:00Z' } })), true);
  assert.equal(code.wantsRelay(feed({})), false);
});

test('a video wants the relay while one plays', () => {
  const { section, context } = layer();
  const video = DisplayVideo.mount(section, { ...context, VideoPlayer: class {} });
  assert.equal(video.wantsRelay(feed({ video: { videoId: 'dQw4w9WgXcQ', playing: true, position: 0, at: '2026-12-16T21:00:00Z' } })), true);
  assert.equal(video.wantsRelay(feed({})), false);
});

test('pointer and ink ask for nothing of their own', () => {
  const { section, context } = layer();
  const pointer = DisplayPointer.mount(section, context);
  assert.equal(pointer.wantsRelay?.(feed({})) ?? false, false);
});
