// What the Mentor Hour tests share: a capstone team's chat as Spring keeps it (GET
// /api/groups/chat/{id}/messages, oldest first), with records of every kind Messages reads, a kind
// it doesn't, a call in another group, and markup in the team's words that must stay words. And a
// joined room of either class (Galene or the mesh), with send() as Spring's state arriving.
import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallRoom } from '../js/call-room.js';
import { MeshRoom } from '../js/mesh-room.js';
import { allowPlayback, createFakeGalene } from './fake-galene.mjs';
import { FakeMediaStream, FakeRTCPeerConnection, FakeTrack, createFakeMeshApi, createFakeSocketMaker, flush, manualMeshTimers } from './fake-mesh.mjs';

export const GROUP_ID = 12;

// One message as Spring saves it: {id, author, author_uid, message, date}.
const saved = (id, author, message, date) => ({ id, author, author_uid: author.toLowerCase(), message, date, edited: false, image: null });

// Each name and its comma-separated roles is URL-encoded in a call record (CallRecord on Spring).
const ended = (roomId, groupId, startedAt, endedAt, people, more, purpose = null) => {
  const who = people.map(([name, roles]) => `${encodeURIComponent(name)}:${encodeURIComponent(roles.join(','))}`).join(',');
  return `[[call:ended|${roomId}|GROUP|${groupId}|${startedAt}|${endedAt}|${who}|${more}${purpose ? `|${purpose}` : ''}]]`;
};

export const XSS = '<img src=x onerror=alert(1)>';
// The composer escapes what a person types, so their words arrive as HTML text.
export const ESCAPED_XSS = '&lt;img src=x onerror=alert(1)&gt;';

/** The team's chat, a sequence in the order Spring returns it. */
export function teamChat() {
  return [
    saved('101', 'Ada Lovelace', '[[call:started|7|GROUP|12|board]]', '2026-12-02T16:00:00Z'),
    saved('102', 'Ada Lovelace', '[[ask]] How do we test the socket?', '2026-12-02T16:02:00Z'),
    saved('103', 'Ada Lovelace', '[[minutes]]\nWins: Login works\nBlockers: The socket drops', '2026-12-02T16:20:00Z'),
    saved('104', 'Spring', ended(7, 12, '2026-12-02T16:00:00Z', '2026-12-02T16:21:00Z', [['Ada Lovelace', ['ROLE_STUDENT']]], 0, 'board'), '2026-12-02T16:21:00Z'),
    saved('105', 'Grace Hopper', '[[ask]] Should RSVPs live in Flask?', '2026-12-04T18:00:00Z'),
    saved('106', 'Morgan Lee', '[[ask:answered|102]] Fake the socket in the tests.', '2026-12-09T16:10:00Z'),
    saved('107', 'Grace Hopper', '[[notes|17]] Something another system keeps', '2026-12-09T16:11:00Z'),
    saved('108', 'Ada Lovelace', `[[minutes]]\nWins: Demo order set\nNext steps: Write the pitch\nNext steps: ${ESCAPED_XSS}`, '2026-12-09T16:17:00Z'),
    saved('109', 'Spring', ended(7, 12, '2026-12-09T16:00:00Z', '2026-12-09T16:18:00Z', [
      ['Ada Lovelace', ['ROLE_STUDENT']], ['Morgan Lee', ['ROLE_MENTOR', 'ROLE_STUDENT']], ['Ms. Lee', ['ROLE_TEACHER']],
    ], 1, 'board'), '2026-12-09T16:18:00Z'),
    saved('110', 'Linus', '[[ask]] Is our pitch too long?', '2026-12-10T09:00:00Z'),
    saved('111', 'Mallory', `[[ask]] ${ESCAPED_XSS} what does this do?`, '2026-12-10T09:05:00Z'),
    saved('112', 'Spring', ended(9, 99, '2026-12-11T10:00:00Z', '2026-12-11T10:30:00Z', [['Someone Else', ['ROLE_STUDENT']]], 0), '2026-12-11T10:30:00Z'),
    saved('113', 'Ada Lovelace', 'see you thursday', '2026-12-11T11:00:00Z'),
  ];
}

/** A team that has never had a mentor hour: chat, but no records. */
export function quietChat() {
  return [
    saved('201', 'Ada Lovelace', 'first message', '2026-12-01T10:00:00Z'),
    saved('202', 'Grace Hopper', '[[agenda]] Demo the login page', '2026-12-01T10:05:00Z'),
  ];
}

/**
 * A room of either class, joined (a fresh fake page): send(envelope) is Spring's room state arriving,
 * as Galene's group data (setdata) or as a mesh "room" frame on the chat socket.
 */
export async function joinedRoom(media) {
  const { document } = installFakeDom();
  if (media === 'galene') {
    const kit = createFakeGalene();
    allowPlayback(document, kit.galene);
    const room = new CallRoom({ ServerConnection: kit.ServerConnection, devices: kit.devices, MediaStream: kit.MediaStream, audioSink: document.createElement('div'), onChange: () => {} });
    await room.connect('ws://localhost:8443/ws', 'ocs/call-7', 'pass', {});
    const sc = kit.galene.connections.at(-1);
    await settle();
    return { room, send: (envelope) => sc.setGroupData(envelope) };
  }
  allowPlayback(document, { plays: 0, failures: {} });
  const sockets = createFakeSocketMaker();
  const api = createFakeMeshApi(sockets, { peers: [], people: {}, room: null });
  FakeRTCPeerConnection.made = [];
  const devices = { async getUserMedia() { return new FakeMediaStream([new FakeTrack('video')]); }, async getDisplayMedia() { return new FakeMediaStream([]); } };
  const room = new MeshRoom({
    api, callId: 7, createSocket: sockets.make, socketURI: 'http://localhost:8589', RTCPeerConnection: FakeRTCPeerConnection,
    devices, MediaStream: FakeMediaStream, audioSink: document.createElement('div'), onChange: () => {}, timers: manualMeshTimers(), windowTarget: null,
  });
  await room.connect('mesh', '7', 'pass', { audio: new FakeTrack('audio'), video: new FakeTrack('video') });
  await flush();
  const socket = sockets.sockets[0];
  return { room, send: (envelope) => socket.emit({ type: 'room', room: envelope }) };
}
