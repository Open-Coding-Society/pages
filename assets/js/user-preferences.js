/**
 * Global site-wide theme preferences — Single-Responsibility, class-based architecture.
 *
 * This script runs on EVERY page (loaded from the layout). It restores the
 * user's saved theme/language/TTS settings before any interactive UI mounts,
 * and exposes a small public API (`window.SitePreferences`) for the dashboard
 * preferences panel and other pages to call into.
 *
 * Each class has exactly one job (SRP) so that bugs and feature changes
 * stay isolated to a single area:
 *
 *   ColorUtils                      – Pure color math (hex → rgb, luminance, lighten/darken,
 *                                     mixing, WCAG contrast). Stateless. Used to derive
 *                                     panel/border/muted colors from the user's chosen background.
 *
 *   RetiredThemeColors              – Swaps a theme saved with a preset's old colors for the
 *                                     preset's current ones (the presets were made readable).
 *
 *   PageColors                      – The colors a page can bring as its own accent (the UI Builder's
 *                                     Color), each moved until it reads on the visitor's theme.
 *
 *   TailwindOverrideStyleSheetInjector         – Builds and injects a single <style> block that
 *                                     overrides Tailwind utility classes (bg-neutral-800,
 *                                     text-neutral-400, etc.) so the user's theme wins
 *                                     without editing every component.
 *
 *   ThemePreferencesEngine          – Reads a preferences object and applies it to the page:
 *                                     sets CSS custom properties on <html>, derives panel
 *                                     colors via ColorUtils, and calls the injector.
 *                                     Also handles language application via TranslationLanguageManager.
 *
 *   TranslationLanguageManager      – Google Translate integration: sets googtrans cookies,
 *                                     loads the Translate widget script, and toggles between
 *                                     translated / original page state.
 *
 *   TextToSpeechManager             – Wrapper around the browser SpeechSynthesis API.
 *                                     Reads voice/rate/pitch/volume from saved prefs.
 *
 *   LocalStoragePreferencesStore    – Read-only adapter over localStorage. Returns the
 *                                     preferences object stored under 'sitePreferences'.
 *                                     (The dashboard module owns writes; this file only reads.)
 *
 *   GlobalNodCursor              – Optional accessibility feature: uses MediaPipe + webcam
 *                                     to drive the cursor with head movement on non-dashboard
 *                                     pages (the dashboard owns its own toggle UI).
 *
 *   SitePreferences (window global) – Public API surface. Thin facade that delegates to the
 *                                     classes above. Consumed by dashboard.html and any page
 *                                     that needs to apply / reset / translate / speak.
 */
(function () {

  // ============================================
  // CONFIGURATION: Shared constants
  // ============================================
  const LANGUAGES = {
    '': { name: 'Default (No Translation)', code: '' },
    'es': { name: 'Spanish', code: 'es' },
    'fr': { name: 'French', code: 'fr' },
    'de': { name: 'German', code: 'de' },
    'it': { name: 'Italian', code: 'it' },
    'pt': { name: 'Portuguese', code: 'pt' },
    'ru': { name: 'Russian', code: 'ru' },
    'zh-CN': { name: 'Chinese (Simplified)', code: 'zh-CN' },
    'zh-TW': { name: 'Chinese (Traditional)', code: 'zh-TW' },
    'ja': { name: 'Japanese', code: 'ja' },
    'ko': { name: 'Korean', code: 'ko' },
    'ar': { name: 'Arabic', code: 'ar' },
    'hi': { name: 'Hindi', code: 'hi' },
    'vi': { name: 'Vietnamese', code: 'vi' },
    'th': { name: 'Thai', code: 'th' },
    'nl': { name: 'Dutch', code: 'nl' },
    'pl': { name: 'Polish', code: 'pl' },
    'tr': { name: 'Turkish', code: 'tr' },
    'uk': { name: 'Ukrainian', code: 'uk' },
    'he': { name: 'Hebrew', code: 'he' },
    'fa': { name: 'Persian (Farsi)', code: 'fa' },
  };

  const SITE_DEFAULT = {
    bg: '#121212',
    text: '#F0F0F0',
    font: "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial",
    size: 14,
    accent: '#4CAFEF',
  };

  // Every preset keeps 4.5:1 (WCAG AA) for its text and its accent on the page and on --panel,
  // and for page-colored text on an accent fill. tests/theme_contrast.test.mjs checks it.
  const PRESETS = {
    'Site Default': SITE_DEFAULT,
    Midnight: {
      bg: '#0b1220', text: '#e6eef8',
      font: "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial",
      size: 14, accent: '#5392f7',
    },
    Light: {
      bg: '#ffffff', text: '#9d174d',
      font: "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial",
      size: 14, accent: '#1759ea',
    },
    Green: {
      bg: '#154734', text: '#e6f6ef',
      font: "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial",
      size: 14, accent: '#16eba4',
    },
    Sepia: {
      bg: '#f4ecd8', text: '#8b1e1e',
      font: "Georgia, 'Times New Roman', Times, serif",
      size: 14, accent: '#924307',
    },
    Cyberpunk: {
      bg: '#0a0a0f', text: '#f0f0f0',
      font: "'Source Code Pro', monospace",
      size: 14, accent: '#f84396',
    },
    Ocean: {
      bg: '#0c1929', text: '#e0f2fe',
      font: "'Open Sans', Arial, sans-serif",
      size: 15, accent: '#06b6d4',
    },
    Sunset: {
      bg: '#2a1433', text: '#fbe7d4',
      font: "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial",
      size: 14, accent: '#ff7f6b',
    },
  };

  // Built-in holiday palettes. The dashboard's AI theme offers the holidays as suggestions
  // and uses these when the AI can't answer, so a holiday theme always works.
  const SEASONAL_THEMES = {
    halloween: { label: 'Halloween', bg: '#1a0f1f', text: '#f5e6d3', accent: '#ff7518', decor: ['🎃', '🦇', '👻'] },
    thanksgiving: { label: 'Thanksgiving', bg: '#2b1d0e', text: '#f3e3c3', accent: '#e58e4d', decor: ['🍂', '🦃', '🥧'] },
    christmas: { label: 'Christmas', bg: '#0f2a1d', text: '#f8f8f8', accent: '#ff8591', decor: ['❄️', '🎄', '🎁'] },
    valentines: { label: "Valentine's", bg: '#fff0f5', text: '#5a1030', accent: '#b41655', decor: ['💕', '💘', '🌹'] },
  };

  // The colors a page can bring as its own accent: a tone for light themes and one for dark ones.
  // The grammar's ocs__accent--<name> uses them through --page-color-<name>, which PageColors sets.
  const PAGE_COLORS = {
    sky: { light: '#0b5aaa', dark: '#9bd2ff' },
    teal: { light: '#0a6460', dark: '#72ded3' },
    leaf: { light: '#256029', dark: '#95de98' },
    gold: { light: '#7a4b00', dark: '#f3c65c' },
    coral: { light: '#a53119', dark: '#ffbdad' },
    rose: { light: '#a81e58', dark: '#ffb8d3' },
    violet: { light: '#6a35b8', dark: '#d7c2ff' },
    slate: { light: '#42546b', dark: '#c2cfdf' },
  };

  // The colors these themes had before they were raised to 4.5:1. A student's saved preferences
  // keep the colors they picked, so a theme saved with old colors is drawn with its new ones.
  const RETIRED_THEME_COLORS = [
    { was: { bg: '#0b1220', text: '#e6eef8', accent: '#3b82f6' }, now: PRESETS.Midnight },
    { was: { bg: '#ffffff', text: '#FF80AA', accent: '#2563eb' }, now: PRESETS.Light },
    { was: { bg: '#154734', text: '#e6f6ef', accent: '#10b981' }, now: PRESETS.Green },
    { was: { bg: '#f4ecd8', text: '#A52A2A', accent: '#b45309' }, now: PRESETS.Sepia },
    { was: { bg: '#0a0a0f', text: '#f0f0f0', accent: '#f72585' }, now: PRESETS.Cyberpunk },
    { was: { bg: '#2b1d0e', text: '#f3e3c3', accent: '#e07a2e' }, now: SEASONAL_THEMES.thanksgiving },
    { was: { bg: '#0f2a1d', text: '#f8f8f8', accent: '#ff4d5e' }, now: SEASONAL_THEMES.christmas },
    { was: { bg: '#fff0f5', text: '#5a1030', accent: '#c2185b' }, now: SEASONAL_THEMES.valentines },
  ];

  // ============================================
  // RESPONSIBILITY: Pure color math utilities
  // ============================================
  class ColorUtils {
    /** Convert hex string to { r, g, b } */
    static hexToRgb(hex) {
      if (!hex) return { r: 0, g: 0, b: 0 };
      hex = hex.replace('#', '');
      if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
      const bigint = parseInt(hex, 16);
      return {
        r: (bigint >> 16) & 255,
        g: (bigint >> 8) & 255,
        b: bigint & 255,
      };
    }

    /** Perceived luminance 0-1 */
    static getLuminance(hex) {
      const { r, g, b } = ColorUtils.hexToRgb(hex);
      return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    }

    /** True when background is perceptually light */
    static isLightColor(hex) {
      return ColorUtils.getLuminance(hex) > 0.5;
    }

    /** Convert 0-255 channels (clamped, rounded) to a hex string */
    static rgbToHex(r, g, b) {
      const clamp = v => Math.round(Math.max(0, Math.min(255, v)));
      return '#' + [r, g, b].map(v => clamp(v).toString(16).padStart(2, '0')).join('');
    }

    /** Shift every channel by amt (positive = lighten, negative = darken) */
    static adjustColor(hex, amt) {
      const { r, g, b } = ColorUtils.hexToRgb(hex);
      return ColorUtils.rgbToHex(r + amt, g + amt, b + amt);
    }

    /** Mix two colors like CSS color-mix(in srgb): share is a's part, 0-1 */
    static mix(a, b, share) {
      const x = ColorUtils.hexToRgb(a);
      const y = ColorUtils.hexToRgb(b);
      const part = k => x[k] * share + y[k] * (1 - share);
      return ColorUtils.rgbToHex(part('r'), part('g'), part('b'));
    }

    /** WCAG relative luminance 0-1, the input to contrast ratios (getLuminance is perceived brightness) */
    static relativeLuminance(hex) {
      const { r, g, b } = ColorUtils.hexToRgb(hex);
      const channel = v => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    }

    /** WCAG contrast ratio of two colors, from 1 (the same) to 21 (black on white) */
    static contrastRatio(a, b) {
      const [light, dark] = [ColorUtils.relativeLuminance(a), ColorUtils.relativeLuminance(b)].sort((x, y) => y - x);
      return (light + 0.05) / (dark + 0.05);
    }

    /**
     * Fade color toward target in 5% steps, at most maxShare of the way, and keep the last step
     * that still has minRatio against every surface. A color that already fails stays as it is.
     */
    static fadeWithin(color, target, surfaces, minRatio, maxShare) {
      let kept = color;
      for (let step = 1; step * 0.05 <= maxShare + 1e-9; step += 1) {
        const faded = ColorUtils.mix(target, color, step * 0.05);
        if (!surfaces.every(surface => ColorUtils.contrastRatio(faded, surface) >= minRatio)) break;
        kept = faded;
      }
      return kept;
    }
  }

  // ============================================
  // RESPONSIBILITY: Make a page's own color read on whatever theme the visitor has
  // ============================================
  class PageColors {
    static MIN_RATIO = 4.5;
    static PANEL_SHIFT = 25;

    /** Set --page-color-<name> for every page color. The stylesheet's own theme is Midnight. */
    static apply(theme = PRESETS.Midnight) {
      for (const [name, value] of Object.entries(PageColors.variables(theme))) document.documentElement.style.setProperty(name, value);
    }

    /** Each color's tone for a theme. --page-color-theme is its own accent, for a place inside another color. */
    static variables({ bg, accent }) {
      const tones = Object.entries(PAGE_COLORS).map(([name, pair]) => [`--page-color-${name}`, PageColors.toneFor(pair, bg, accent)]);
      return { ...Object.fromEntries(tones), '--page-color-theme': accent };
    }

    /**
     * The tone made for this background, moved toward black or white in 5% steps until it reads;
     * then the other tone, for a background between light and dark. Some custom backgrounds let no
     * color read, and there the page keeps the visitor's own accent.
     */
    static toneFor({ light, dark }, bg, accent) {
      const tries = [[light, '#000000'], [dark, '#ffffff']];
      if (!ColorUtils.isLightColor(bg)) tries.reverse();
      for (const [tone, end] of tries) {
        for (let step = 0; step <= 20; step += 1) {
          const color = ColorUtils.mix(end, tone, step * 0.05);
          if (PageColors.#reads(color, bg)) return color;
        }
      }
      return accent;
    }

    /** As a link on the page, on a panel and on its own tint, and behind page-colored text. */
    static #reads(color, bg) {
      const panel = ColorUtils.adjustColor(bg, PageColors.PANEL_SHIFT * (ColorUtils.isLightColor(bg) ? -1 : 1));
      return [bg, panel, ColorUtils.mix(color, bg, 0.12)].every(surface => ColorUtils.contrastRatio(color, surface) >= PageColors.MIN_RATIO);
    }
  }

  // ============================================
  // RESPONSIBILITY: Draw a theme saved with retired colors in its current ones
  // ============================================
  class RetiredThemeColors {
    /** prefs, with text and accent replaced when bg, text and accent are a retired theme's */
    static upgrade(prefs) {
      if (!prefs) return prefs;
      const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
      const match = RETIRED_THEME_COLORS.find(({ was }) => ['bg', 'text', 'accent'].every(k => same(was[k], prefs[k])));
      return match ? { ...prefs, text: match.now.text, accent: match.now.accent } : prefs;
    }
  }

  // ============================================
  // RESPONSIBILITY: Build & inject override CSS
  // ============================================
  class TailwindOverrideStyleSheetInjector {
    static STYLE_ID = 'user-theme-override-css';

    /**
     * Inject (or update) the <style> block that overrides Tailwind /
     * theme classes when the user theme is active.
     */
    static inject(opts) {
      const { bg, text, font, size, accent, panel, uiBorder, textMuted, fieldBorder,
              selectionColor, buttonStyle } = opts;

      let style = document.getElementById(TailwindOverrideStyleSheetInjector.STYLE_ID);
      if (!style) {
        style = document.createElement('style');
        style.id = TailwindOverrideStyleSheetInjector.STYLE_ID;
        document.head.appendChild(style);
      }

      let btnRadius = '0.375rem';
      if (buttonStyle === 'square') btnRadius = '0';
      else if (buttonStyle === 'pill') btnRadius = '9999px';
      // 'default' leaves ocs__btn its own shapes (pill tabs, round small buttons), and so does
      // the 'rounded' saved before Default existed, which behaved the same way. A shape the
      // student picks reaches every button, links styled as ocs__btn included, so one row of
      // buttons never mixes shapes.
      const pickedShape = ['rounded-all', 'square', 'pill'].includes(buttonStyle);
      const button = pickedShape ? 'button' : 'button:where(:not(.ocs__btn))';
      const shaped = [button, '.btn', `[class*="rounded"] ${button}`, ...(pickedShape ? ['.ocs__btn'] : []),
        'input[type="submit"]', 'input[type="button"]']
        .map(selector => `html.user-theme-active ${selector}`).join(',\n        ');

      style.textContent = `
        html.user-theme-active,
        html.user-theme-active body {
          background-color: ${bg} !important;
          color: ${text} !important;
          font-family: ${font} !important;
          font-size: ${size}px !important;
        }
        html.user-theme-active ::selection {
          background-color: ${selectionColor} !important;
          color: white !important;
        }
        html.user-theme-active ::-moz-selection {
          background-color: ${selectionColor} !important;
          color: white !important;
        }
        ${shaped} {
          border-radius: ${btnRadius} !important;
        }
        html.user-theme-active .bg-neutral-900,
        html.user-theme-active .bg-neutral-800 {
          background-color: ${bg} !important;
        }
        html.user-theme-active .fixed.left-0.bg-neutral-800,
        html.user-theme-active div[class*="bg-neutral-800"].border {
          background-color: ${panel} !important;
        }
        html.user-theme-active .rounded-lg.bg-neutral-800,
        html.user-theme-active .p-4.rounded-lg.bg-neutral-800 {
          background-color: ${panel} !important;
        }
        html.user-theme-active .text-neutral-100,
        html.user-theme-active .text-neutral-50,
        html.user-theme-active .text-white {
          color: ${text} !important;
        }
        html.user-theme-active .text-neutral-400,
        html.user-theme-active .text-neutral-500 {
          color: ${textMuted} !important;
        }
        html.user-theme-active .text-gray-300,
        html.user-theme-active .text-gray-400,
        html.user-theme-active .text-gray-500,
        html.user-theme-active .text-gray-600 {
          color: ${textMuted} !important;
        }
        html.user-theme-active .post-meta,
        html.user-theme-active .post-meta-description {
          color: ${textMuted} !important;
        }
        html.user-theme-active .border-neutral-700,
        html.user-theme-active .border-neutral-600 {
          border-color: ${uiBorder} !important;
        }
        html.user-theme-active .text-blue-500,
        html.user-theme-active .border-blue-500 {
          color: ${accent} !important;
          border-color: ${accent} !important;
        }
        html.user-theme-active .bg-neutral-700 {
          background-color: ${panel} !important;
        }
        html.user-theme-active input,
        html.user-theme-active select,
        html.user-theme-active textarea {
          background-color: ${panel} !important;
          color: ${text} !important;
          border-color: ${fieldBorder} !important;
        }
        html.user-theme-active input:focus-visible,
        html.user-theme-active select:focus-visible,
        html.user-theme-active textarea:focus-visible {
          border-color: ${accent} !important;
          outline: 2px solid ${accent};
          outline-offset: 2px;
        }
        html.user-theme-active .lesson-player {
          background-color: ${bg} !important;
        }
        html.user-theme-active .lesson-sidebar {
          background-color: ${panel} !important;
          border-color: ${uiBorder} !important;
        }
        html.user-theme-active .lesson-sidebar,
        html.user-theme-active .sidebar-header,
        html.user-theme-active .sprint-nav,
        html.user-theme-active .sprint-section {
          background-color: ${panel} !important;
          color: ${text} !important;
        }
        html.user-theme-active .lesson-main,
        html.user-theme-active .main-content,
        html.user-theme-active .lesson-content,
        html.user-theme-active .content-wrapper {
          background-color: ${bg} !important;
          color: ${text} !important;
        }
        html.user-theme-active .sidebar-header h2,
        html.user-theme-active .sidebar-header p,
        html.user-theme-active .sprint-toggle,
        html.user-theme-active .lesson-title {
          color: ${text} !important;
        }
        html.user-theme-active .progress-bar-sidebar {
          background-color: ${uiBorder} !important;
        }
        html.user-theme-active .module-card,
        html.user-theme-active [class*="bg-neutral"],
        html.user-theme-active [class*="bg-gray"],
        html.user-theme-active [class*="bg-slate"],
        html.user-theme-active [class*="bg-zinc"] {
          background-color: ${panel} !important;
          color: ${text} !important;
        }
        html.user-theme-active h1,
        html.user-theme-active h2,
        html.user-theme-active h3,
        html.user-theme-active h4,
        html.user-theme-active h5,
        html.user-theme-active h6,
        html.user-theme-active p,
        html.user-theme-active li,
        html.user-theme-active span,
        html.user-theme-active div {
          /* The variable, not the color: a part of the page may turn the theme around (ocs__band--bold). */
          color: var(--pref-text-color) !important;
        }
        html.user-theme-active button,
        html.user-theme-active .btn,
        html.user-theme-active a.btn {
          color: inherit !important;
        }
      `;
    }

    /** Remove the injected override <style> element */
    static remove() {
      const el = document.getElementById(TailwindOverrideStyleSheetInjector.STYLE_ID);
      if (el) el.remove();
    }
  }

  // ============================================
  // RESPONSIBILITY: Map prefs → CSS custom props
  // ============================================
  class ThemePreferencesEngine {
    /**
     * The colors a page is drawn in, for a theme's bg, text and accent, as CSS custom properties.
     * apply() puts them on <html>; a preview of another theme puts them on one element.
     */
    static colors({ bg, text, accent }) {
      const lightBg = ColorUtils.isLightColor(bg);
      const dir = lightBg ? -1 : 1;

      // Panel / UI surface tokens
      const panel = ColorUtils.adjustColor(bg, 25 * dir);
      const panelMid = ColorUtils.adjustColor(bg, 35 * dir);
      const uiBg = ColorUtils.adjustColor(bg, 20 * dir);

      return {
        '--pref-bg-color': bg,
        '--pref-text-color': text,
        '--pref-accent-color': accent,
        ...PageColors.variables({ bg, accent }),

        // Derived background shades
        '--background': bg,
        '--bg-0': bg,
        '--bg-1': ColorUtils.adjustColor(bg, 8 * dir),
        '--bg-2': ColorUtils.adjustColor(bg, 16 * dir),
        '--bg-3': ColorUtils.adjustColor(bg, 24 * dir),
        '--text': text,
        '--text-strong': ColorUtils.adjustColor(text, lightBg ? -20 : 20),
        '--white1': text,

        '--panel': panel,
        '--panel-mid': panelMid,
        '--ui-bg': uiBg,
        '--ui-border': ColorUtils.adjustColor(bg, 45 * dir),

        // Muted text: the text faded toward the page color, as far as it keeps 4.5:1 (WCAG AA) on
        // every surface muted text sits on, the accent tint of a selected card included.
        '--text-muted': ColorUtils.fadeWithin(text, bg,
          [bg, uiBg, panel, panelMid, ColorUtils.mix(accent, panel, 0.12)], 4.5, 0.25),

        // A field's frame: the text faded toward the panel, as far as it keeps 3:1 (WCAG non-text
        // contrast) on the panel and on the page, so an empty field shows on both.
        '--field-border': ColorUtils.fadeWithin(text, panel, [panel, bg], 3, 0.8),
      };
    }

    /**
     * Apply a preferences object to the document via CSS custom properties,
     * priority-color tokens, and the override stylesheet.
     */
    static apply(prefs, applyLanguage = true) {
      // The wallpaper is matched by the colors as saved, so look it up before the upgrade.
      const decor = ThemeDecorStore.decorFor(prefs);
      prefs = RetiredThemeColors.upgrade(prefs);
      ThemeDecorLayer.render(decor && { decor, accent: prefs.accent || SITE_DEFAULT.accent });

      const base = SITE_DEFAULT;
      const bg = prefs?.bg || base.bg;
      const text = prefs?.text || base.text;
      const font = prefs?.font || base.font;
      const size = prefs?.size || base.size;
      const accent = prefs?.accent || base.accent;
      const selectionColor = prefs?.selectionColor || accent;
      const buttonStyle = prefs?.buttonStyle || 'default';

      const root = document.documentElement;
      const set = (name, value) => root.style.setProperty(name, value);

      // Core preference variables, and the shades made from them
      const colors = ThemePreferencesEngine.colors({ bg, text, accent });
      for (const [name, value] of Object.entries(colors)) set(name, value);
      set('--pref-font-family', font);
      set('--pref-font-size', size + 'px');
      set('--pref-selection-color', selectionColor);

      const lightBg = ColorUtils.isLightColor(bg);
      const dir = lightBg ? -1 : 1;
      set('--theme', lightBg ? 'base' : 'dark');

      // Priority / semantic colours
      if (lightBg) {
        set('--priority-p0', '#b91c1c');
        set('--priority-p1', '#c2410c');
        set('--priority-p2', '#a16207');
        set('--priority-p3', '#15803d');
      } else {
        set('--priority-p0', '#dc2626');
        set('--priority-p1', '#ea580c');
        set('--priority-p2', '#eab308');
        set('--priority-p3', '#22c55e');
      }

      // Game-specific theme tokens (derived from user preferences)
      // These allow game UI components to adapt to the user's chosen theme
      const gamePanelBg = ColorUtils.adjustColor(bg, 18 * dir);
      const gameSurfaceAlt = ColorUtils.adjustColor(bg, 28 * dir);
      const gameSurfaceContrast = ColorUtils.adjustColor(bg, lightBg ? -80 : 8);
      const gameOverlay = lightBg 
        ? `rgba(${ColorUtils.hexToRgb(bg).r}, ${ColorUtils.hexToRgb(bg).g}, ${ColorUtils.hexToRgb(bg).b}, 0.72)`
        : `rgba(${ColorUtils.hexToRgb(bg).r}, ${ColorUtils.hexToRgb(bg).g}, ${ColorUtils.hexToRgb(bg).b}, 0.72)`;
      const gameSelectedBg = ColorUtils.adjustColor(bg, 48 * dir);
      const gameSelectedBorder = ColorUtils.adjustColor(accent, lightBg ? -20 : 40);
      const gameScoreAccent = lightBg ? '#d97706' : '#f59e0b';
      const gameMuted = lightBg 
        ? ColorUtils.adjustColor(accent, -40)
        : ColorUtils.adjustColor(accent, 60);

      set('--ocs-game-panel-bg', gamePanelBg);
      set('--ocs-game-accent', accent);
      set('--ocs-game-text', text);
      set('--ocs-game-muted', gameMuted);
      set('--ocs-game-surface-alt', gameSurfaceAlt);
      set('--ocs-game-surface-contrast', gameSurfaceContrast);
      set('--ocs-game-overlay', gameOverlay);
      set('--ocs-game-panel-selected-bg', gameSelectedBg);
      set('--ocs-game-selected-border', gameSelectedBorder);
      set('--ocs-game-score-accent', gameScoreAccent);

      // Activate the theme class
      root.classList.add('user-theme-active');

      // Inject Tailwind override stylesheet
      TailwindOverrideStyleSheetInjector.inject({
        bg, text, font, size, accent, selectionColor, buttonStyle,
        panel: colors['--panel'], uiBorder: colors['--ui-border'], textMuted: colors['--text-muted'], fieldBorder: colors['--field-border'],
      });

      // Apply language translation if set (a preview leaves the language alone)
      if (prefs && applyLanguage) TranslationLanguageManager.apply(prefs.language || '');
    }

    /** Remove all user-theme CSS custom properties and the override sheet */
    static reset() {
      const root = document.documentElement;
      root.classList.remove('user-theme-active');
      TailwindOverrideStyleSheetInjector.remove();

      const props = [
        '--pref-bg-color', '--pref-text-color', '--pref-font-family',
        '--pref-font-size', '--pref-accent-color', '--pref-selection-color',
        '--pref-cursor-style', '--background',
        '--bg-0', '--bg-1', '--bg-2', '--bg-3',
        '--text', '--text-strong', '--text-muted', '--white1',
        '--panel', '--panel-mid', '--ui-bg', '--ui-border', '--field-border',
        '--ocs-game-panel-bg', '--ocs-game-accent', '--ocs-game-text',
        '--ocs-game-muted', '--ocs-game-surface-alt', '--ocs-game-surface-contrast',
        '--ocs-game-overlay', '--ocs-game-panel-selected-bg', '--ocs-game-selected-border',
        '--ocs-game-score-accent',
      ];
      props.forEach(name => root.style.removeProperty(name));
      PageColors.apply();
      ThemeDecorLayer.render(null);
    }
  }

  // ============================================
  // RESPONSIBILITY: Which emoji wallpaper goes with the active colors
  // ============================================
  class ThemeDecorStore {
    // The last theme kept or picked, as { bg, text, accent, decor } (decor [] = wallpaper off). Matched by color
    // rather than stored in the prefs: Spring's preferences have no field for it, and picking
    // any theme with other colors (a preset, Reset, Save) then drops the wallpaper by itself.
    static KEY = 'siteThemeDecor';

    static get() {
      try {
        return JSON.parse(window.localStorage.getItem(ThemeDecorStore.KEY)) || null;
      } catch (_) {
        return null;
      }
    }

    /** Remember theme's wallpaper choice (prefs-shaped: bg, text, accent, decor; no decor = off); null forgets it */
    static set(theme) {
      try {
        if (theme) {
          const { bg, text, accent, decor = [] } = theme;
          window.localStorage.setItem(ThemeDecorStore.KEY, JSON.stringify({ bg, text, accent, decor }));
        } else {
          window.localStorage.removeItem(ThemeDecorStore.KEY);
        }
      } catch (_) { /* storage blocked: the wallpaper still shows on this page */ }
    }

    /** The emoji for prefs: its own decor ([] = wallpaper turned off), the kept theme's, or a saved custom theme's with the same colors */
    static decorFor(prefs) {
      if (!prefs) return null;
      if (Array.isArray(prefs.decor)) return prefs.decor.length ? prefs.decor : null;
      const same = t => t && ['bg', 'text', 'accent'].every(k => String(t[k]).toLowerCase() === String(prefs[k]).toLowerCase());
      // The theme the student kept or picked wins, even when they chose no wallpaper.
      const kept = ThemeDecorStore.get();
      if (same(kept)) return kept.decor?.length ? kept.decor : null;
      const match = Object.values(prefs.customThemes || {}).find(t => t?.decor?.length && same(t));
      return match ? match.decor : null;
    }
  }

  // ============================================
  // RESPONSIBILITY: Remember the page's theme before a preview, to undo it exactly
  // (inline CSS variables, classes, wallpaper attribute and the override sheet)
  // ============================================
  class PreviewSnapshot {
    static saved = null;

    static take() {
      if (PreviewSnapshot.saved) return;
      const root = document.documentElement;
      const sheet = document.getElementById(TailwindOverrideStyleSheetInjector.STYLE_ID);
      PreviewSnapshot.saved = {
        style: root.getAttribute('style'),
        className: root.className,
        decor: root.dataset.themeDecor,
        sheet: sheet ? sheet.textContent : null,
      };
    }

    static restore() {
      const saved = PreviewSnapshot.saved;
      if (!saved) return;
      PreviewSnapshot.saved = null;
      const root = document.documentElement;
      if (saved.style == null) root.removeAttribute('style');
      else root.setAttribute('style', saved.style);
      root.className = saved.className;
      if (saved.decor == null) delete root.dataset.themeDecor;
      else root.dataset.themeDecor = saved.decor;
      if (saved.sheet == null) TailwindOverrideStyleSheetInjector.remove();
      else document.getElementById(TailwindOverrideStyleSheetInjector.STYLE_ID).textContent = saved.sheet;
    }

    static drop() {
      PreviewSnapshot.saved = null;
    }
  }

  // ============================================
  // RESPONSIBILITY: Theme decorations (a scattered emoji wallpaper)
  // ============================================
  class ThemeDecorLayer {
    // One 280px tile, repeated: [x, y, size, rotation] per emoji, then [x, y] per dot.
    // Hand-placed so neighbouring tiles don't line up into rows.
    static EMOJI_SPOTS = [[40, 50, 34, -18], [175, 30, 28, 14], [110, 125, 38, 8], [235, 145, 30, -10], [30, 210, 30, 20], [160, 240, 34, -6]];
    static DOT_SPOTS = [[95, 40], [250, 85], [60, 140], [200, 195], [105, 265], [265, 260]];

    /** Set the wallpaper for { decor, accent }, or clear it when null */
    static render(theme) {
      const root = document.documentElement;
      if (!theme) {
        delete root.dataset.themeDecor;
        root.style.removeProperty('--theme-decor-pattern');
        return;
      }
      root.dataset.themeDecor = '';
      root.style.setProperty('--theme-decor-pattern', `url("data:image/svg+xml,${encodeURIComponent(ThemeDecorLayer.tile(theme))}")`);
    }

    /** The SVG tile: faint emoji plus small accent-colored dots */
    static tile({ decor, accent }) {
      // Escaped: decor can come from an AI answer or a synced custom theme.
      const esc = v => String(v).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
      const emoji = ThemeDecorLayer.EMOJI_SPOTS.map(([x, y, size, turn], i) =>
        `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" dominant-baseline="central" transform="rotate(${turn} ${x} ${y})">${esc(decor[i % decor.length])}</text>`).join('');
      const dots = ThemeDecorLayer.DOT_SPOTS.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3"/>`).join('');
      return `<svg xmlns="http://www.w3.org/2000/svg" width="280" height="280"><g opacity="0.22">${emoji}</g><g fill="${esc(accent)}" opacity="0.35">${dots}</g></svg>`;
    }
  }

  // ============================================
  // RESPONSIBILITY: Google Translate integration
  // ============================================
  class TranslationLanguageManager {
    /** Inject the CSS that hides the Google Translate toolbar */
    static _injectHideCSS() {
      if (document.getElementById('google-translate-hide-css')) return;
      const style = document.createElement('style');
      style.id = 'google-translate-hide-css';
      style.textContent = `
        .goog-te-banner-frame, .goog-te-balloon-frame { display: none !important; }
        body { top: 0 !important; position: static !important; }
        .skiptranslate { display: none !important; }
        .goog-te-gadget { display: none !important; }
        #google_translate_element { display: none !important; }
      `;
      document.head.appendChild(style);
    }

    /** Clear all googtrans cookie variations */
    static clearCookies() {
      const domain = window.location.hostname;
      document.cookie = 'googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
      document.cookie = `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=${domain}`;
      document.cookie = `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=.${domain}`;
      document.cookie = 'googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=.localhost';
    }

    /** Attempt to revert Google Translate to the original page language */
    static _removeTranslation() {
      TranslationLanguageManager.clearCookies();

      const select = document.querySelector('.goog-te-combo');
      if (select) {
        select.value = '';
        select.dispatchEvent(new Event('change'));
      }

      try {
        const frame = document.querySelector('.goog-te-banner-frame');
        if (frame && frame.contentDocument) {
          const restoreBtn = frame.contentDocument.querySelector('.goog-te-button button');
          if (restoreBtn) restoreBtn.click();
        }
      } catch (_) { /* cross-origin – ok */ }

      const isTranslated =
        document.documentElement.classList.contains('translated-ltr') ||
        document.documentElement.classList.contains('translated-rtl') ||
        document.querySelector('html.translated-ltr, html.translated-rtl');

      if (isTranslated) window.location.reload();
    }

    /**
     * Apply a language translation (or remove if langCode is empty).
     * @param {string} langCode – ISO language code, e.g. 'es', 'fr', ''
     */
    static apply(langCode) {
      document.documentElement.setAttribute('data-translate-lang', langCode);
      TranslationLanguageManager._injectHideCSS();
      TranslationLanguageManager.clearCookies();

      if (!langCode) {
        TranslationLanguageManager._removeTranslation();
        return;
      }

      // Set cookies for the desired language
      const domain = window.location.hostname;
      document.cookie = `googtrans=/en/${langCode}; path=/`;
      document.cookie = `googtrans=/en/${langCode}; path=/; domain=${domain}`;
      document.cookie = `googtrans=/en/${langCode}; path=/; domain=.${domain}`;

      // Initialise Google Translate element (once)
      if (!window.googleTranslateElementInit) {
        window.googleTranslateElementInit = function () {
          new google.translate.TranslateElement({
            pageLanguage: 'en',
            includedLanguages: Object.keys(LANGUAGES).filter(k => k).join(','),
            layout: google.translate.TranslateElement.InlineLayout.SIMPLE,
            autoDisplay: false,
          }, 'google_translate_element');
        };
      }

      if (!document.getElementById('google_translate_element')) {
        const container = document.createElement('div');
        container.id = 'google_translate_element';
        container.style.cssText = 'position:fixed;top:-9999px;left:-9999px;visibility:hidden;';
        document.body.appendChild(container);
      }

      if (!document.getElementById('google-translate-script')) {
        const script = document.createElement('script');
        script.id = 'google-translate-script';
        script.src = '//translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
        script.async = true;
        document.head.appendChild(script);
      }

      // Poll until the combo-box appears, then trigger the switch
      const attemptTranslation = (attempts = 0) => {
        if (attempts > 100) return;
        const select = document.querySelector('.goog-te-combo');
        if (select) {
          select.value = langCode;
          select.dispatchEvent(new Event('change'));
        } else {
          setTimeout(() => attemptTranslation(attempts + 1), 50);
        }
      };
      attemptTranslation();
    }
  }

  // ============================================
  // RESPONSIBILITY: Text-to-Speech wrapper
  // ============================================
  class TextToSpeechManager {
    /** Get TTS settings from stored preferences */
    static get() {
      const prefs = LocalStoragePreferencesStore.get() || {};
      return {
        voice: prefs.ttsVoice || '',
        rate: parseFloat(prefs.ttsRate) || 1,
        pitch: parseFloat(prefs.ttsPitch) || 1,
        volume: parseFloat(prefs.ttsVolume) || 1,
      };
    }

    /** Speak the given text, optionally overriding saved settings */
    static speak(text, options = {}) {
      if (!('speechSynthesis' in window)) {
        console.warn('Text-to-speech not supported in this browser');
        return null;
      }
      speechSynthesis.cancel();

      const settings = TextToSpeechManager.get();
      const utterance = new SpeechSynthesisUtterance(text);

      const voiceName = options.voice || settings.voice;
      if (voiceName) {
        const voice = speechSynthesis.getVoices().find(v => v.name === voiceName);
        if (voice) utterance.voice = voice;
      }

      utterance.rate = options.rate !== undefined ? options.rate : settings.rate;
      utterance.pitch = options.pitch !== undefined ? options.pitch : settings.pitch;
      utterance.volume = options.volume !== undefined ? options.volume : settings.volume;

      speechSynthesis.speak(utterance);
      return utterance;
    }

    /** Speak whatever text is currently selected on the page */
    static speakSelection() {
      const sel = window.getSelection();
      const text = sel ? sel.toString().trim() : '';
      if (text) { TextToSpeechManager.speak(text); return true; }
      return false;
    }

    /** Cancel ongoing speech */
    static stop() {
      if ('speechSynthesis' in window) speechSynthesis.cancel();
    }

    /** True while the browser is actively speaking */
    static isSpeaking() {
      return 'speechSynthesis' in window && speechSynthesis.speaking;
    }
  }

  // ============================================
  // RESPONSIBILITY: localStorage read / write
  // ============================================
  class LocalStoragePreferencesStore {
    static KEY = 'sitePreferences';

    /** Get preferences from localStorage (returns object or null) */
    static get() {
      try {
        const raw = window.localStorage.getItem(LocalStoragePreferencesStore.KEY);
        if (!raw) return null;
        return JSON.parse(raw);
      } catch (e) {
        console.error('Error loading stored preferences', e);
        return null;
      }
    }
  }

  // ============================================
  // RESPONSIBILITY: Site-wide head-tracking runner
  // ============================================
  /** Handles the site-wide nod-based cursor functionality on all pages, independent of the dashboard settings page. */
class GlobalNodCursor {
    static STORAGE_KEY = 'headTrackingPreferences';
    static CALIBRATION_KEY = 'headTrackingCalibration';
    static state = {
      enabled: false,
      sensitivity: 0.45,
    };
    static calibration = {
      centerX: 0.5,
      centerY: 0.5,
      leftX: 0.3,
      rightX: 0.7,
      upY: 0.3,
      downY: 0.7,
      calibrated: false,
    };

    static stream = null;
    static video = null;
    static cursorEl = null;
    static rafId = null;
    static faceLandmarker = null;
    static visionModule = null;
    static lastPoint = null;
    /** Executes the static init() { functionality for this class. */
    static init() {
      // Dashboard owns the toggle UI and tracking lifecycle there.
      if (document.getElementById('pref-head-tracking-enabled')) return;

      GlobalNodCursor._loadState();
      GlobalNodCursor._loadCalibration();
      if (!GlobalNodCursor.state.enabled) return;

      GlobalNodCursor._createCursor();
      GlobalNodCursor._startTracking();

      window.addEventListener('beforeunload', () => {
        GlobalNodCursor._stopTracking();
      });
    }
    /** Executes the static _loadState() { functionality for this class. */
    static _loadState() {
      try {
        const raw = localStorage.getItem(GlobalNodCursor.STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        GlobalNodCursor.state.enabled = !!parsed.enabled;
        const incomingSensitivity = Number(parsed.sensitivity);
        if (Number.isFinite(incomingSensitivity)) {
          GlobalNodCursor.state.sensitivity = Math.min(0.9, Math.max(0.1, incomingSensitivity));
        }
      } catch (e) {
        console.error('global head tracking load state error', e);
      }
    }
    /** Executes the static _saveState() { functionality for this class. */
    static _saveState() {
      try {
        localStorage.setItem(GlobalNodCursor.STORAGE_KEY, JSON.stringify(GlobalNodCursor.state));
      } catch (e) {
        console.error('global head tracking save state error', e);
      }
    }
    /** Executes the static _loadCalibration() { functionality for this class. */
    static _loadCalibration() {
      try {
        const raw = localStorage.getItem(GlobalNodCursor.CALIBRATION_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        const asNum = (v, fallback) => {
          const n = Number(v);
          if (!Number.isFinite(n)) return fallback;
          return Math.max(0, Math.min(1, n));
        };
        GlobalNodCursor.calibration = {
          centerX: asNum(parsed?.centerX, 0.5),
          centerY: asNum(parsed?.centerY, 0.5),
          leftX: asNum(parsed?.leftX, 0.3),
          rightX: asNum(parsed?.rightX, 0.7),
          upY: asNum(parsed?.upY, 0.3),
          downY: asNum(parsed?.downY, 0.7),
          calibrated: !!parsed?.calibrated,
        };
      } catch (e) {
        console.error('global head tracking load calibration error', e);
      }
    }
    /** Executes the static _mapRawToViewport(rawX, rawY) { functionality for this class. */
    static _mapRawToViewport(rawX, rawY) {
      const x = Math.max(0, Math.min(1, rawX));
      const y = Math.max(0, Math.min(1, rawY));
      const c = GlobalNodCursor.calibration;

      if (!c?.calibrated) {
        return { x, y };
      }

      const normalize = (value, min, max) => {
        if (!Number.isFinite(min) || !Number.isFinite(max) || Math.abs(max - min) < 0.001) {
          return 0.5;
        }
        return (value - min) / (max - min);
      };

      return {
        x: Math.max(0, Math.min(1, normalize(x, c.leftX, c.rightX))),
        y: Math.max(0, Math.min(1, normalize(y, c.upY, c.downY))),
      };
    }
    /** Executes the static _createCursor() { functionality for this class. */
    static _createCursor() {
      if (GlobalNodCursor.cursorEl) return;

      let el = document.getElementById('head-tracking-cursor');
      if (!el) {
        el = document.createElement('div');
        el.id = 'head-tracking-cursor';
        el.style.position = 'fixed';
        el.style.width = '18px';
        el.style.height = '18px';
        el.style.border = '2px solid #22d3ee';
        el.style.borderRadius = '9999px';
        el.style.background = 'rgba(34, 211, 238, 0.15)';
        el.style.pointerEvents = 'none';
        el.style.zIndex = '99999';
        el.style.transform = 'translate(-9999px, -9999px)';
        el.style.boxShadow = '0 0 12px rgba(34, 211, 238, 0.5)';
        document.body.appendChild(el);
      }

      GlobalNodCursor.cursorEl = el;
    }
    /** Executes the static _showCursor(x, y) { functionality for this class. */
    static _showCursor(x, y) {
      if (!GlobalNodCursor.cursorEl) return;
      GlobalNodCursor.cursorEl.style.transform = `translate(${Math.round(x - 9)}px, ${Math.round(y - 9)}px)`;
    }
    /** Executes the static _hideCursor() { functionality for this class. */
    static _hideCursor() {
      if (!GlobalNodCursor.cursorEl) return;
      GlobalNodCursor.cursorEl.style.transform = 'translate(-9999px, -9999px)';
    }

    static async _startTracking() {
      if (GlobalNodCursor.stream) return;

      if (!navigator.mediaDevices?.getUserMedia) {
        GlobalNodCursor.state.enabled = false;
        GlobalNodCursor._saveState();
        return;
      }

      try {
        if (!GlobalNodCursor.visionModule) {
          GlobalNodCursor.visionModule = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm');
        }

        if (!GlobalNodCursor.faceLandmarker) {
          const fileset = await GlobalNodCursor.visionModule.FilesetResolver.forVisionTasks(
            'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
          );
          GlobalNodCursor.faceLandmarker = await GlobalNodCursor.visionModule.FaceLandmarker.createFromOptions(fileset, {
            baseOptions: {
              modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
            },
            runningMode: 'VIDEO',
            numFaces: 1,
          });
        }

        GlobalNodCursor.stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            facingMode: 'user',
          },
          audio: false,
        });

        if (!GlobalNodCursor.video) {
          const v = document.createElement('video');
          v.autoplay = true;
          v.muted = true;
          v.playsInline = true;
          v.style.position = 'fixed';
          v.style.width = '1px';
          v.style.height = '1px';
          v.style.opacity = '0';
          v.style.pointerEvents = 'none';
          v.style.left = '-9999px';
          document.body.appendChild(v);
          GlobalNodCursor.video = v;
        }

        GlobalNodCursor.video.srcObject = GlobalNodCursor.stream;
        await GlobalNodCursor.video.play();

        GlobalNodCursor.lastPoint = null;
        GlobalNodCursor._runLoop();
      } catch (e) {
        console.error('global head tracking start error', e);
        GlobalNodCursor.state.enabled = false;
        GlobalNodCursor._saveState();
        GlobalNodCursor._stopTracking();
      }
    }
    /** Executes the static _runLoop() { functionality for this class. */
    static _runLoop() {
      if (!GlobalNodCursor.state.enabled || !GlobalNodCursor.faceLandmarker || !GlobalNodCursor.video) {
        return;
      }

      const tick = () => {
        if (!GlobalNodCursor.state.enabled || !GlobalNodCursor.faceLandmarker || !GlobalNodCursor.video) {
          return;
        }

        if (GlobalNodCursor.video.readyState >= 2) {
          const result = GlobalNodCursor.faceLandmarker.detectForVideo(GlobalNodCursor.video, performance.now());
          const landmarks = result?.faceLandmarks?.[0];
          const nose = landmarks?.[1];

          if (nose) {
            const rawX = 1 - nose.x;
            const rawY = nose.y;
            const mapped = GlobalNodCursor._mapRawToViewport(rawX, rawY);
            const targetX = mapped.x * window.innerWidth;
            const targetY = mapped.y * window.innerHeight;

            const alpha = Math.min(0.9, Math.max(0.1, GlobalNodCursor.state.sensitivity));
            if (!GlobalNodCursor.lastPoint) {
              GlobalNodCursor.lastPoint = { x: targetX, y: targetY };
            } else {
              GlobalNodCursor.lastPoint.x += (targetX - GlobalNodCursor.lastPoint.x) * alpha;
              GlobalNodCursor.lastPoint.y += (targetY - GlobalNodCursor.lastPoint.y) * alpha;
            }

            const x = Math.max(0, Math.min(window.innerWidth - 1, GlobalNodCursor.lastPoint.x));
            const y = Math.max(0, Math.min(window.innerHeight - 1, GlobalNodCursor.lastPoint.y));

            GlobalNodCursor._showCursor(x, y);

            const moveEvent = new MouseEvent('mousemove', {
              bubbles: true,
              cancelable: true,
              view: window,
              clientX: x,
              clientY: y,
            });
            window.dispatchEvent(moveEvent);
            const target = document.elementFromPoint(x, y);
            if (target) target.dispatchEvent(moveEvent);
          }
        }

        GlobalNodCursor.rafId = requestAnimationFrame(tick);
      };

      GlobalNodCursor.rafId = requestAnimationFrame(tick);
    }
    /** Executes the static _stopTracking() { functionality for this class. */
    static _stopTracking() {
      if (GlobalNodCursor.rafId) {
        cancelAnimationFrame(GlobalNodCursor.rafId);
        GlobalNodCursor.rafId = null;
      }

      if (GlobalNodCursor.stream) {
        GlobalNodCursor.stream.getTracks().forEach(track => track.stop());
        GlobalNodCursor.stream = null;
      }

      if (GlobalNodCursor.video) {
        GlobalNodCursor.video.pause();
        GlobalNodCursor.video.srcObject = null;
      }

      GlobalNodCursor.lastPoint = null;
      GlobalNodCursor._hideCursor();
    }
  }

  // ============================================================================
  // ORCHESTRATOR
  // ----------------------------------------------------------------------------
  // Wires the SRP classes above into a single bootstrap (`init`) and exposes a
  // small, stable public API on `window.SitePreferences`. Everything below this
  // line is the only code that runs eagerly when the script loads on each page.
  // ============================================================================

  /**
   * Page bootstrap. Runs once per page load, as early as possible (either
   * immediately if the DOM is already parsed, or on `DOMContentLoaded`).
   *
   * Responsibilities:
   *   1. Guard against non-browser environments (SSR / unit tests).
   *   2. Honor the explicit "reset" sentinel — if the user clicked Reset on the
   *      dashboard we leave the site at its built-in defaults and do nothing.
   *   3. Read the saved preferences from localStorage and, if any exist, apply
   *      them via ThemePreferencesEngine (sets CSS variables, injects override
   *      stylesheet, switches Google Translate language).
   *   4. Re-arm the optional global head-tracking feature on non-dashboard pages.
   *      The dashboard owns its own toggle UI, so we skip there to avoid two
   *      controllers fighting over the webcam stream.
   */
  function init() {
    // (1) Guard: bail out cleanly if loaded outside a browser (e.g. node tests).
    if (typeof window === 'undefined') return;

    // A page's own colors need a tone even when no theme is saved.
    PageColors.apply();

    // (2) Honor the dashboard's explicit "Reset to site defaults" action.
    //     Set by the preferences panel; presence overrides any saved theme.
    const wasReset = window.localStorage.getItem('preferencesReset') === 'true';

    // (3) Restore the user's saved theme (background, text color, font, accent,
    //     selection color, button shape, language, emoji wallpaper, etc.).
    //     No-op for guests with none.
    if (wasReset) return;
    const prefs = LocalStoragePreferencesStore.get();
    if (prefs) ThemePreferencesEngine.apply(prefs);

    // (4) Restart head-tracking on every navigation if the user has it enabled,
    //     but only on pages that don't already render the dashboard's own toggle.
    GlobalNodCursor.init();
  }

  // ----------------------------------------------------------------------------
  // PUBLIC API — `window.SitePreferences`
  // ----------------------------------------------------------------------------
  // Stable facade that the dashboard preferences panel (and any other page)
  // calls into. Keep these method names backwards-compatible: changing them
  // requires updating every consumer (search the repo for "SitePreferences.").
  // ----------------------------------------------------------------------------
  window.SitePreferences = {
    // ── Theme application ──────────────────────────────────────────────────
    /** Apply a full preferences object (live preview + persistent style). */
    applyPreferences: prefs => ThemePreferencesEngine.apply(prefs),
    /** Strip all user-theme CSS and revert to the site's built-in defaults. */
    resetPreferences: () => ThemePreferencesEngine.reset(),

    // ── Translation ────────────────────────────────────────────────────────
    /** Switch the page language via Google Translate (empty string = English). */
    applyLanguage: langCode => TranslationLanguageManager.apply(langCode),

    // ── Read-only constants exposed for the dashboard's preset/lang menus ──
    PRESETS,    // Built-in named themes (Site Default, Midnight, Light, ...)
    PAGE_COLORS, // The colors a page can bring as its own accent (the UI Builder's Color).
    /** The colors of a theme ({bg, text, accent}) as CSS variables, to draw one element in it. */
    themeColors: theme => ThemePreferencesEngine.colors(theme),
    LANGUAGES,  // Supported translation language codes for the dropdown.

    // ── Theme preview & emoji wallpaper (dashboard's AI theme) ─────────────
    SEASONAL_THEMES, // Holiday palettes, the AI theme's fallback for its holiday suggestions.
    /** Show prefs (colors, font, optional decor emoji) on this page only: no save, no reload. */
    preview: prefs => {
      PreviewSnapshot.take();
      ThemePreferencesEngine.apply(prefs, false);
    },
    /** Undo preview(): put the page back exactly as it was before the first preview(). */
    cancelPreview: () => PreviewSnapshot.restore(),
    /** The previewed theme was kept, so the next preview() starts from it. */
    keepPreview: () => PreviewSnapshot.drop(),
    /** Keep theme's decor emoji as the wallpaper whenever its colors are the active ones. */
    setThemeDecor: theme => ThemeDecorStore.set(theme),

    // ── Text-to-Speech ─────────────────────────────────────────────────────
    /** Speak arbitrary text using the user's saved TTS voice/rate/pitch. */
    speak: (text, opts) => TextToSpeechManager.speak(text, opts),
    /** Speak whatever text is currently highlighted on the page. */
    speakSelection: () => TextToSpeechManager.speakSelection(),
    /** Cancel any in-progress utterance immediately. */
    stopSpeaking: () => TextToSpeechManager.stop(),
    /** True while the browser is mid-utterance (useful for play/pause UI). */
    isSpeaking: () => TextToSpeechManager.isSpeaking(),
    /** Read the saved TTS settings (voice, rate, pitch, volume). */
    getTTSSettings: () => TextToSpeechManager.get(),
  };

  // ----------------------------------------------------------------------------
  // BOOTSTRAP TRIGGER
  // ----------------------------------------------------------------------------
  // Run `init` as early as possible. If the DOM is already parsed (script was
  // injected late, or `defer`/`async` finished after parsing) we run immediately
  // so saved themes don't visibly "flash" in the default colors. Otherwise we
  // wait for `DOMContentLoaded` so element queries inside init/Engine work.
  // ----------------------------------------------------------------------------
  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    init();
  } else {
    document.addEventListener('DOMContentLoaded', init);
  }
})();