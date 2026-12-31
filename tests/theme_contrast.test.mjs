// The site themes stay readable: every preset and holiday theme in assets/js/user-preferences.js
// keeps WCAG AA contrast for the colors the ocs__ grammar draws text in.
// Run: node --test tests/theme_contrast.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ENGINE = new URL('../assets/js/user-preferences.js', import.meta.url);

// The engine in a page with nothing on it: it sets CSS variables on <html> and writes one <style>.
function loadEngine({ stored = {} } = {}) {
  const props = new Map();
  const elements = new Map();
  const storage = new Map(Object.entries(stored));
  const documentElement = {
    style: { setProperty: (name, value) => props.set(name, value), removeProperty: (name) => props.delete(name) },
    classList: { add() {}, remove() {}, contains: () => false },
    dataset: {},
    getAttribute: () => null,
    setAttribute() {},
  };
  const document = {
    readyState: 'loading',
    documentElement,
    cookie: '',
    addEventListener() {},
    querySelector: () => null,
    getElementById: (id) => elements.get(id) || null,
    createElement: () => ({ style: {} }),
    head: { appendChild: (element) => elements.set(element.id, element) },
    body: { appendChild() {} },
  };
  const localStorage = {
    getItem: (key) => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: (key) => storage.delete(key),
  };
  const window = { document, localStorage, location: { hostname: 'localhost', reload() {} } };
  vm.runInContext(readFileSync(ENGINE, 'utf8'), vm.createContext({ window, document, localStorage, console }));
  return {
    api: window.SitePreferences,
    token: (name) => props.get(name),
    sheet: () => (elements.get('user-theme-override-css') || {}).textContent || '',
    root: documentElement,
  };
}

// WCAG 2 contrast, written out here so the test does not trust the engine's own math.
const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminance = (hex) => channels(hex)
  .map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; })
  .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};
const mix = (a, b, share) => '#' + channels(a)
  .map((v, i) => Math.round(v * share + channels(b)[i] * (1 - share)).toString(16).padStart(2, '0')).join('');

const { api } = loadEngine();
const THEMES = { ...api.PRESETS, ...api.SEASONAL_THEMES };

// Each theme applied on its own, with the tokens the grammar reads.
function applied(theme) {
  const engine = loadEngine();
  engine.api.applyPreferences({ bg: theme.bg, text: theme.text, accent: theme.accent });
  const t = (name) => engine.token(name).toLowerCase();
  return {
    bg: t('--pref-bg-color'), text: t('--pref-text-color'), accent: t('--pref-accent-color'),
    panel: t('--panel'), panelMid: t('--panel-mid'), uiBg: t('--ui-bg'), muted: t('--text-muted'),
    fieldBorder: t('--field-border'), sheet: engine.sheet(),
    // The status tones ($status-tones in mixins/_variables.scss): live is the accent.
    warn: t('--priority-p2'), bad: t('--priority-p0'), go: t('--priority-p3'),
  };
}

function atLeast(ratio, floor, what) {
  assert.ok(ratio >= floor, `${what}: ${ratio.toFixed(2)}:1, needs ${floor}:1`);
}

for (const [name, theme] of Object.entries(THEMES)) {
  test(`${name}: text and accent read at 4.5:1 on the page and on panels`, () => {
    const c = applied(theme);
    atLeast(contrast(c.text, c.bg), 4.5, 'text on the page');
    atLeast(contrast(c.text, c.panel), 4.5, 'text on --panel');
    atLeast(contrast(c.text, mix(c.accent, c.panel, 0.12)), 4.5, 'text on a 12% accent tint (badges, pills, selected rows)');
    atLeast(contrast(c.accent, c.bg), 4.5, 'links and accent text on the page');
    atLeast(contrast(c.accent, c.panel), 4.5, 'links and accent text on --panel (cards)');
    atLeast(contrast(c.bg, c.accent), 4.5, 'page-colored text on an accent fill');
  });

  test(`${name}: muted text reads at 4.5:1 on every surface`, () => {
    const c = applied(theme);
    for (const [surface, color] of Object.entries({ page: c.bg, '--ui-bg': c.uiBg, '--panel': c.panel, '--panel-mid': c.panelMid })) {
      atLeast(contrast(c.muted, color), 4.5, `--text-muted on ${surface}`);
    }
  });

  test(`${name}: an empty field's frame shows at 3:1 on the page and on panels`, () => {
    const c = applied(theme);
    const frame = /textarea \{[^}]*border-color: (#[0-9a-f]{6}) !important;/.exec(c.sheet);
    assert.ok(frame, 'the theme sheet sets a field frame');
    assert.equal(c.fieldBorder, frame[1], '--field-border, which the theme Sass uses for question fields, is the same frame');
    atLeast(contrast(frame[1], c.panel), 3, 'field frame on --panel');
    atLeast(contrast(frame[1], c.bg), 3, 'field frame on the page');
  });
}

// The rating steps (elements/ratings/): the accent mixed into the panel, faint for 1 and full for 5.
const RATINGS_SASS = readFileSync(new URL('../_sass/open-coding/elements/ratings/_main.scss', import.meta.url), 'utf8');
const RATING_SHARES = [...(/\$rating-steps: \(([^)]*)\)/.exec(RATINGS_SASS) || [])[1].matchAll(/(\d+): (\d+)%/g)]
  .map(([, step, share]) => [Number(step), Number(share) / 100]);

test('the rating steps run from a faint accent tint to the full accent', () => {
  assert.deepEqual(RATING_SHARES.map(([step]) => step), [1, 2, 3, 4, 5]);
  RATING_SHARES.slice(1).forEach(([, share], i) => assert.ok(share > RATING_SHARES[i][1], 'each step has more accent'));
  assert.equal(RATING_SHARES.at(-1)[1], 1, 'step 5 is the accent itself');
  assert.doesNotMatch(RATINGS_SASS.replace(/\/\/.*$/gm, ''), /#[0-9a-f]{3,8}\b|rgba?\(/i, 'only theme tokens, no fixed colors');
});

for (const [name, theme] of Object.entries(THEMES)) {
  test(`${name}: each rating step stands apart from the next, and its edge and count read on the panel`, () => {
    const c = applied(theme);
    const fills = [c.panel, ...RATING_SHARES.map(([, share]) => mix(c.accent, c.panel, share))];
    fills.slice(1).forEach((fill, i) => atLeast(contrast(fill, fills[i]), 1.2, `step ${i + 1} against ${i ? `step ${i}` : 'the panel'}`));
    atLeast(contrast(c.accent, c.panel), 3, 'a step\'s accent edge on --panel');
    atLeast(contrast(c.text, c.panel), 4.5, 'a step\'s count, in its panel-colored chip');
  });
}

// A diff's lines (elements/diffs/): the go and bad tones and the chosen line's accent mixed into the panel,
// and a note's row under its line. The code keeps the text colour and the numbers the muted one, except on
// the chosen line, whose numbers take the text colour.
const DIFF_SASS = readFileSync(new URL('../_sass/open-coding/elements/diffs/_main.scss', import.meta.url), 'utf8');
const DIFF_TONE = Number((/\$diff-tone: (\d+)%;/.exec(DIFF_SASS) || [])[1]) / 100;
const DIFF_NOTE = Number((/\.ocs__diff-line--note \{[\s\S]*?background-color: color-mix\(in srgb, var\(--pref-accent-color\) (\d+)%, var\(--panel\)\)/.exec(DIFF_SASS) || [])[1]) / 100;

test('a diff tints its lines at most 12%, and a note row less', () => {
  assert.ok(DIFF_TONE > 0 && DIFF_TONE <= 0.12, `$diff-tone is ${DIFF_TONE}`);
  assert.ok(DIFF_NOTE > 0 && DIFF_NOTE < DIFF_TONE, `a note row's tint is ${DIFF_NOTE}`);
});

for (const [name, theme] of Object.entries(THEMES)) {
  test(`${name}: a diff's code, numbers and edge read on every line's tint`, () => {
    const c = applied(theme);
    const added = mix(c.go, c.panel, DIFF_TONE);
    const removed = mix(c.bad, c.panel, DIFF_TONE);
    const chosen = mix(c.accent, c.panel, DIFF_TONE);
    const note = mix(c.accent, c.panel, DIFF_NOTE);
    for (const [line, tint] of Object.entries({ added, removed, chosen, note })) atLeast(contrast(c.text, tint), 4.5, `code on a ${line} line`);
    atLeast(contrast(c.muted, added), 4.5, 'muted numbers on an added line');
    atLeast(contrast(c.muted, removed), 4.5, 'muted numbers on a removed line');
    atLeast(contrast(c.muted, note), 4.5, 'a note\'s muted role on its row');
    for (const [line, tint] of Object.entries({ added, removed, chosen })) atLeast(contrast(c.accent, tint), 3, `the chosen edge on a ${line} line`);
  });
}

test('a theme saved with a preset\'s old colors is drawn with the preset\'s current ones', () => {
  const engine = loadEngine();
  engine.api.applyPreferences({ bg: '#ffffff', text: '#FF80AA', accent: '#2563eb' });
  assert.equal(engine.token('--pref-text-color'), api.PRESETS.Light.text);
  assert.equal(engine.token('--pref-accent-color'), api.PRESETS.Light.accent);
});

test('a custom theme is drawn with the colors it was saved with', () => {
  const engine = loadEngine();
  engine.api.applyPreferences({ bg: '#ffffff', text: '#FF80AA', accent: '#123456' });
  assert.equal(engine.token('--pref-text-color'), '#FF80AA');
  assert.equal(engine.token('--pref-accent-color'), '#123456');
});

test('a holiday theme kept with its wallpaper keeps the wallpaper after its colors change', () => {
  const old = { bg: '#0f2a1d', text: '#f8f8f8', accent: '#ff4d5e' };
  const engine = loadEngine({ stored: { siteThemeDecor: JSON.stringify({ ...old, decor: ['🎄'] }) } });
  engine.api.applyPreferences(old);
  assert.ok('themeDecor' in engine.root.dataset, 'the wallpaper is on');
  assert.equal(engine.token('--pref-accent-color'), api.SEASONAL_THEMES.christmas.accent);
});

test('the default button shape leaves ocs__btn its own shapes; a picked shape reaches ocs__btn links too', () => {
  const rounded = loadEngine();
  rounded.api.applyPreferences({ ...api.PRESETS.Midnight, buttonStyle: 'rounded' });
  assert.match(rounded.sheet(), /button:where\(:not\(\.ocs__btn\)\)/);
  assert.doesNotMatch(rounded.sheet(), /html\.user-theme-active \.ocs__btn,/);

  const square = loadEngine();
  square.api.applyPreferences({ ...api.PRESETS.Midnight, buttonStyle: 'square' });
  assert.match(square.sheet(), /html\.user-theme-active \.ocs__btn,[^{]*\{\s*border-radius: 0 !important;/);
});

test('theme overrides leave the selected lesson background visible', () => {
  const engine = loadEngine();
  engine.api.applyPreferences(api.PRESETS.Midnight);
  assert.doesNotMatch(engine.sheet(), /html\.user-theme-active \.lesson-item\s*[{,]/);
  const sass = readFileSync(new URL('../_sass/open-coding/theme/user-preferences.scss', import.meta.url), 'utf8');
  assert.doesNotMatch(sass, /,\s*\.lesson-item\s*\{/);
});

// The room and TV grammar (UI-DIRECTION 5): words stay in the text colour on every status tint at
// 4.5:1, and each mark is edged in the text colour, so its shape meets 3:1 by itself (WCAG 1.4.11)
// whatever its tone does against the surface.
for (const [name, theme] of Object.entries(THEMES)) {
  test(`${name}: banners, toasts and the takeover band read at 4.5:1`, () => {
    const c = applied(theme);
    atLeast(contrast(c.text, mix(c.text, c.panel, 0.05)), 4.5, 'text on a plain banner (the callout surface)');
    for (const tone of ['accent', 'warn', 'bad']) {
      atLeast(contrast(c.text, mix(c[tone], c.bg, 0.12)), 4.5, `text on a ${tone} banner (12% over the page)`);
    }
    atLeast(contrast(c.accent, mix(c.accent, c.bg, 0.12)), 3, 'the live banner and takeover band\'s now edge');
    atLeast(contrast(c.text, c.panelMid), 4.5, 'text on a toast (--panel-mid)');
    atLeast(contrast(c.text, mix(c.accent, c.bg, 0.12)), 3, 'the on-air dot\'s text-colour edge on the band');
  });

  test(`${name}: board rows read at 4.5:1 and the now edge shows at 3:1`, () => {
    const c = applied(theme);
    const now = mix(c.accent, c.panel, 0.12);
    atLeast(contrast(c.text, now), 4.5, 'text and links on the now row');
    atLeast(contrast(c.accent, now), 3, 'the now edge and a link\'s underline on the now row');
    atLeast(contrast(c.text, c.panelMid), 4.5, 'text on the next row');
    atLeast(contrast(c.muted, c.bg), 4.5, 'a done row\'s muted parts on the page');
  });

  test(`${name}: countdowns, signals and live and waiting pills: words 4.5:1, marks 3:1 by themselves`, () => {
    const c = applied(theme);
    for (const tone of ['accent', 'warn', 'bad', 'go']) {
      const tint = mix(c[tone], c.panel, 0.12);
      atLeast(contrast(c.text, tint), 4.5, `words on a ${tone} tint (countdown, signal, pill)`);
      atLeast(contrast(c.text, tint), 3, `a mark's text-colour edge on a ${tone} tint`);
      atLeast(contrast(c.text, mix(c[tone], c.bg, 0.12)), 4.5, `a ring's digits on its ${tone} middle`);
    }
    atLeast(contrast(c.fieldBorder, c.panel), 3, 'an off signal\'s empty ring on the panel');
    const track = mix(c.text, c.bg, 0.15);
    atLeast(contrast(c.accent, track), 3, 'a ring\'s arc against its track');
    atLeast(contrast(c.warn, track), 3, 'a warning ring\'s arc against its track');
    atLeast(contrast(c.text, c.bg), 3, 'a ring\'s text-colour edge on the page');
  });

  test(`${name}: answer pad keys read at 4.5:1 picked, unpicked and right`, () => {
    const c = applied(theme);
    atLeast(contrast(c.text, mix(c.accent, c.panel, 0.14)), 4.5, 'a key\'s letter on its tinted box');
    atLeast(contrast(c.accent, c.bg), 4.5, 'a picked key\'s letter (the accent) on its page-coloured box');
    atLeast(contrast(c.bg, c.accent), 3, 'a picked key\'s box against the accent fill');
    atLeast(contrast(c.text, mix(c.go, c.panel, 0.14)), 4.5, 'text on the right answer\'s tint');
    atLeast(contrast(c.go, c.bg), 3, 'the right answer\'s ring on the page');
  });
}

// The colors a page can bring as its own (the ocs__accent elements and the UI Builder's Color).
for (const [name, theme] of Object.entries(THEMES)) {
  test(`${name}: every page color reads at 4.5:1 as a link, on its own tint, under page-colored words and on its picker card`, () => {
    const c = applied(theme);
    const engine = loadEngine();
    engine.api.applyPreferences({ bg: theme.bg, text: theme.text, accent: theme.accent });
    for (const color of Object.keys(engine.api.PAGE_COLORS)) {
      const tone = engine.token(`--page-color-${color}`).toLowerCase();
      atLeast(contrast(tone, c.bg), 4.5, `${color} on the page`);
      atLeast(contrast(tone, c.panel), 4.5, `${color} on a panel`);
      atLeast(contrast(tone, mix(tone, c.bg, 0.12)), 4.5, `${color} on its own tint`);
      atLeast(contrast(c.text, mix(tone, c.bg, 0.12)), 4.5, `text on a ${color} tint`);
      atLeast(contrast(c.bg, tone), 4.5, `page-colored words on a ${color} fill`);
      // ocs__hub-card--color runs from the color to 78% of it over the text color.
      atLeast(contrast(c.bg, mix(tone, c.text, 0.78)), 4.5, `the words at the far end of the ${color} card`);
      // The UI Builder's Build with AI card is the panel with 9% of the color over it.
      const wash = mix(tone, c.panel, 0.09);
      atLeast(contrast(c.text, wash), 4.5, `text on a card washed in ${color}`);
      atLeast(contrast(c.muted, wash), 4.5, `muted text on a card washed in ${color}`);
      atLeast(contrast(tone, wash), 3, `a ${color} icon on a card washed in ${color}`);
    }
  });
}

test('themeColors gives one element the same colors the theme puts on the page', () => {
  for (const theme of Object.values(THEMES)) {
    const engine = loadEngine();
    engine.api.applyPreferences({ bg: theme.bg, text: theme.text, accent: theme.accent });
    for (const [name, value] of Object.entries(engine.api.themeColors(theme))) assert.equal(value, engine.token(name), name);
  }
});
