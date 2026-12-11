// "Check similarity" on the Teacher Dashboard's Lessons tab (teachers and admins only). Spring
// compares the latest submission of every student to one assignment, sends the closest pairs to
// OCS Intelligence with the teacher's own key, and keeps the pairs it judged similar.
// Spring: POST /api/assignments/{id}/similarity/scan, GET /api/assignments/{id}/similarity,
// GET /api/assignments/{id}/similarity/pairs/{flagId}.
// SimilarityRequests talks to Spring, SimilarityPoller repeats a read until the scan ends,
// SimilarityView turns results into OCS markup, and SimilarityCheck runs the modal.

const MODAL_ID = "creator-similarity";
const POLL_MS = 3000;

/** Why a FAILED scan stopped, in the words the modal shows. AI_KEY_REQUIRED adds a Profile link. */
const FAILURE_TEXT = {
  AI_KEY_REQUIRED: "Your OCS Intelligence key was removed before the scan ran.",
  AI_KEY_REJECTED: "OCS Intelligence refused your key. Replace it on your Profile and scan again.",
  AI_UNAVAILABLE: "OCS Intelligence did not answer. Try again later.",
  INTERRUPTED: "Spring restarted during the scan. Run it again.",
  SCAN_ERROR: "The scan stopped with an error. Run it again.",
};

/**
 * Spring's similarity routes, each answered with a typed result:
 * { kind: "started" | "scan" | "pair" | "running" | "keyRequired" | "forbidden" | "notFound" | "noScan"
 *   | "signedOut" | "error", data?, message }.
 */
export class SimilarityRequests {
  /** @param {{ javaURI: string, fetchOptions: object, request?: typeof fetch }} options */
  constructor({ javaURI, fetchOptions, request = (...args) => fetch(...args) }) {
    this.javaURI = javaURI;
    this.fetchOptions = fetchOptions;
    this.request = request;
  }

  /** Starts a scan; Spring answers 202 at once and the scan runs in the background. */
  start(assignmentId) {
    return this.send("POST", `${this.base(assignmentId)}/scan`, "started");
  }

  /** The assignment's latest scan, with its flags highest score first. */
  latest(assignmentId) {
    return this.send("GET", this.base(assignmentId), "scan");
  }

  /** Both texts of one flagged pair. */
  pair(assignmentId, flagId) {
    return this.send("GET", `${this.base(assignmentId)}/pairs/${encodeURIComponent(flagId)}`, "pair");
  }

  base(assignmentId) {
    return `${this.javaURI}/api/assignments/${encodeURIComponent(assignmentId)}/similarity`;
  }

  async send(method, url, okKind) {
    let response;
    try {
      response = await this.request(url, { ...this.fetchOptions, method, cache: "no-store" });
    } catch (error) {
      return { kind: "error", message: `Could not reach Spring: ${error.message}` };
    }
    const data = await response.json().catch(() => null);
    return SimilarityRequests.classify(response.status, data, okKind);
  }

  /** The typed result for an HTTP status and body; the only place statuses are read. */
  static classify(status, data, okKind) {
    const message = typeof data?.error === "string" ? data.error : "";
    if (status === 200 || status === 202) return { kind: okKind, data, message: "" };
    if (status === 401) return { kind: "signedOut", message: "Sign in to Spring to check similarity." };
    if (status === 403) return { kind: "forbidden", message: message || "Only teachers and admins can check similarity." };
    if (status === 409 && data?.code === "SCAN_RUNNING") return { kind: "running", data, message };
    if (status === 409 && data?.code === "AI_KEY_REQUIRED") return { kind: "keyRequired", data, message };
    if (status === 404 && data?.code === "NO_SCAN") return { kind: "noScan", message };
    if (status === 404) return { kind: "notFound", message: message || "Not found." };
    return { kind: "error", message: message || `Spring answered HTTP ${status}.` };
  }
}

/**
 * Reads the latest scan every few seconds until it is DONE or FAILED, a read fails, or stop() is
 * called. A read that finishes after stop() is ignored, so a closed modal is never redrawn.
 */
export class SimilarityPoller {
  /**
   * @param {{ load: () => Promise<object>, onUpdate: (result: object) => void, intervalMs?: number,
   *           setTimer?: Function, clearTimer?: Function }} options
   */
  constructor({ load, onUpdate, intervalMs = POLL_MS, setTimer = setTimeout, clearTimer = clearTimeout }) {
    this.load = load;
    this.onUpdate = onUpdate;
    this.intervalMs = intervalMs;
    // Called as plain functions: a browser's setTimeout throws "Illegal invocation" when called
    // as this.setTimer(...), because its receiver must be the window.
    this.setTimer = (callback, ms) => setTimer(callback, ms);
    this.clearTimer = (timer) => clearTimer(timer);
    this.timer = null;
    this.generation = 0;
  }

  /** Whether a read result means there is nothing more to wait for. */
  static isFinished(result) {
    return result.kind !== "scan" || ["DONE", "FAILED"].includes(result.data?.status);
  }

  start() {
    this.stop();
    const generation = ++this.generation;
    const tick = async () => {
      this.timer = null;
      const result = await this.load();
      if (generation !== this.generation) return;
      this.onUpdate(result);
      if (!SimilarityPoller.isFinished(result)) this.timer = this.setTimer(tick, this.intervalMs);
    };
    this.timer = this.setTimer(tick, this.intervalMs);
  }

  stop() {
    this.generation += 1;
    if (this.timer != null) this.clearTimer(this.timer);
    this.timer = null;
  }

  get running() {
    return this.timer != null;
  }
}

/** OCS markup for scans, pairs and refusals. Every name, reason and text goes through escapeHtml. */
export class SimilarityView {
  /** @param {{ escapeHtml: (value: string) => string, profileUrl: string }} options */
  constructor({ escapeHtml, profileUrl }) {
    this.escapeHtml = escapeHtml;
    this.profileUrl = profileUrl;
  }

  text(value) {
    return this.escapeHtml(String(value ?? ""));
  }

  /** good under 50, warn from 50, bad from 80. */
  static scoreTone(score) {
    return score >= 80 ? "bad" : score >= 50 ? "warn" : "good";
  }

  keyRequired() {
    return `<p class="ocs__callout">A similarity check uses your own OCS Intelligence key.
      <a href="${this.text(this.profileUrl)}">Connect an OCS Intelligence key on your Profile</a>, then check again.</p>`;
  }

  message(message) {
    return `<p class="ocs__callout">${this.text(message)}</p>`;
  }

  scanning(scan) {
    const started = scan?.startedAt ? ` Started ${this.text(SimilarityView.when(scan.startedAt))}.` : "";
    return `<p class="ocs__description">Scanning… OCS Intelligence reads each close pair, so this can take a few minutes.${started}</p>`;
  }

  /** A finished (or failed) scan: when it ran, what it checked, then flagged pairs by score. */
  scan(scan) {
    if (scan.status === "RUNNING") return this.scanning(scan);
    const plural = (count, noun) => `${count} ${noun}${count === 1 ? "" : "s"}`;
    const facts = [
      `Scanned ${this.text(SimilarityView.when(scan.finishedAt || scan.startedAt))}.`,
      `${plural(scan.submissionsCompared, "submission")} compared,`,
      `${plural(scan.pairsSentToAi, "close pair")} checked by OCS Intelligence.`,
      scan.submissionsUnreadable ? `${plural(scan.submissionsUnreadable, "submission")} could not be read.` : "",
      scan.pairsSkipped ? `${plural(scan.pairsSkipped, "pair")} got no usable answer.` : "",
    ].filter(Boolean).join(" ");
    const summary = `<p class="ocs__description">${facts}</p>`;
    if (scan.status === "FAILED") {
      const failure = scan.errorCode === "AI_KEY_REQUIRED" ? this.keyRequired()
        : this.message(FAILURE_TEXT[scan.errorCode] || FAILURE_TEXT.SCAN_ERROR);
      return summary + failure + (scan.flags?.length ? this.flags(scan.flags) : "");
    }
    if (!scan.flags?.length) {
      return `${summary}<p class="ocs__callout">No similar pairs were found. OCS Intelligence judged every close pair as independent work.</p>`;
    }
    return summary + this.flags(scan.flags);
  }

  flags(flags) {
    const rows = [...flags].sort((left, right) => right.score - left.score).map((flag) => `<tr>
        <td>${this.text(flag.a?.name || "Unknown")}</td>
        <td>${this.text(flag.b?.name || "Unknown")}</td>
        <td><b class="ocs__status-pill ocs__status-pill--${SimilarityView.scoreTone(flag.score)}">${this.text(flag.score)}</b></td>
        <td>${this.text(flag.reason)}</td>
        <td><button type="button" class="ocs__btn small" data-similarity-compare="${this.text(flag.flagId)}">Compare</button></td>
      </tr>`).join("");
    return `<table class="ocs__table ocs__table--list">
      <thead><tr><th>Student</th><th>Student</th><th>Score</th><th>Why</th><th></th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  }

  /** Both compared texts side by side, as Spring stored them at scan time. */
  pair(pair) {
    const side = (part) => `<section class="ocs__stack">
        <h4 class="ocs__section-title">${this.text(part?.name || "Unknown")} · revision ${this.text(part?.revision ?? "?")}</h4>
        <pre class="ocs__frame">${this.text(part?.text)}</pre>
      </section>`;
    return `<div class="ocs__links">
        <button type="button" class="ocs__btn small" data-similarity-back>Back to results</button>
        <b class="ocs__status-pill ocs__status-pill--${SimilarityView.scoreTone(pair.score)}">${this.text(pair.score)}</b>
      </div>
      <p class="ocs__description">${this.text(pair.reason)}</p>
      <p class="ocs__description">Comments, blank space and letter case were removed before comparing.</p>
      <div class="ocs__split">${side(pair.a)}${side(pair.b)}</div>`;
  }

  /** A local date and time for an ISO instant; the raw text if it can't be read. */
  static when(iso) {
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? String(iso ?? "") : date.toLocaleString();
  }
}

/**
 * The modal: open(lesson) starts a scan and polls; Compare shows a pair; closing stops polling.
 * @param {{ javaURI, fetchOptions, escapeHtml, profileUrl, requests?: SimilarityRequests,
 *           pollerOptions?: object }} options
 */
export class SimilarityCheck {
  constructor({ javaURI, fetchOptions, escapeHtml, profileUrl, requests, pollerOptions = {} }) {
    this.requests = requests || new SimilarityRequests({ javaURI, fetchOptions });
    this.view = new SimilarityView({ escapeHtml, profileUrl });
    this.pollerOptions = pollerOptions;
    this.poller = null;
    this.lesson = null;
    this.lastScan = null;
    this.opener = null;
  }

  modal() {
    return document.getElementById(MODAL_ID);
  }

  isOpen() {
    return !this.modal().classList.contains("hidden");
  }

  show(html) {
    document.getElementById("creator-similarity-body").innerHTML = html;
  }

  async open(lesson) {
    this.close({ restoreFocus: false });
    this.lesson = lesson;
    this.lastScan = null;
    this.opener = document.activeElement;
    document.getElementById("creator-similarity-title").textContent = lesson?.name || "Assignment";
    this.modal().classList.remove("hidden");
    this.modal().setAttribute("aria-hidden", "false");
    this.show(this.view.scanning(null));
    this.modal().querySelector("[data-close-similarity]")?.focus();

    const started = await this.requests.start(lesson.id);
    if (this.lesson !== lesson || !this.isOpen()) return;
    if (started.kind === "started" || started.kind === "running") {
      this.poll(lesson);
    } else {
      this.showRefusal(started);
    }
  }

  poll(lesson) {
    this.poller = new SimilarityPoller({
      ...this.pollerOptions,
      load: () => this.requests.latest(lesson.id),
      onUpdate: (result) => {
        if (result.kind === "scan") {
          this.lastScan = result.data;
          this.show(this.view.scan(result.data));
        } else {
          this.showRefusal(result);
        }
      },
    });
    this.poller.start();
  }

  showRefusal(result) {
    this.show(result.kind === "keyRequired" ? this.view.keyRequired() : this.view.message(result.message));
  }

  async compare(flagId) {
    const lesson = this.lesson;
    this.show('<p class="ocs__description">Loading both submissions…</p>');
    const result = await this.requests.pair(lesson.id, flagId);
    if (this.lesson !== lesson || !this.isOpen()) return;
    this.show(result.kind === "pair" ? this.view.pair(result.data) : this.view.message(result.message));
  }

  back() {
    if (this.lastScan) this.show(this.view.scan(this.lastScan));
  }

  close({ restoreFocus = true } = {}) {
    this.poller?.stop();
    this.poller = null;
    this.lesson = null;
    const modal = this.modal();
    if (!modal) return;
    modal.classList.add("hidden");
    modal.setAttribute("aria-hidden", "true");
    if (restoreFocus) this.opener?.focus?.();
  }

  bind() {
    const root = this.modal();
    root.addEventListener("click", (event) => {
      if (event.target === root || event.target.closest("[data-close-similarity]")) {
        this.close();
        return;
      }
      const compare = event.target.closest("[data-similarity-compare]");
      if (compare) this.compare(compare.dataset.similarityCompare);
      else if (event.target.closest("[data-similarity-back]")) this.back();
    });
    // Capture phase, like the View modal: one Escape closes only this modal.
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && this.isOpen()) this.close();
    }, true);
  }
}
