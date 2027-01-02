/**
 * Dashboard Preferences Module — SRP + Class-based architecture.
 * 
 * This module manages all user preferences for the dashboard including:
 * - Theme colors, fonts, and display settings
 * - Text-to-speech configuration
 * - Language/translation preferences
 * - Preset and custom themes
 * - Backend API synchronization
 * 
 * Classes use standard get/set naming where applicable:
 *   PreferencesConfig    – Shared constants & defaults
 *   FormatConverter      – frontend ↔ backend format conversion (toBackend / toFrontend)
 *   PreferencesAPI       – Backend fetch: get(), set(), delete(), checkLogin()
 *   PreferencesStore     – Cache layer: get(), set(), syncOwner(), getThemes(), setThemes(), apply()
 *   FormManager          – HTML form: get() reads inputs, set() populates inputs
 *   ThemeRenderer        – Preset/custom buttons: setPresets(), setCustom(), set(name)
 *   TTSPanel             – Voice list: set() populates, test() speaks sample
 *   TranslationHelper    – Cookie cleanup & clean reload
 *   StatusDisplay        – Flash messages: set(msg)
 *   SectionSaver         – Section-level save: set(section)
 *   PreferencesController – Orchestrator: wires everything, handles events
 */

// ============================================
// CONFIGURATION: Shared constants
// ============================================
export class PreferencesConfig {
    static SITE_DEFAULT = {
        bg: '#121212',
        text: '#F0F0F0',
        font: "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial",
        size: 14,
        accent: '#4CAFEF'
    };

    static PRESETS = window.SitePreferences?.PRESETS || {
        'Site Default': PreferencesConfig.SITE_DEFAULT,
        'Midnight': { bg: '#0b1220', text: '#e6eef8', font: "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial", size: 14, accent: '#3b82f6' },
        'Light': { bg: '#ffffff', text: '#0f172a', font: "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial", size: 14, accent: '#2563eb' },
        'Green': { bg: '#154734', text: '#e6f6ef', font: "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial", size: 14, accent: '#10b981' },
        'Sepia': { bg: '#f4ecd8', text: '#3b2f2f', font: "Georgia, 'Times New Roman', Times, serif", size: 14, accent: '#b45309' },
        'Cyberpunk': { bg: '#0a0a0f', text: '#f0f0f0', font: "'Source Code Pro', monospace", size: 14, accent: '#f72585' },
        'Ocean': { bg: '#0c1929', text: '#e0f2fe', font: "'Open Sans', Arial, sans-serif", size: 15, accent: '#06b6d4' },
        'Sunset': { bg: '#2a1433', text: '#fbe7d4', font: "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial", size: 14, accent: '#ff7f6b' }
    };

    static MAX_CUSTOM = 10;
    static LOCAL_STORAGE_KEY = 'sitePreferences';
    static LOCAL_THEMES_KEY = 'siteThemes';
}

// ============================================
// RESPONSIBILITY: Convert between frontend & backend formats
// ============================================
export class FormatConverter {
    /** Frontend prefs → backend payload */
    static toBackend(prefs) {
        return {
            backgroundColor: prefs.bg,
            textColor: prefs.text,
            fontFamily: prefs.font,
            fontSize: prefs.size,
            accentColor: prefs.accent,
            selectionColor: prefs.selectionColor || prefs.accent,
            buttonStyle: prefs.buttonStyle || 'default',
            language: prefs.language || '',
            ttsVoice: prefs.ttsVoice || '',
            ttsRate: prefs.ttsRate || 1.0,
            ttsPitch: prefs.ttsPitch || 1.0,
            ttsVolume: prefs.ttsVolume ?? 1.0,   // 0 is a real volume
            customThemes: JSON.stringify(prefs.customThemes || {})
        };
    }

    /** Backend payload → frontend prefs (returns null when data is empty) */
    static toFrontend(backendPrefs) {
        if (!backendPrefs) return null;

        const hasBg = backendPrefs.backgroundColor && backendPrefs.backgroundColor !== '';
        const hasText = backendPrefs.textColor && backendPrefs.textColor !== '';
        if (!hasBg && !hasText) return null;

        let customThemes = {};
        try { customThemes = backendPrefs.customThemes ? JSON.parse(backendPrefs.customThemes) : {}; }
        catch (_) { customThemes = {}; }

        const d = PreferencesConfig.SITE_DEFAULT;
        return {
            bg: backendPrefs.backgroundColor || d.bg,
            text: backendPrefs.textColor || d.text,
            font: backendPrefs.fontFamily || d.font,
            size: backendPrefs.fontSize || d.size,
            accent: backendPrefs.accentColor || d.accent,
            selectionColor: backendPrefs.selectionColor || d.accent,
            buttonStyle: backendPrefs.buttonStyle || 'default',
            language: backendPrefs.language || '',
            ttsVoice: backendPrefs.ttsVoice || '',
            ttsRate: backendPrefs.ttsRate || 1.0,
            ttsPitch: backendPrefs.ttsPitch || 1.0,
            ttsVolume: backendPrefs.ttsVolume ?? 1.0,
            customThemes
        };
    }
}

// ============================================
// RESPONSIBILITY: All backend fetch() calls
// ============================================
export class PreferencesAPI {
    static isLoggedIn = false;
    static backendPrefsExist = false;
    static javaURI = null;
    static fetchOptions = null;
    static usesSpring = true;

    /** Initialize with API config; springEnabled is false on a Flask-only site (spring: false) */
    static init(javaURI, fetchOptions, springEnabled = true) {
        PreferencesAPI.javaURI = javaURI;
        PreferencesAPI.fetchOptions = fetchOptions;
        PreferencesAPI.usesSpring = springEnabled;
    }

    /** Check login by hitting the person endpoint. A Flask-only site has no Spring account to
     *  sync with, so it counts as a guest without asking: preferences stay in this browser. */
    static async checkLogin() {
        if (!PreferencesAPI.usesSpring) {
            PreferencesAPI.isLoggedIn = false;
            return false;
        }
        try {
            const res = await fetch(`${PreferencesAPI.javaURI}/api/person/get`, PreferencesAPI.fetchOptions);
            PreferencesAPI.isLoggedIn = res.ok;
            return res.ok;
        } catch (_) {
            console.log('Login check failed, assuming guest user');
            PreferencesAPI.isLoggedIn = false;
            return false;
        }
    }

    /** Fetch preferences from backend (returns frontend-format or null) */
    static async get() {
        try {
            const res = await fetch(`${PreferencesAPI.javaURI}/api/user/preferences`, PreferencesAPI.fetchOptions);

            if (res.status === 401) {
                PreferencesAPI.isLoggedIn = false;
                return null;
            }
            if (res.ok) {
                PreferencesAPI.isLoggedIn = true;
                const data = await res.json();
                if (data && data.id) {
                    PreferencesAPI.backendPrefsExist = true;
                    return FormatConverter.toFrontend(data);
                }
                PreferencesAPI.backendPrefsExist = false;
                return null;
            }
            return null;
        } catch (e) {
            console.error('fetchPreferences error', e);
            PreferencesAPI.isLoggedIn = false;
            return null;
        }
    }

    /** Save (POST or PUT) preferences to backend */
    static async set(prefs) {
        try {
            const method = PreferencesAPI.backendPrefsExist ? 'PUT' : 'POST';
            const res = await fetch(`${PreferencesAPI.javaURI}/api/user/preferences`, {
                ...PreferencesAPI.fetchOptions,
                method,
                body: JSON.stringify(FormatConverter.toBackend(prefs))
            });
            if (res.ok) { PreferencesAPI.backendPrefsExist = true; return true; }
            return false;
        } catch (e) {
            console.error('savePreferences error', e);
            return false;
        }
    }

    /** Delete preferences from backend */
    static async delete() {
        try {
            const res = await fetch(`${PreferencesAPI.javaURI}/api/user/preferences`, {
                ...PreferencesAPI.fetchOptions,
                method: 'DELETE'
            });
            if (res.ok) { PreferencesAPI.backendPrefsExist = false; return true; }
            return false;
        } catch (e) {
            console.error('deletePreferences error', e);
            return false;
        }
    }
}

// ============================================
// RESPONSIBILITY: localStorage + in-memory cache
// ============================================
export class PreferencesStore {
    static cachedPrefs = null;

    /** Apply prefs via the global SitePreferences engine */
    static apply(prefs) {
        if (window.SitePreferences?.applyPreferences) {
            window.SitePreferences.applyPreferences(prefs);
        }
    }

    /**
     * Load preferences: reset-flag → backend → localStorage → null.
     * Also applies them to the page and syncs localStorage.
     */
    static async get() {
        try {
            const wasReset = localStorage.getItem('preferencesReset');
            if (wasReset === 'true') {
                localStorage.removeItem('preferencesReset');
                return null;
            }

            const loggedIn = await PreferencesAPI.checkLogin();
            if (loggedIn) {
                const backendPrefs = await PreferencesAPI.get();
                if (backendPrefs) {
                    PreferencesStore.cachedPrefs = backendPrefs;
                    PreferencesStore.apply(backendPrefs);
                    localStorage.setItem(PreferencesConfig.LOCAL_STORAGE_KEY, JSON.stringify(backendPrefs));
                    return backendPrefs;
                }
            }

            const raw = localStorage.getItem(PreferencesConfig.LOCAL_STORAGE_KEY);
            if (raw) {
                const prefs = JSON.parse(raw);
                PreferencesStore.cachedPrefs = prefs;
                PreferencesStore.apply(prefs);
                return prefs;
            }
            return null;
        } catch (e) {
            console.error('loadPreferences error', e);
            return null;
        }
    }

    /**
     * The browser remembers whose theme it holds. When that isn't the signed-in student (a new
     * browser, or another student on a shared computer), load their theme from Spring so it shows
     * on every page right away, not only after they open the dashboard.
     */
    static async syncOwner(uid, spring) {
        const previousOwner = localStorage.getItem('sitePreferencesOwner');
        if (previousOwner === uid) return;
        try {
            const response = await fetch(`${spring.baseUrl}/api/user/preferences`, spring.fetchOptions);
            if (!response.ok) return;
            const data = await response.json();
            const prefs = data?.id ? FormatConverter.toFrontend(data) : null;
            localStorage.setItem('sitePreferencesOwner', uid);
            if (prefs) {
                localStorage.setItem(PreferencesConfig.LOCAL_STORAGE_KEY, JSON.stringify(prefs));
                PreferencesStore.apply(prefs);
            } else if (previousOwner) {
                // Nothing saved on this account: drop the previous student's theme (a theme this
                // browser had before anyone's sign-in was synced is kept).
                localStorage.removeItem(PreferencesConfig.LOCAL_STORAGE_KEY);
                localStorage.removeItem('siteThemeDecor');
                window.SitePreferences?.resetPreferences();
            }
        } catch (error) {
            console.error('Theme sync error:', error);
        }
    }

    /** Save prefs to cache + localStorage + backend (if logged in) */
    static async set(prefs) {
        try {
            PreferencesStore.cachedPrefs = prefs;
            PreferencesStore.apply(prefs);
            FormManager.set(prefs);

            localStorage.removeItem('preferencesReset');
            localStorage.setItem(PreferencesConfig.LOCAL_STORAGE_KEY, JSON.stringify(prefs));

            if (PreferencesAPI.isLoggedIn) {
                const ok = await PreferencesAPI.set(prefs);
                if (!ok) StatusDisplay.set('Saved locally (backend unavailable)');
            }
        } catch (e) {
            console.error('savePreferences error', e);
            localStorage.setItem(PreferencesConfig.LOCAL_STORAGE_KEY, JSON.stringify(prefs));
        }
    }

    /** Load custom themes from cache or localStorage */
    static getThemes() {
        if (PreferencesStore.cachedPrefs?.customThemes) {
            return PreferencesStore.cachedPrefs.customThemes;
        }
        try {
            const raw = localStorage.getItem(PreferencesConfig.LOCAL_THEMES_KEY);
            return raw ? JSON.parse(raw) : {};
        } catch (_) { return {}; }
    }

    /** Save custom themes (embedded in the preferences object) */
    static async setThemes(themesObj) {
        try {
            const current = PreferencesStore.cachedPrefs
                || await PreferencesStore.get()
                || { ...PreferencesConfig.SITE_DEFAULT };
            current.customThemes = themesObj;
            // set() refills the form with the saved look; keep the student's unsaved edits instead.
            const draft = FormManager.get();
            await PreferencesStore.set(current);
            FormManager.set(draft);
            localStorage.setItem(PreferencesConfig.LOCAL_THEMES_KEY, JSON.stringify(themesObj));
        } catch (e) {
            console.error('saveThemes error', e);
            localStorage.setItem(PreferencesConfig.LOCAL_THEMES_KEY, JSON.stringify(themesObj));
        }
    }
}

// ============================================
// RESPONSIBILITY: Read / populate the HTML form
// ============================================
export class FormManager {
    /** Read every form input into a prefs object */
    static get() {
        return {
            bg: document.getElementById('pref-bg-color').value,
            text: document.getElementById('pref-text-color').value,
            font: document.getElementById('pref-font-family').value,
            size: Number(document.getElementById('pref-font-size').value),
            accent: document.getElementById('pref-accent-color').value,
            language: document.getElementById('pref-language').value,
            ttsVoice: document.getElementById('pref-tts-voice').value,
            ttsRate: Number(document.getElementById('pref-tts-rate').value),
            ttsPitch: Number(document.getElementById('pref-tts-pitch').value),
            ttsVolume: Number(document.getElementById('pref-tts-volume').value),
            selectionColor: document.getElementById('pref-selection-color').value,
            buttonStyle: document.getElementById('pref-button-style').value,
            customThemes: PreferencesStore.getThemes()
        };
    }

    /** Push a prefs object into every form input */
    static set(prefs) {
        if (!prefs) return;
        const d = PreferencesConfig.SITE_DEFAULT;
        document.getElementById('pref-bg-color').value = prefs.bg || d.bg;
        document.getElementById('pref-text-color').value = prefs.text || d.text;
        document.getElementById('pref-font-family').value = prefs.font || d.font;
        document.getElementById('pref-font-size').value = prefs.size || d.size;
        document.getElementById('font-size-label').textContent = prefs.size || d.size;
        document.getElementById('pref-accent-color').value = prefs.accent || d.accent;
        document.getElementById('pref-language').value = prefs.language || '';

        if (prefs.ttsVoice) document.getElementById('pref-tts-voice').value = prefs.ttsVoice;
        document.getElementById('pref-tts-rate').value = prefs.ttsRate || 1;
        document.getElementById('tts-rate-label').textContent = prefs.ttsRate || 1.0;
        document.getElementById('pref-tts-pitch').value = prefs.ttsPitch || 1;
        document.getElementById('tts-pitch-label').textContent = prefs.ttsPitch || 1.0;
        document.getElementById('pref-tts-volume').value = prefs.ttsVolume ?? 1;
        document.getElementById('tts-volume-label').textContent = Math.round((prefs.ttsVolume ?? 1) * 100);

        document.getElementById('pref-selection-color').value = prefs.selectionColor || prefs.accent || d.accent;
        // 'rounded' is what Default was saved as before the Rounded option existed.
        document.getElementById('pref-button-style').value = !prefs.buttonStyle || prefs.buttonStyle === 'rounded' ? 'default' : prefs.buttonStyle;
    }
}

// ============================================
// RESPONSIBILITY: Flash a status message
// ============================================
export class StatusDisplay {
    static set(msg) {
        const el = document.getElementById('preferences-status');
        if (!el) return;
        el.textContent = msg;
        setTimeout(() => { el.textContent = ''; }, 2500);
    }
}

// ============================================
// RESPONSIBILITY: Render preset & custom theme buttons
// ============================================
export class ThemeRenderer {
    /** Build preset theme buttons in #preset-themes */
    static setPresets() {
        const container = document.getElementById('preset-themes');
        if (!container) return;
        container.innerHTML = '';

        Object.keys(PreferencesConfig.PRESETS).forEach(name => {
            const p = PreferencesConfig.PRESETS[name];
            if (container.dataset.mode === 'fill') { container.appendChild(ThemeRenderer.swatch(name, p)); return; }
            const btn = document.createElement('button');
            btn.className = 'px-3 py-2 rounded bg-neutral-700 hover:bg-neutral-600 text-white text-sm flex items-center gap-2';
            btn.innerHTML = `<span class="w-3 h-3 rounded-full" style="background:${p.accent}"></span> ${name}`;
            btn.addEventListener('click', async () => {
                const currentLang = document.getElementById('pref-language')?.value || PreferencesStore.cachedPrefs?.language || '';
                const currentTTS = {
                    ttsVoice: PreferencesStore.cachedPrefs?.ttsVoice || '',
                    ttsRate: PreferencesStore.cachedPrefs?.ttsRate || 1.0,
                    ttsPitch: PreferencesStore.cachedPrefs?.ttsPitch || 1.0,
                    ttsVolume: PreferencesStore.cachedPrefs?.ttsVolume || 1.0
                };
                await PreferencesStore.set({
                    ...p,
                    language: currentLang,
                    ...currentTTS,
                    customThemes: PreferencesStore.getThemes()
                });
                StatusDisplay.set('Applied: ' + name + ' - Reloading...');
                setTimeout(() => TranslationHelper.cleanReload(), 200);
            });
            container.appendChild(btn);
        });
    }

    /** Build custom theme buttons in #custom-themes */
    static setCustom() {
        const container = document.getElementById('custom-themes');
        if (!container) return;
        container.innerHTML = '';

        const themes = PreferencesStore.getThemes();
        const keys = Object.keys(themes);
        if (!keys.length) {
            container.innerHTML = container.dataset.mode === 'fill'
                ? '<p class="ocs__text ocs__dashboard-fineprint">No saved themes yet. Make one below or with AI.</p>'
                : '<p class="text-neutral-500 text-sm">No custom themes yet</p>';
            return;
        }

        keys.forEach(name => {
            const theme = themes[name];
            if (container.dataset.mode === 'fill') { container.appendChild(ThemeRenderer.mineRow(name, theme)); return; }
            const wrap = document.createElement('div');
            wrap.className = 'flex gap-2';

            const btn = document.createElement('button');
            btn.className = 'flex-1 px-3 py-2 rounded bg-neutral-700 hover:bg-neutral-600 text-white text-sm text-left flex items-center gap-2';
            // Names can come from an AI theme, so they go in as text, never HTML.
            const dot = document.createElement('span');
            dot.className = 'w-3 h-3 rounded-full';
            dot.style.background = theme.accent || '#3b82f6';
            btn.append(dot, [theme.decor?.[0], name].filter(Boolean).join(' '));
            btn.addEventListener('click', async () => {
                const currentLang = document.getElementById('pref-language')?.value || PreferencesStore.cachedPrefs?.language || '';
                const currentTTS = {
                    ttsVoice: PreferencesStore.cachedPrefs?.ttsVoice || '',
                    ttsRate: PreferencesStore.cachedPrefs?.ttsRate || 1.0,
                    ttsPitch: PreferencesStore.cachedPrefs?.ttsPitch || 1.0,
                    ttsVolume: PreferencesStore.cachedPrefs?.ttsVolume || 1.0
                };
                window.SitePreferences?.setThemeDecor?.(theme); // this theme's wallpaper (or none) wins after the reload
                await PreferencesStore.set({
                    ...theme,
                    language: currentLang,
                    ...currentTTS,
                    customThemes: PreferencesStore.getThemes()
                });
                StatusDisplay.set('Applied: ' + name + ' - Reloading...');
                setTimeout(() => TranslationHelper.cleanReload(), 200);
            });

            const del = document.createElement('button');
            del.className = 'px-2 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-xs';
            del.textContent = 'X';
            del.title = 'Delete';
            del.addEventListener('click', async () => {
                const t = PreferencesStore.getThemes();
                if (t[name]) delete t[name];
                await PreferencesStore.setThemes(t);
                ThemeRenderer.setCustom();
                StatusDisplay.set('Deleted: ' + name);
            });

            wrap.appendChild(btn);
            wrap.appendChild(del);
            container.appendChild(wrap);
        });
    }

    /** The theme fill() last put into the form, so saving it as a custom theme keeps its emoji */
    static filled = null;

    /** Fill-mode (dashboard v2): put a theme into the form so the student can preview and
     *  fine-tune it; nothing is saved until Save. preferences-layout.js listens for prefs:filled. */
    static fill(name, theme) {
        ThemeRenderer.filled = theme;
        // A saved theme also holds the language and voice it was saved with; only its look applies.
        const { language, ttsVoice, ttsRate, ttsPitch, ttsVolume, customThemes, ...look } = theme;
        FormManager.set({ ...FormManager.get(), selectionColor: theme.accent, ...look });
        window.SitePreferences?.setThemeDecor?.(theme);
        document.dispatchEvent(new CustomEvent('prefs:filled', { detail: { name } }));
    }

    /** Fill-mode preset card: a sample in the theme's colors, then its name */
    static swatch(name, theme) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ocs__prefs-swatch';
        btn.dataset.theme = name;
        btn.setAttribute('aria-pressed', 'false');
        const sample = document.createElement('span');
        sample.className = 'ocs__prefs-swatch-sample';
        sample.style.setProperty('background-color', theme.bg, 'important');
        sample.style.setProperty('color', theme.text, 'important');
        sample.style.setProperty('font-family', theme.font, 'important');
        const bar = document.createElement('span');
        bar.className = 'ocs__prefs-swatch-bar';
        bar.style.setProperty('background-color', theme.accent, 'important');
        sample.append('Aa', bar);
        const label = document.createElement('span');
        label.className = 'ocs__prefs-swatch-name';
        label.textContent = name;
        btn.append(sample, label);
        btn.addEventListener('click', () => ThemeRenderer.fill(name, theme));
        return btn;
    }

    /** Fill-mode saved theme row: swatch, name (as text), Use and Delete */
    static mineRow(name, theme) {
        const row = document.createElement('div');
        row.className = 'ocs__prefs-mine-row';
        const dot = document.createElement('span');
        dot.className = 'ocs__prefs-mine-dot';
        dot.style.setProperty('background', `linear-gradient(135deg, ${theme.bg} 60%, ${theme.accent || '#3b82f6'} 60%)`, 'important');
        const label = document.createElement('span');
        label.className = 'ocs__prefs-grow';
        label.textContent = [theme.decor?.[0], name].filter(Boolean).join(' ');
        const use = document.createElement('button');
        use.type = 'button';
        use.className = 'ocs__btn small';
        use.textContent = 'Use';
        use.addEventListener('click', () => ThemeRenderer.fill(name, theme));
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'ocs__btn small alert-red';
        del.textContent = 'Delete';
        del.setAttribute('aria-label', 'Delete ' + name);
        del.addEventListener('click', async () => {
            const t = PreferencesStore.getThemes();
            if (t[name]) delete t[name];
            await PreferencesStore.setThemes(t);
            ThemeRenderer.setCustom();
            StatusDisplay.set('Deleted: ' + name);
        });
        row.append(dot, label, use, del);
        return row;
    }

    /** Save current form values as a named custom theme */
    static async set(name) {
        if (!name) { StatusDisplay.set('Enter a theme name'); return; }
        const themes = PreferencesStore.getThemes();
        if (Object.keys(themes).length >= PreferencesConfig.MAX_CUSTOM && !themes[name]) {
            StatusDisplay.set('Max themes reached');
            return;
        }
        // Leave out the theme list itself: a theme that contains its own list can't be saved as JSON.
        const { customThemes, ...theme } = FormManager.get();
        // A filled theme's emoji wallpaper stays with it while its colors are unchanged.
        const filled = ThemeRenderer.filled;
        const same = key => (filled?.[key] || '').toLowerCase() === theme[key].toLowerCase();
        if (filled?.decor && same('bg') && same('text') && same('accent')) theme.decor = filled.decor;
        themes[name] = theme;
        await PreferencesStore.setThemes(themes);
        ThemeRenderer.setCustom();
        StatusDisplay.set('Saved: ' + name);
        document.getElementById('new-theme-name').value = '';
    }
}

// ============================================
// RESPONSIBILITY: TTS voices & test button
// ============================================
export class TTSPanel {
    /** Populate the voice <select> with available browser voices */
    static set() {
        const select = document.getElementById('pref-tts-voice');
        if (!select) return;

        const voices = speechSynthesis.getVoices();
        select.innerHTML = '';

        if (voices.length === 0) {
            select.innerHTML = '<option value="">No voices available</option>';
            return;
        }

        const defaultOpt = document.createElement('option');
        defaultOpt.value = '';
        defaultOpt.textContent = 'Default Voice';
        select.appendChild(defaultOpt);

        const voicesByLang = {};
        voices.forEach(v => {
            const lang = v.lang.split('-')[0];
            if (!voicesByLang[lang]) voicesByLang[lang] = [];
            voicesByLang[lang].push(v);
        });

        Object.keys(voicesByLang)
            .sort((a, b) => { if (a === 'en') return -1; if (b === 'en') return 1; return a.localeCompare(b); })
            .forEach(lang => {
                const group = document.createElement('optgroup');
                group.label = lang.toUpperCase();
                voicesByLang[lang].forEach(voice => {
                    const opt = document.createElement('option');
                    opt.value = voice.name;
                    opt.textContent = `${voice.name} (${voice.lang})`;
                    group.appendChild(opt);
                });
                select.appendChild(group);
            });

        if (PreferencesStore.cachedPrefs?.ttsVoice) {
            select.value = PreferencesStore.cachedPrefs.ttsVoice;
        }
    }

    /** Speak the test-text input using current form TTS settings */
    static test() {
        if (!('speechSynthesis' in window)) {
            StatusDisplay.set('Text-to-speech not supported');
            return;
        }
        speechSynthesis.cancel();

        const text = document.getElementById('tts-test-text').value || 'Hello, this is a test.';
        const utterance = new SpeechSynthesisUtterance(text);

        const voiceName = document.getElementById('pref-tts-voice').value;
        if (voiceName) {
            const voice = speechSynthesis.getVoices().find(v => v.name === voiceName);
            if (voice) utterance.voice = voice;
        }

        utterance.rate = Number(document.getElementById('pref-tts-rate').value) || 1;
        utterance.pitch = Number(document.getElementById('pref-tts-pitch').value) || 1;
        utterance.volume = Number(document.getElementById('pref-tts-volume').value) || 1;

        speechSynthesis.speak(utterance);
    }
}

// ============================================
// RESPONSIBILITY: Head calibration persistence + mapping
// ============================================
/** Manages the calibration coordinates for the nod-based cursor to map head movements to screen coordinates. */
export class NodCursorCalibrationManager {
    static STORAGE_KEY = 'headTrackingCalibration';
    static data = NodCursorCalibrationManager._defaultCalibration();
    static refs = {
        status: null
    };

    /** Executes the static _defaultCalibration() { functionality for this class. */
    static _defaultCalibration() {
        return {
            centerX: 0.5,
            centerY: 0.5,
            leftX: 0.3,
            rightX: 0.7,
            upY: 0.3,
            downY: 0.7,
            calibrated: false
        };
    }

    /** Executes the static _sanitize(data) { functionality for this class. */
    static _sanitize(data) {
        const d = NodCursorCalibrationManager._defaultCalibration();
        const num = (v, fallback) => {
            const n = Number(v);
            if (!Number.isFinite(n)) return fallback;
            return Math.max(0, Math.min(1, n));
        };
        return {
            centerX: num(data?.centerX, d.centerX),
            centerY: num(data?.centerY, d.centerY),
            leftX: num(data?.leftX, d.leftX),
            rightX: num(data?.rightX, d.rightX),
            upY: num(data?.upY, d.upY),
            downY: num(data?.downY, d.downY),
            calibrated: !!data?.calibrated
        };
    }

    /** Executes the static _normalizeUserId(value) { functionality for this class. */
    static _normalizeUserId(value) {
        if (value === null || value === undefined) return null;
        const normalized = String(value).trim();
        return normalized ? normalized : null;
    }

    /** Executes the static init(statusRef) { functionality for this class. */
    static init(statusRef) {
        NodCursorCalibrationManager.refs.status = statusRef || null;
        NodCursorCalibrationManager.loadLocal();
    }

    /** Executes the static setStatus(message, isError = false) { functionality for this class. */
    static setStatus(message, isError = false) {
        if (!NodCursorCalibrationManager.refs.status) return;
        NodCursorCalibrationManager.refs.status.textContent = message;
        NodCursorCalibrationManager.refs.status.style.color = isError ? '#f87171' : '';
    }

    /** Executes the static loadLocal() { functionality for this class. */
    static loadLocal() {
        try {
            const raw = localStorage.getItem(NodCursorCalibrationManager.STORAGE_KEY);
            if (!raw) {
                NodCursorCalibrationManager.data = NodCursorCalibrationManager._defaultCalibration();
                return NodCursorCalibrationManager.data;
            }
            NodCursorCalibrationManager.data = NodCursorCalibrationManager._sanitize(JSON.parse(raw));
            return NodCursorCalibrationManager.data;
        } catch (e) {
            console.error('head calibration load local error', e);
            NodCursorCalibrationManager.data = NodCursorCalibrationManager._defaultCalibration();
            return NodCursorCalibrationManager.data;
        }
    }

    /** Executes the static saveLocal() { functionality for this class. */
    static saveLocal() {
        try {
            localStorage.setItem(NodCursorCalibrationManager.STORAGE_KEY, JSON.stringify(NodCursorCalibrationManager.data));
        } catch (e) {
            console.error('head calibration save local error', e);
        }
    }

    /** Executes the static capture(point, rawX, rawY) { functionality for this class. */
    static capture(point, rawX, rawY) {
        if (!Number.isFinite(rawX) || !Number.isFinite(rawY)) {
            NodCursorCalibrationManager.setStatus('No face landmark found. Keep your face in frame and try again.', true);
            return false;
        }

        if (point === 'center') {
            NodCursorCalibrationManager.data.centerX = rawX;
            NodCursorCalibrationManager.data.centerY = rawY;
        } else if (point === 'left') {
            NodCursorCalibrationManager.data.leftX = rawX;
        } else if (point === 'right') {
            NodCursorCalibrationManager.data.rightX = rawX;
        } else if (point === 'up') {
            NodCursorCalibrationManager.data.upY = rawY;
        } else if (point === 'down') {
            NodCursorCalibrationManager.data.downY = rawY;
        }

        const complete = [
            NodCursorCalibrationManager.data.leftX,
            NodCursorCalibrationManager.data.rightX,
            NodCursorCalibrationManager.data.upY,
            NodCursorCalibrationManager.data.downY
        ].every(Number.isFinite);
        NodCursorCalibrationManager.data.calibrated = !!complete;
        NodCursorCalibrationManager.saveLocal();
        NodCursorCalibrationManager.setStatus(`Captured ${point}.`);
        return true;
    }

    /** Executes the static reset() { functionality for this class. */
    static reset() {
        NodCursorCalibrationManager.data = NodCursorCalibrationManager._defaultCalibration();
        NodCursorCalibrationManager.saveLocal();
        NodCursorCalibrationManager.setStatus('Calibration reset to defaults.');
    }

    /** Executes the static mapRawToViewport(rawX, rawY) { functionality for this class. */
    static mapRawToViewport(rawX, rawY) {
        const x = Math.max(0, Math.min(1, rawX));
        const y = Math.max(0, Math.min(1, rawY));
        const c = NodCursorCalibrationManager.data;

        if (!c?.calibrated) {
            return { x, y };
        }

        const normalize = (value, min, max) => {
            if (!Number.isFinite(min) || !Number.isFinite(max) || Math.abs(max - min) < 0.001) {
                return 0.5;
            }
            return (value - min) / (max - min);
        };

        const nx = normalize(x, c.leftX, c.rightX);
        const ny = normalize(y, c.upY, c.downY);
        return {
            x: Math.max(0, Math.min(1, nx)),
            y: Math.max(0, Math.min(1, ny))
        };
    }

    static async _getCurrentUserId() {
        if (!PreferencesAPI.usesSpring || !PreferencesAPI.javaURI || !PreferencesAPI.fetchOptions) return null;
        const res = await fetch(`${PreferencesAPI.javaURI}/api/person/get`, PreferencesAPI.fetchOptions);
        if (!res.ok) return null;
        const person = await res.json();
        return NodCursorCalibrationManager._normalizeUserId(
            person?.id || person?.uid || person?.username || person?.name || null
        );
    }

    static async saveToBackend() {
        try {
            const userId = NodCursorCalibrationManager._normalizeUserId(await NodCursorCalibrationManager._getCurrentUserId());
            if (!userId) {
                NodCursorCalibrationManager.setStatus('You must be logged in to save calibration to backend.', true);
                return false;
            }

            const payload = {
                userId,
                body: `${userId}-calibration`,
                metadata: NodCursorCalibrationManager._sanitize(NodCursorCalibrationManager.data)
            };

            const res = await fetch(`${PreferencesAPI.javaURI}/api/content/HEAD_CALIBRATION`, {
                ...PreferencesAPI.fetchOptions,
                method: 'POST',
                body: JSON.stringify(payload)
            });

            if (!res.ok) {
                NodCursorCalibrationManager.setStatus(`Failed to save calibration (${res.status}).`, true);
                return false;
            }

            NodCursorCalibrationManager.setStatus('Calibration saved to backend.');
            return true;
        } catch (e) {
            console.error('save calibration backend error', e);
            NodCursorCalibrationManager.setStatus('Could not save calibration (network/server error).', true);
            return false;
        }
    }

    static async loadFromBackend() {
        try {
            const userId = NodCursorCalibrationManager._normalizeUserId(await NodCursorCalibrationManager._getCurrentUserId());
            if (!userId) {
                NodCursorCalibrationManager.setStatus('You must be logged in to load calibration.', true);
                return false;
            }

            const res = await fetch(`${PreferencesAPI.javaURI}/api/content/HEAD_CALIBRATION`, PreferencesAPI.fetchOptions);
            if (!res.ok) {
                NodCursorCalibrationManager.setStatus(`Failed to load calibration list (${res.status}).`, true);
                return false;
            }

            const allRows = await res.json();
            const expectedBody = `${userId}-calibration`;
            const matches = Array.isArray(allRows)
                ? allRows.filter(row => {
                    const rowUserId = NodCursorCalibrationManager._normalizeUserId(row?.userId);
                    const rowBody = NodCursorCalibrationManager._normalizeUserId(row?.body);
                    return rowUserId === userId || rowBody === expectedBody;
                })
                : [];

            if (!matches.length) {
                NodCursorCalibrationManager.setStatus(`No saved calibration found for ${userId}.`, true);
                return false;
            }

            const picked = matches.reduce((best, row) => {
                if (!best) return row;
                return Number(row?.id || 0) > Number(best?.id || 0) ? row : best;
            }, null);

            NodCursorCalibrationManager.data = NodCursorCalibrationManager._sanitize(picked?.metadata || {});
            NodCursorCalibrationManager.data.calibrated = true;
            NodCursorCalibrationManager.saveLocal();
            NodCursorCalibrationManager.setStatus(`Loaded calibration for ${userId}.`);
            return true;
        } catch (e) {
            console.error('load calibration backend error', e);
            NodCursorCalibrationManager.setStatus('Could not load calibration (network/server error).', true);
            return false;
        }
    }
}

// ============================================
// RESPONSIBILITY: Camera-based head tracking cursor
// ============================================
/** Provides the main controller logic to start, stop, and process the webcam feed for the nod-based cursor. */
export class NodCursorController {
    static STORAGE_KEY = 'headTrackingPreferences';
    static BLINK_EAR_THRESHOLD = 0.15;
    static BLINK_COOLDOWN_MS = 550;
    static state = {
        enabled: false,
        sensitivity: 0.45
    };
    static refs = {
        toggle: null,
        toggleTrack: null,
        toggleDot: null,
        sensitivity: null,
        sensitivityLabel: null,
        status: null,
        calibrationStatus: null,
        captureCenterBtn: null,
        captureLeftBtn: null,
        captureRightBtn: null,
        captureUpBtn: null,
        captureDownBtn: null,
        saveCalibrationBtn: null,
        loadCalibrationBtn: null,
        resetCalibrationBtn: null
    };

    static stream = null;
    static video = null;
    static cursorEl = null;
    static rafId = null;
    static faceLandmarker = null;
    static visionModule = null;
    static lastPoint = null;
    static lastRawPoint = null;
    static blinkState = {
        isClosed: false,
        lastClickAt: 0
    };

    /** Executes the static init() { functionality for this class. */
    static init() {
        NodCursorController.refs.toggle = document.getElementById('pref-head-tracking-enabled');
        NodCursorController.refs.toggleTrack = document.getElementById('head-tracking-toggle-track');
        NodCursorController.refs.toggleDot = document.getElementById('head-tracking-toggle-dot');
        NodCursorController.refs.sensitivity = document.getElementById('pref-head-tracking-sensitivity');
        NodCursorController.refs.sensitivityLabel = document.getElementById('head-tracking-sensitivity-label');
        NodCursorController.refs.status = document.getElementById('head-tracking-status');
        NodCursorController.refs.calibrationStatus = document.getElementById('head-calibration-status');
        NodCursorController.refs.captureCenterBtn = document.getElementById('head-calibrate-center');
        NodCursorController.refs.captureLeftBtn = document.getElementById('head-calibrate-left');
        NodCursorController.refs.captureRightBtn = document.getElementById('head-calibrate-right');
        NodCursorController.refs.captureUpBtn = document.getElementById('head-calibrate-up');
        NodCursorController.refs.captureDownBtn = document.getElementById('head-calibrate-down');
        NodCursorController.refs.saveCalibrationBtn = document.getElementById('head-calibration-save');
        NodCursorController.refs.loadCalibrationBtn = document.getElementById('head-calibration-load');
        NodCursorController.refs.resetCalibrationBtn = document.getElementById('head-calibration-reset');

        // Save and Load Calibration go through Spring. A Flask-only site keeps the calibration in
        // this browser (every capture is saved there), so it leaves those two buttons out.
        if (!PreferencesAPI.usesSpring) {
            NodCursorController.refs.saveCalibrationBtn?.remove();
            NodCursorController.refs.loadCalibrationBtn?.remove();
            NodCursorController.refs.saveCalibrationBtn = null;
            NodCursorController.refs.loadCalibrationBtn = null;
        }

        if (!NodCursorController.refs.toggle || !NodCursorController.refs.status) return;

        NodCursorController._loadState();
        NodCursorCalibrationManager.init(NodCursorController.refs.calibrationStatus);
        NodCursorController._createCursor();

        NodCursorController.refs.toggle.checked = !!NodCursorController.state.enabled;
        NodCursorController._syncToggleVisual();
        if (NodCursorController.refs.sensitivity) {
            NodCursorController.refs.sensitivity.value = String(NodCursorController.state.sensitivity);
        }
        NodCursorController._updateSensitivityLabel();

        NodCursorController.refs.toggle.addEventListener('change', async (e) => {
            await NodCursorController.setEnabled(!!e.target.checked);
        });

        if (NodCursorController.refs.sensitivity) {
            NodCursorController.refs.sensitivity.addEventListener('input', () => {
                const raw = Number(NodCursorController.refs.sensitivity.value);
                NodCursorController.state.sensitivity = Number.isFinite(raw) ? raw : 0.45;
                NodCursorController._updateSensitivityLabel();
                NodCursorController._saveState();
            });
        }

        const capture = point => {
            if (!NodCursorController.lastRawPoint) {
                NodCursorCalibrationManager.setStatus('Start head tracking and keep your face visible before capturing.', true);
                return;
            }
            NodCursorCalibrationManager.capture(point, NodCursorController.lastRawPoint.x, NodCursorController.lastRawPoint.y);
        };

        NodCursorController.refs.captureCenterBtn?.addEventListener('click', () => capture('center'));
        NodCursorController.refs.captureLeftBtn?.addEventListener('click', () => capture('left'));
        NodCursorController.refs.captureRightBtn?.addEventListener('click', () => capture('right'));
        NodCursorController.refs.captureUpBtn?.addEventListener('click', () => capture('up'));
        NodCursorController.refs.captureDownBtn?.addEventListener('click', () => capture('down'));
        NodCursorController.refs.saveCalibrationBtn?.addEventListener('click', () => NodCursorCalibrationManager.saveToBackend());
        NodCursorController.refs.loadCalibrationBtn?.addEventListener('click', () => NodCursorCalibrationManager.loadFromBackend());
        NodCursorController.refs.resetCalibrationBtn?.addEventListener('click', () => NodCursorCalibrationManager.reset());

        if (NodCursorController.state.enabled) {
            NodCursorController.setEnabled(true);
        } else {
            NodCursorController._setStatus('Head tracking is off.');
        }

        window.addEventListener('beforeunload', () => {
            NodCursorController._stopTracking();
        });
    }

    static async setEnabled(enabled) {
        NodCursorController.state.enabled = !!enabled;
        NodCursorController._saveState();

        if (NodCursorController.refs.toggle) {
            NodCursorController.refs.toggle.checked = NodCursorController.state.enabled;
        }
        NodCursorController._syncToggleVisual();

        if (!NodCursorController.state.enabled) {
            NodCursorController._stopTracking();
            NodCursorController._setStatus('Head tracking disabled.');
            return;
        }

        await NodCursorController._startTracking();
    }

    /** Executes the static _loadState() { functionality for this class. */
    static _loadState() {
        try {
            const raw = localStorage.getItem(NodCursorController.STORAGE_KEY);
            if (!raw) return;
            const parsed = JSON.parse(raw);
            NodCursorController.state.enabled = !!parsed.enabled;
            const incomingSensitivity = Number(parsed.sensitivity);
            if (Number.isFinite(incomingSensitivity)) {
                NodCursorController.state.sensitivity = Math.min(0.9, Math.max(0.1, incomingSensitivity));
            }
        } catch (e) {
            console.error('head tracking load state error', e);
        }
    }

    /** Executes the static _saveState() { functionality for this class. */
    static _saveState() {
        try {
            localStorage.setItem(NodCursorController.STORAGE_KEY, JSON.stringify(NodCursorController.state));
        } catch (e) {
            console.error('head tracking save state error', e);
        }
    }

    /** Executes the static _updateSensitivityLabel() { functionality for this class. */
    static _updateSensitivityLabel() {
        if (!NodCursorController.refs.sensitivityLabel) return;
        NodCursorController.refs.sensitivityLabel.textContent = NodCursorController.state.sensitivity.toFixed(2);
    }

    /** Executes the static _setStatus(message, isError = false) { functionality for this class. */
    static _setStatus(message, isError = false) {
        if (!NodCursorController.refs.status) return;
        NodCursorController.refs.status.textContent = message;
        NodCursorController.refs.status.style.color = isError ? '#f87171' : '';
    }

    /** Executes the static _syncToggleVisual() { functionality for this class. */
    static _syncToggleVisual() {
        const { toggleTrack, toggleDot } = NodCursorController.refs;
        if (!toggleTrack || !toggleDot) return;

        const enabled = !!NodCursorController.state.enabled;
        toggleTrack.classList.toggle('bg-cyan-500', enabled);
        toggleTrack.classList.toggle('bg-neutral-600', !enabled);
        toggleDot.style.transform = enabled ? 'translateX(20px)' : 'translateX(0px)';
    }

    /** Executes the static _createCursor() { functionality for this class. */
    static _createCursor() {
        if (NodCursorController.cursorEl) return;
        const el = document.createElement('div');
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
        NodCursorController.cursorEl = el;
    }

    /** Executes the static _showCursor(x, y) { functionality for this class. */
    static _showCursor(x, y) {
        if (!NodCursorController.cursorEl) return;
        NodCursorController.cursorEl.style.transform = `translate(${Math.round(x - 9)}px, ${Math.round(y - 9)}px)`;
    }

    /** Executes the static _hideCursor() { functionality for this class. */
    static _hideCursor() {
        if (!NodCursorController.cursorEl) return;
        NodCursorController.cursorEl.style.transform = 'translate(-9999px, -9999px)';
    }

    /** Executes the static _eyeAspectRatio(landmarks, topIndex, bottomIndex, leftIndex, rightIndex) { functionality for this class. */
    static _eyeAspectRatio(landmarks, topIndex, bottomIndex, leftIndex, rightIndex) {
        const top = landmarks?.[topIndex];
        const bottom = landmarks?.[bottomIndex];
        const left = landmarks?.[leftIndex];
        const right = landmarks?.[rightIndex];
        if (!top || !bottom || !left || !right) return null;

        const vertical = Math.abs(top.y - bottom.y);
        const horizontal = Math.abs(left.x - right.x);
        if (horizontal < 0.0001) return null;
        return vertical / horizontal;
    }

    /** Executes the static _dispatchBlinkClick(x, y) { functionality for this class. */
    static _dispatchBlinkClick(x, y) {
        const target = document.elementFromPoint(x, y);
        if (!target) return;

        const pointerDown = new PointerEvent('pointerdown', {
            bubbles: true,
            cancelable: true,
            clientX: x,
            clientY: y,
            button: 0,
            pointerType: 'mouse'
        });
        const pointerUp = new PointerEvent('pointerup', {
            bubbles: true,
            cancelable: true,
            clientX: x,
            clientY: y,
            button: 0,
            pointerType: 'mouse'
        });

        const mouseDown = new MouseEvent('mousedown', {
            bubbles: true,
            cancelable: true,
            view: window,
            clientX: x,
            clientY: y,
            button: 0
        });
        const mouseUp = new MouseEvent('mouseup', {
            bubbles: true,
            cancelable: true,
            view: window,
            clientX: x,
            clientY: y,
            button: 0
        });
        const click = new MouseEvent('click', {
            bubbles: true,
            cancelable: true,
            view: window,
            clientX: x,
            clientY: y,
            button: 0
        });

        target.dispatchEvent(pointerDown);
        target.dispatchEvent(mouseDown);
        target.dispatchEvent(pointerUp);
        target.dispatchEvent(mouseUp);
        target.dispatchEvent(click);
    }

    /** Executes the static _handleBlinkClick(landmarks, x, y) { functionality for this class. */
    static _handleBlinkClick(landmarks, x, y) {
        const leftEar = NodCursorController._eyeAspectRatio(landmarks, 159, 145, 33, 133);
        const rightEar = NodCursorController._eyeAspectRatio(landmarks, 386, 374, 362, 263);
        if (!Number.isFinite(leftEar) || !Number.isFinite(rightEar)) {
            NodCursorController.blinkState.isClosed = false;
            return;
        }

        const avgEar = (leftEar + rightEar) / 2;
        const isClosedNow = avgEar < NodCursorController.BLINK_EAR_THRESHOLD;
        const now = performance.now();
        const canClick = now - NodCursorController.blinkState.lastClickAt > NodCursorController.BLINK_COOLDOWN_MS;

        if (isClosedNow && !NodCursorController.blinkState.isClosed && canClick) {
            NodCursorController._dispatchBlinkClick(x, y);
            NodCursorController.blinkState.lastClickAt = now;
        }

        NodCursorController.blinkState.isClosed = isClosedNow;
    }

    static async _startTracking() {
        if (!navigator.mediaDevices?.getUserMedia) {
            NodCursorController._setStatus('Camera API is not available in this browser.', true);
            NodCursorController.state.enabled = false;
            NodCursorController._saveState();
            if (NodCursorController.refs.toggle) NodCursorController.refs.toggle.checked = false;
            NodCursorController._syncToggleVisual();
            return;
        }

        NodCursorController._setStatus('Requesting camera access...');

        try {
            if (!NodCursorController.visionModule) {
                NodCursorController.visionModule = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm');
            }

            if (!NodCursorController.faceLandmarker) {
                const fileset = await NodCursorController.visionModule.FilesetResolver.forVisionTasks(
                    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
                );
                NodCursorController.faceLandmarker = await NodCursorController.visionModule.FaceLandmarker.createFromOptions(fileset, {
                    baseOptions: {
                        modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'
                    },
                    runningMode: 'VIDEO',
                    numFaces: 1
                });
            }

            NodCursorController.stream = await navigator.mediaDevices.getUserMedia({
                video: {
                    width: { ideal: 640 },
                    height: { ideal: 480 },
                    facingMode: 'user'
                },
                audio: false
            });

            if (!NodCursorController.video) {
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
                NodCursorController.video = v;
            }

            NodCursorController.video.srcObject = NodCursorController.stream;
            await NodCursorController.video.play();

            NodCursorController.lastPoint = null;
            NodCursorController._runLoop();
            NodCursorController._setStatus('Head tracking active. Move your head to steer the cursor.');
        } catch (e) {
            console.error('head tracking start error', e);
            NodCursorController._setStatus('Could not start head tracking. Check camera permission.', true);
            NodCursorController.state.enabled = false;
            NodCursorController._saveState();
            if (NodCursorController.refs.toggle) NodCursorController.refs.toggle.checked = false;
            NodCursorController._syncToggleVisual();
            NodCursorController._stopTracking();
        }
    }

    /** Executes the static _runLoop() { functionality for this class. */
    static _runLoop() {
        if (!NodCursorController.state.enabled || !NodCursorController.faceLandmarker || !NodCursorController.video) {
            return;
        }

        const tick = () => {
            if (!NodCursorController.state.enabled || !NodCursorController.faceLandmarker || !NodCursorController.video) {
                return;
            }

            if (NodCursorController.video.readyState >= 2) {
                const result = NodCursorController.faceLandmarker.detectForVideo(NodCursorController.video, performance.now());
                const landmarks = result?.faceLandmarks?.[0];
                const nose = landmarks?.[1];

                if (nose) {
                    const rawX = 1 - nose.x;
                    const rawY = nose.y;
                    NodCursorController.lastRawPoint = { x: rawX, y: rawY };

                    const mapped = NodCursorCalibrationManager.mapRawToViewport(rawX, rawY);
                    const targetX = mapped.x * window.innerWidth;
                    const targetY = mapped.y * window.innerHeight;

                    const alpha = Math.min(0.9, Math.max(0.1, NodCursorController.state.sensitivity));
                    if (!NodCursorController.lastPoint) {
                        NodCursorController.lastPoint = { x: targetX, y: targetY };
                    } else {
                        NodCursorController.lastPoint.x += (targetX - NodCursorController.lastPoint.x) * alpha;
                        NodCursorController.lastPoint.y += (targetY - NodCursorController.lastPoint.y) * alpha;
                    }

                    const x = Math.max(0, Math.min(window.innerWidth - 1, NodCursorController.lastPoint.x));
                    const y = Math.max(0, Math.min(window.innerHeight - 1, NodCursorController.lastPoint.y));

                    NodCursorController._showCursor(x, y);

                    const moveEvent = new MouseEvent('mousemove', {
                        bubbles: true,
                        cancelable: true,
                        view: window,
                        clientX: x,
                        clientY: y
                    });
                    window.dispatchEvent(moveEvent);
                    const target = document.elementFromPoint(x, y);
                    if (target) target.dispatchEvent(moveEvent);

                    NodCursorController._handleBlinkClick(landmarks, x, y);
                }
            }

            NodCursorController.rafId = requestAnimationFrame(tick);
        };

        NodCursorController.rafId = requestAnimationFrame(tick);
    }

    /** Executes the static _stopTracking() { functionality for this class. */
    static _stopTracking() {
        if (NodCursorController.rafId) {
            cancelAnimationFrame(NodCursorController.rafId);
            NodCursorController.rafId = null;
        }

        if (NodCursorController.stream) {
            NodCursorController.stream.getTracks().forEach(t => t.stop());
            NodCursorController.stream = null;
        }

        if (NodCursorController.video) {
            NodCursorController.video.pause();
            NodCursorController.video.srcObject = null;
        }

        NodCursorController.lastPoint = null;
        NodCursorController.lastRawPoint = null;
        NodCursorController.blinkState.isClosed = false;
        NodCursorController._hideCursor();
    }
}

// ============================================
// RESPONSIBILITY: Cookie cleanup & clean reload
// ============================================
export class TranslationHelper {
    /** Wipe every googtrans cookie variant & remove GT DOM elements */
    static clearCookies() {
        const domain = window.location.hostname;
        document.cookie = 'googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
        document.cookie = `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=${domain}`;
        document.cookie = `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=.${domain}`;
        document.cookie = 'googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=.localhost';
        document.cookie = 'googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC;';
        document.cookie = 'googtrans=/en/en; path=/;';
        document.cookie = `googtrans=/en/en; path=/; domain=${domain}`;
        document.cookie = `googtrans=/en/en; path=/; domain=.${domain}`;

        const gtFrame = document.querySelector('.goog-te-banner-frame');
        if (gtFrame) gtFrame.remove();
        const gtMenu = document.querySelector('.goog-te-menu-frame');
        if (gtMenu) gtMenu.remove();

        document.body.style.top = '';
        document.body.classList.remove('translated-ltr', 'translated-rtl');
    }

    /** Clear cookies then navigate to a clean URL */
    static cleanReload() {
        TranslationHelper.clearCookies();
        window.location.href = window.location.href.split('#')[0];
    }
}

// ============================================
// RESPONSIBILITY: Save a specific section of prefs
// ============================================
export class SectionSaver {
    /** Merge a section's form values into the current prefs and save */
    static async set(section) {
        const current = PreferencesStore.cachedPrefs
            || await PreferencesStore.get()
            || { ...PreferencesConfig.SITE_DEFAULT };
        const form = FormManager.get();

        if (section === 'text') {
            current.font = form.font;
            current.size = form.size;
            current.text = form.text;
        } else if (section === 'colors') {
            current.bg = form.bg;
            current.accent = form.accent;
            current.selectionColor = form.selectionColor;
            current.buttonStyle = form.buttonStyle;
        } else if (section === 'tts') {
            current.ttsVoice = form.ttsVoice;
            current.ttsRate = form.ttsRate;
            current.ttsPitch = form.ttsPitch;
            current.ttsVolume = form.ttsVolume;
        }

        current.customThemes = PreferencesStore.getThemes();
        await PreferencesStore.set(current);
        StatusDisplay.set('Saved ' + section);
    }
}

// ============================================
// ORCHESTRATOR: Wires everything, attaches events
// ============================================
export class PreferencesController {
    /** Main initialisation — called on DOMContentLoaded */
    static async init() {
        // Step 1: Load & apply saved preferences
        let saved = null;
        try {
            saved = await PreferencesStore.get();
        } catch (e) {
            console.error('Error loading preferences during init', e);
        }

        // Step 2: Render theme buttons (must run even if prefs load fails)
        ThemeRenderer.setPresets();
        ThemeRenderer.setCustom();

        // Step 3: Initialise TTS voice list
        if ('speechSynthesis' in window) {
            TTSPanel.set();
            speechSynthesis.onvoiceschanged = TTSPanel.set;
        }

        // Step 4: Set form values from saved prefs (or defaults)
        FormManager.set(saved || PreferencesConfig.SITE_DEFAULT);
        document.dispatchEvent(new CustomEvent('prefs:loaded'));

        // Step 4.5: Initialise camera-driven head-tracking cursor controls
        NodCursorController.init();

        // Step 5: Login status hint
        if (PreferencesAPI.isLoggedIn) {
            StatusDisplay.set(saved ? 'Preferences synced from your account' : 'No saved preferences found - using defaults');
        }

        // Step 6: Wire up all event listeners
        PreferencesController._bindSliderLabels();
        PreferencesController._bindButtons();
    }

    // --- Private helper: slider label updates ---
    static _bindSliderLabels() {
        document.getElementById('pref-font-size').addEventListener('input', e => {
            document.getElementById('font-size-label').textContent = e.target.value;
        });
        document.getElementById('pref-tts-rate').addEventListener('input', e => {
            document.getElementById('tts-rate-label').textContent = e.target.value;
        });
        document.getElementById('pref-tts-pitch').addEventListener('input', e => {
            document.getElementById('tts-pitch-label').textContent = e.target.value;
        });
        document.getElementById('pref-tts-volume').addEventListener('input', e => {
            document.getElementById('tts-volume-label').textContent = Math.round(e.target.value * 100);
        });
    }

    // --- Private helper: button click handlers ---
    static _bindButtons() {
        // TTS test
        document.getElementById('tts-test-btn').addEventListener('click', TTSPanel.test);

        // Section save buttons
        document.querySelectorAll('.save-section-btn').forEach(btn => {
            btn.addEventListener('click', async function () {
                await SectionSaver.set(this.dataset.section);
                StatusDisplay.set('Saved! Reloading...');
                setTimeout(() => TranslationHelper.cleanReload(), 200);
            });
        });

        // Save All
        document.getElementById('save-preferences').addEventListener('click', async () => {
            await PreferencesStore.set(FormManager.get());
            StatusDisplay.set('Preferences saved! Reloading...');
            setTimeout(() => TranslationHelper.cleanReload(), 200);
        });

        // Reset
        document.getElementById('restore-styles').addEventListener('click', async () => {
            window.SitePreferences?.setThemeDecor?.(null);
            if (PreferencesAPI.isLoggedIn) {
                const deleted = await PreferencesAPI.delete();
                if (!deleted) {
                    StatusDisplay.set('Failed to delete from server, trying again...');
                    await PreferencesAPI.delete();
                }
            }

            localStorage.removeItem(PreferencesConfig.LOCAL_STORAGE_KEY);
            localStorage.removeItem(PreferencesConfig.LOCAL_THEMES_KEY);
            localStorage.removeItem(NodCursorController.STORAGE_KEY);
            localStorage.removeItem(NodCursorCalibrationManager.STORAGE_KEY);
            localStorage.setItem('preferencesReset', 'true');
            PreferencesStore.cachedPrefs = null;
            PreferencesAPI.backendPrefsExist = false;

            await NodCursorController.setEnabled(false);

            if (window.SitePreferences?.resetPreferences) {
                window.SitePreferences.resetPreferences();
            }

            FormManager.set(PreferencesConfig.SITE_DEFAULT);
            document.getElementById('pref-language').value = '';

            StatusDisplay.set('Preferences reset! Reloading...');
            setTimeout(() => TranslationHelper.cleanReload(), 300);
        });

        // Custom theme save / enter-key
        document.getElementById('save-theme-btn').addEventListener('click', async () => {
            await ThemeRenderer.set(document.getElementById('new-theme-name').value.trim());
        });
        document.getElementById('new-theme-name').addEventListener('keypress', async e => {
            if (e.key === 'Enter') await ThemeRenderer.set(e.target.value.trim());
        });
    }
}

// ============================================
// PUBLIC API: Initialize the preferences module
// ============================================
export function initializePreferences(javaURI, fetchOptions, springEnabled = true) {
    // Initialize API config
    PreferencesAPI.init(javaURI, fetchOptions, springEnabled);

    // Boot orchestrator — module scripts are deferred so DOMContentLoaded
    // may have already fired by the time this runs. Handle both cases.
    if (document.readyState === 'complete' || document.readyState === 'interactive') {
        PreferencesController.init();
    } else {
        document.addEventListener('DOMContentLoaded', () => PreferencesController.init());
    }

    // Expose global functions for compatibility
    window.loadPreferences = () => PreferencesStore.get();
    window.checkLoginStatus = () => PreferencesAPI.checkLogin();

    // Early localStorage flash (before DOMContentLoaded)
    try {
        const wasReset = localStorage.getItem('preferencesReset');
        if (wasReset !== 'true') {
            const raw = localStorage.getItem(PreferencesConfig.LOCAL_STORAGE_KEY);
            if (raw) {
                const prefs = JSON.parse(raw);
                PreferencesStore.cachedPrefs = prefs;
                PreferencesStore.apply(prefs);
            }
        }
    } catch (e) {
        console.error('Initial localStorage load error', e);
    }
}
