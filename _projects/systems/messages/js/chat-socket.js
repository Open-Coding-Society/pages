// One STOMP-over-SockJS connection to Spring's /ws-chat: /dm makes one for the page, and
// each embedded chat (conversation-embed.js) its own. It follows one conversation at a time,
// /topic/dm/{id} or /topic/group/{id}, for the conversation that is open, and with it that
// conversation's status topic when it has one (a DM's typing frames come on
// /topic/dm/{id}/status, never on the message topic). Sending goes over REST; the socket
// only receives.

// The same cdnjs builds the course chats load, fetched once per page.
const SOCKJS_SRC = 'https://cdnjs.cloudflare.com/ajax/libs/sockjs-client/1.5.1/sockjs.min.js';
const STOMP_SRC = 'https://cdnjs.cloudflare.com/ajax/libs/stomp.js/2.3.3/stomp.min.js';

function loadScriptOnce(src) {
  window.__ocsChatScripts = window.__ocsChatScripts || {};
  if (!window.__ocsChatScripts[src]) {
    window.__ocsChatScripts[src] = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = () => reject(new Error(`Could not load ${src}`));
      document.head.appendChild(script);
    });
  }
  return window.__ocsChatScripts[src];
}

export function createChatSocket(socketBaseUri, { onClose }) {
  let client = null;
  let transport = null; // the SockJS connection under `client`
  let subscription = null;
  let statusSubscription = null; // the open conversation's status topic, when it has one
  let connected = false;
  let attempt = 0; // disconnect() moves this on, so a connect() it overtook stops
  let settleAttempt = null; // resolves the connect() in progress

  async function connect() {
    if (connected) return true;
    const ticket = ++attempt;
    try {
      await loadScriptOnce(SOCKJS_SRC);
      await loadScriptOnce(STOMP_SRC);
    } catch (error) {
      console.warn('Messages: the chat libraries did not load', error);
      return false;
    }
    if (ticket !== attempt) return false;
    return new Promise(resolve => {
      settleAttempt = resolve;
      transport = new window.SockJS(`${new URL(socketBaseUri).origin}/ws-chat`);
      client = window.Stomp.over(transport);
      client.debug = null;
      // stomp.js calls the error callback from its own ws.onclose, before and after
      // CONNECTED, so a close is handled here and ws.onclose is left alone.
      // disconnect() clears that handler, so leaving the page reports nothing.
      client.connect({}, () => {
        connected = true;
        settleAttempt = null;
        resolve(true);
      }, error => {
        if (!connected) {
          console.warn('Messages: the chat connection failed', error);
          settleAttempt = null;
          resolve(false);
          return;
        }
        connected = false;
        subscription = null;
        statusSubscription = null;
        onClose();
      });
    });
  }

  function unfollow() {
    subscription?.unsubscribe();
    statusSubscription?.unsubscribe();
    subscription = null;
    statusSubscription = null;
  }

  function subscribe(topic, onEvent) {
    return client.subscribe(topic, frame => {
      let event;
      try {
        event = JSON.parse(frame.body);
      } catch (error) {
        console.warn('Messages: unreadable chat frame', error);
        return;
      }
      onEvent(event);
    });
  }

  // Replaces the conversation being followed: its topic, and its status topic when
  // `statusTopic` and `onStatus` are given. Does nothing while offline.
  function follow(topic, onEvent, { statusTopic = null, onStatus = null } = {}) {
    unfollow();
    if (!connected) return;
    subscription = subscribe(topic, onEvent);
    if (statusTopic && onStatus) statusSubscription = subscribe(statusTopic, onStatus);
  }

  function disconnect() {
    attempt += 1;
    unfollow();
    if (client && connected) {
      client.disconnect();
    } else if (transport) {
      // Still connecting, so stomp.js can't send DISCONNECT yet. Closing the transport
      // without its close handler stops the connection opening after the page has moved
      // on (an embed was removed), and doesn't report it as a failed connection.
      transport.onclose = null;
      transport.close();
      settleAttempt?.(false);
    }
    client = null;
    transport = null;
    settleAttempt = null;
    connected = false;
  }

  return { connect, follow, unfollow, disconnect, isConnected: () => connected };
}
