// Our site on the TV (docs/code-together.md): which links a room TV may frame, read the same way as Spring's
// SiteRules. Both check tests/fixtures/site-urls.json, byte for byte Spring's
// src/test/resources/calls/site-urls.json, so the page never sends a link Spring will refuse.
//
// Only https on a one-label *.github.io host or pages.opencodingsociety.com, or an exact
// calls.sites.extra-hosts entry (host or host:port; plain http only for a localhost or 127.0.0.1 entry, for
// test setups). No user info, no port but an extra host's, ASCII only, a path and query of at most 512
// characters, and a fragment of letters, digits and ._~/- only.

const MAX_LINK = 2048;
const MAX_PATH = 512;
const OCS_HOST = 'pages.opencodingsociety.com';
const LINK = /^([A-Za-z][A-Za-z0-9+.-]*):\/\/([^/?#]*)([^?#]*)(\?[^#]*)?(#.*)?$/;
const HOST = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;
const PAGES_HOST = /^[a-z0-9][a-z0-9-]{0,38}\.github\.io$/;
const PORT = /^[1-9][0-9]{0,4}$/;
const PATH = /^(?:[A-Za-z0-9._~!$&'()*+,;=:@/-]|%[0-9A-Fa-f]{2})*$/;
const QUERY = /^(?:[A-Za-z0-9._~!$&'()*+,;=:@/?-]|%[0-9A-Fa-f]{2})*$/;
const FRAGMENT = /^[A-Za-z0-9._~/-]{0,128}$/;
const LOCAL = new Set(['localhost', '127.0.0.1']);

/** SiteRules.check(link, extraHosts) -> {url, scheme, host, path, origin} or null; hosts(setting); onSite(site, path). */
export class SiteRules {
  /** The site as the TV frames it (the link rebuilt from its checked parts), or null for any link it may not. */
  static check(raw, extraHosts = []) {
    if (typeof raw !== 'string') return null;
    const text = SiteRules.trim(raw);
    if (!text || text.length > MAX_LINK) return null;
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      if (code <= 0x20 || code >= 0x7f || text[i] === '\\') return null;
    }
    const link = LINK.exec(text);
    if (!link) return null;
    const scheme = link[1].toLowerCase();
    const authority = link[2];
    if (!authority || authority.includes('@')) return null;
    let host = authority;
    let port = null;
    const colon = authority.lastIndexOf(':');
    if (colon >= 0) {
      host = authority.slice(0, colon);
      port = authority.slice(colon + 1);
      if (!PORT.test(port) || Number(port) > 65535) return null;
    }
    host = host.toLowerCase();
    if (!HOST.test(host)) return null;
    const hostPort = port === null ? host : `${host}:${port}`;
    const path = link[3] || '/';
    const query = link[4] ?? '';
    const fragment = link[5] ?? '';
    if (!path.startsWith('/') || !PATH.test(path) || !QUERY.test(query.slice(1)) || path.length + query.length > MAX_PATH) return null;
    if (fragment && !FRAGMENT.test(fragment.slice(1))) return null;
    if (!SiteRules.allowedHost(scheme, host, port, hostPort, extraHosts)) return null;
    const rest = `${path}${query}${fragment}`;
    return { url: `${scheme}://${hostPort}${rest}`, scheme, host: hostPort, path: rest, origin: `${scheme}://${hostPort}` };
  }

  /**
   * The link's shape alone, its own host treated as listed: what the page can refuse at once. Whether its host may
   * be framed is Spring's to say (calls.sites.extra-hosts isn't sent to pages).
   */
  static shape(raw) {
    if (typeof raw !== 'string') return null;
    const authority = /^[A-Za-z][A-Za-z0-9+.-]*:\/\/([^/?#]*)/.exec(SiteRules.trim(raw));
    return authority ? SiteRules.check(raw, [authority[1].toLowerCase()]) : null;
  }

  /** calls.sites.extra-hosts as a list: comma-separated, trimmed, lower case, blanks dropped. */
  static hosts(setting) {
    if (typeof setting !== 'string') return [];
    return setting.split(',').map((entry) => entry.trim().toLowerCase()).filter(Boolean);
  }

  /** The remote's path box: a path on the site already shown (never another host), or null. */
  static onSite(site, path, extraHosts = []) {
    if (!site?.origin || typeof path !== 'string' || !path.startsWith('/')) return null;
    const next = SiteRules.check(`${site.origin}${path}`, [...extraHosts, site.host]);
    return next && next.host === site.host && next.scheme === site.scheme ? next : null;
  }

  static allowedHost(scheme, host, port, hostPort, extraHosts) {
    const listed = (Array.isArray(extraHosts) ? extraHosts : []).some((entry) => typeof entry === 'string' && entry.trim().toLowerCase() === hostPort);
    if (listed) return scheme === 'https' || (scheme === 'http' && LOCAL.has(host));
    if (scheme !== 'https' || port !== null) return false;
    return host === OCS_HOST || PAGES_HOST.test(host);
  }

  // The ends of what a person pasted: spaces and control characters only, as Spring trims them.
  static trim(raw) {
    let start = 0;
    let end = raw.length;
    while (start < end && raw.charCodeAt(start) <= 0x20) start += 1;
    while (end > start && raw.charCodeAt(end - 1) <= 0x20) end -= 1;
    return raw.slice(start, end);
  }
}
