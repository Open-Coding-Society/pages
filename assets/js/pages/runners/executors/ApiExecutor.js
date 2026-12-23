// Each Run gets a fresh worker: the editor can use await, console and debugger
// without changing the page's globals or blocking its Stop button.
const AsyncFunction = (async () => {}).constructor;

// Console output also goes to the page, which shows it under the response and records it.
const CONSOLE_METHODS = ['log', 'info', 'debug', 'warn', 'error', 'table', 'dir'];
const LOG_CHARS = 2000;
const reportError = self.console?.error?.bind(self.console) ?? (() => {});

function logValue(value) {
  if (typeof value === 'string') return value;
  if (value instanceof Error) return `${value.name}: ${value.message}`;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

function forwardConsole() {
  const console = self.console ?? (self.console = {});
  for (const level of CONSOLE_METHODS) {
    const original = console[level];
    console[level] = (...values) => {
      const text = values.map(logValue).join(' ');
      const prefix = level === 'warn' || level === 'error' ? `${level}: ` : '';
      self.postMessage({ type: 'log', text: (prefix + text).slice(0, LOG_CHARS) });
      if (typeof original === 'function') original.apply(console, values);
    };
  }
}

async function responseData(response) {
  // Leave the original body available to the lesson's response.json() or response.text().
  const text = await response.clone().text();
  if (!text) return { data: undefined };
  if (response.headers.get('content-type')?.toLowerCase().includes('json')) {
    try {
      return { data: JSON.parse(text), json: true };
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      console.warn('The API returned invalid JSON:', error.message);
    }
  }
  return { data: text };
}

function captureFetch({ pythonURI, javaURI, method, local }) {
  const browserFetch = self.fetch.bind(self);
  const origins = [pythonURI, javaURI].filter(Boolean).map(uri => new URL(uri).origin);
  return async (input, options) => {
    // Don't follow a redirect to an address or method the example didn't select.
    const request = new Request(input, { ...options, redirect: 'error' });
    const url = new URL(request.url);
    if (request.method !== method) throw new Error(`Select a ${request.method} example before sending this request.`);
    if (!origins.includes(url.origin)) throw new Error('Use the configured Flask or Spring API address.');
    if (local && !['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('This request is local only.');
    self.postMessage({ type: 'request', url: request.url });
    const response = await browserFetch(request);
    self.postMessage({
      type: 'response', status: response.status, statusText: response.statusText,
      ok: response.ok, ...await responseData(response),
    });
    return response;
  };
}

self.onmessage = async ({ data }) => {
  try {
    const { pythonURI, javaURI, fetchOptions, code } = data;
    forwardConsole();
    self.fetch = captureFetch(data);
    const run = new AsyncFunction('pythonURI', 'javaURI', 'fetchOptions',
      `"use strict";\n${code}\n//# sourceURL=${self.name}.js`);
    await run(pythonURI, javaURI, fetchOptions);
    self.postMessage({ type: 'done' });
  } catch (error) {
    // The page shows this message itself, so it is not forwarded as a log line.
    reportError(error);
    self.postMessage({ type: 'error', message: error?.message || String(error) });
  }
};

// The page waits for this before saying the worker has not started (a debugger can hold it paused).
self.postMessage({ type: 'ready' });
