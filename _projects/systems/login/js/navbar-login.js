// The navbar's signed-in state: the account menu, the Spring sign-in warning and the student's
// theme. `session` is a FlaskSession, or a SpringSession on a site that also runs Spring, and
// `spring` is the Spring backend or null. It is published to assets/js/login/, so the site header's
// starter passes these and every shared helper it needs.
export function startNavbarLogin({ session, spring, baseurl, pythonURI, fetchOptions, addLoginReturn, FormatConverter, courseEntry, profileEnabled = true }) {
    const { updateNavigation, updateCourseEntry } = courseNavigation({ baseurl, pythonURI, fetchOptions, courseEntry });

    console.log("login.js loaded");

    // Delegation also covers login links inserted after the credentials check.
    document.addEventListener('click', (event) => {
        const link = event.target.closest('a[href]');
        if (link) addLoginReturn(link, window.location.href, baseurl);
    }, true);

    document.addEventListener('DOMContentLoaded', function () {
        console.log("Base URL:", baseurl); // Debugging line
        waitForElement('#loginArea', 20, 100).then(loginArea => {
            session.currentUser()
                .then(data => {
                    window.user = data;
                    try {
                        if (data || session.signedOut) keepSavedWorkApart(data); // before syncThemeOwner, because it reads whose theme this is
                    } catch (error) {
                        console.error('Saved work could not be kept apart:', error); // no room, or no storage at all
                    }
                    if (data) syncThemeOwner(data.uid);
                    if (data) { // Update the login area based on the data
                        loginArea.innerHTML = `
                            <div class="dropdown">
                                <button class="dropbtn page-link" style="border:none; background:none; cursor:pointer; color:inherit; font-size:inherit; font-family:inherit; padding:0;">${data.name}</button>
                                <div class="dropdown-content hidden">
                                    ${data.roles && Array.isArray(data.roles) && data.roles.length > 0
                                ? `<div class="roles-list" style="padding: 8px 16px; color: #888; font-size: 0.95em;">
                                                Roles: ${data.roles.map(role => role.name).join(", ")}
                                               </div>
                                               <hr style="margin: 4px 0;">`
                                : ''
                            }
                                    ${profileEnabled ? `<a href="${baseurl}/profile">Profile</a>` : ''}
                                    <a href="${baseurl}/logout">Logout</a>
                                </div>
                            </div>
                        `;

                        // Add click event listener for dropdown toggle
                        const dropdownButton = loginArea.querySelector('.dropbtn');
                        const dropdownContent = loginArea.querySelector('.dropdown-content');

                        if (dropdownButton && dropdownContent) {
                            dropdownButton.addEventListener('click', (event) => {
                                event.preventDefault(); // Prevent redirection
                                dropdownContent.classList.toggle('hidden');
                            });

                            // Prevent multiple listeners by using a flag
                            if (!window._loginDropdownListener) {
                                document.addEventListener('click', (event) => {
                                    if (!dropdownButton.contains(event.target) && !dropdownContent.contains(event.target)) {
                                        dropdownContent.classList.add('hidden'); // Hide dropdown
                                    }
                                });
                                window._loginDropdownListener = true;
                            }
                        }

                        // A limited account (a guest) never has a Spring account, so there is nothing to warn about
                        if (!data.limited) warnIfSpringSignedOut(loginArea);

                        // Update navigation AFTER dropdown is set up
                        waitForElement('.trigger', 20, 100).then(() => {
                            updateNavigation(true); // User is logged in
                        });
                    } else {
                        // User is not authenticated, then "Login" link is shown
                        loginArea.innerHTML = `<a href="${baseurl}/login">Login</a>`;
                        waitForElement('.trigger', 20, 100).then(() => {
                            updateNavigation(false); // User is not logged in
                        });
                    }
                    // Set loginArea opacity to 1
                    loginArea.style.opacity = "1";
                })
                .catch(err => {
                    console.error("Error fetching credentials: ", err);
                    // Show login link on error
                    if (loginArea) {
                        loginArea.innerHTML = `<a href="${baseurl}/login">Login</a>`;
                    }
                    waitForElement('.trigger', 20, 100).then(() => {
                        updateNavigation(false); // Also update nav on error
                    });
                });
        });
    });

    // Wait for an element to exist in the DOM, retrying up to maxAttempts (delay between attempts)
    function waitForElement(selector, maxAttempts = 20, interval = 100) {
        return new Promise((resolve, reject) => {
            let attempts = 0;
            function check() {
                const el = document.querySelector(selector);
                if (el) {
                    resolve(el);
                } else if (++attempts < maxAttempts) {
                    setTimeout(check, interval);
                } else {
                    reject(new Error('Element not found: ' + selector));
                }
            }
            check();
        });
    }

    // The name in the navbar only reflects the Flask login. DMs, calendar and announcements
    // need a separate Spring login, which can fail on its own (e.g. a different Spring
    // password), so flag that in the account menu instead of letting those features 401 silently.
    // A Flask-only site (spring: false in _config.yml) has no Spring login to check.
    function warnIfSpringSignedOut(loginArea) {
        if (!session.usesSpring) return;
        session.springSignedIn()
            .then(signedIn => {
                if (signedIn) return warnIfFailedSignIns(loginArea);
                console.warn("Signed in to Flask but not Spring");
                const button = loginArea.querySelector('.dropbtn');
                const menu = loginArea.querySelector('.dropdown-content');
                if (!button || !menu) return;
                button.textContent = `⚠️ ${button.textContent}`;
                button.title = 'Not signed in to Spring: DMs, calendar and announcements will not load';
                const relogin = document.createElement('a');
                relogin.href = `${baseurl}/login`;
                relogin.textContent = '⚠️ Spring sign-in failed. Log in again';
                menu.prepend(relogin);
            })
            .catch(err => console.warn("Spring session check failed:", err));
    }

    // Wrong passwords typed on this account that its owner hasn't looked at yet (Spring's
    // GET /api/login-activity) put a warning in the account menu, linking to the Security card on
    // the profile, where opening the card marks them seen. A Spring without the route answers 404,
    // which shows nothing.
    function warnIfFailedSignIns(loginArea) {
        if (!profileEnabled) return;
        session.spring.request('/api/login-activity')
            .then(activity => {
                const count = Number(activity?.unseenFailures) || 0;
                const button = loginArea.querySelector('.dropbtn');
                const menu = loginArea.querySelector('.dropdown-content');
                if (!count || !button || !menu) return;
                const what = `${count} failed sign-in${count === 1 ? '' : 's'} on your account`;
                button.textContent = `⚠️ ${button.textContent}`;
                button.title = `${what}. Open Profile, Security to see when and from which browser.`;
                const check = document.createElement('a');
                check.href = `${baseurl}/profile#security`;
                check.textContent = `⚠️ ${what}: check Security`;
                menu.prepend(check);
            })
            .catch(err => { if (err.status !== 404) console.warn("Sign-in activity check failed:", err.status); });
    }

    // Runners keep a student's work in the browser under their data-storage-key. On a shared computer that
    // can be another student's. It is then put aside under that student's account number, this student's own
    // comes back, and the page loads again, because the runners have already shown the other one's.
    function keepSavedWorkApart(user) {
        const found = [...document.querySelectorAll('[data-storage-key]')].map(({ dataset }) => dataset);
        const runners = [...new Set(found.map(({ storageKey }) => storageKey))];
        const ownerKey = storageKey => `${storageKey}__owner`;
        // Game results are read from OCS on every visit, so they aren't work to keep.
        const gameResults = new Set(found.filter(({ runnerKind }) => runnerKind === 'activity').map(({ storageKey }) => storageKey));
        // The choice to submit goes with its student too, but doesn't count as work they started.
        const hasWork = (storageKey, aside = '') => savedWork(storageKey, aside).some(key => !key.endsWith(`__submit${aside}`));
        const me = user ? `id:${user.id}` : '';
        const names = user ? [me, `uid:${user.uid}`] : [];
        let moved = false;
        // Work from before owners were noted counts as the last student's whose theme this browser held.
        if (user && localStorage.getItem('savedWorkBefore') === null) {
            const themeOwner = localStorage.getItem('sitePreferencesOwner') ?? user.uid;
            localStorage.setItem('savedWorkBefore', themeOwner === user.uid ? me : `uid:${themeOwner}`);
        }
        // Their own comes back, unless it would replace work they started meanwhile.
        const takeOver = key => {
            localStorage.setItem(ownerKey(key), me);
            const comeBack = name => {
                const copy = lastCopy(key, name);
                return !(hasWork(key) && hasWork(key, copy)) && moveWork(key, copy, '');
            };
            if (names.some(comeBack)) moved = true;
        };
        runners.forEach(key => {
            // Signed out, the last student's work stays. What somebody starts then is theirs when they sign in.
            if (!user && hasWork(key)) return;
            try {
                const owner = localStorage.getItem(ownerKey(key)) ?? localStorage.getItem('savedWorkBefore');
                if (owner && !names.includes(owner)) {
                    if (gameResults.has(key) && localStorage.getItem(key) !== null) {
                        localStorage.removeItem(key);
                        moved = true;
                    }
                    if (moveWork(key, '', freeCopy(key, owner))) moved = true;
                }
                takeOver(key);
            } catch (error) {
                console.error('Saved work could not be kept apart:', error); // full storage: it is tried again next time
            }
        });
        if (moved) window.location.reload();
        localStorage.setItem('savedWorkStudent', me); // '' too, so that the same student signing in again is noticed
        if (!runners.length) return;
        // This page can still be open, or come back with the Back button, after another student signed in.
        window.addEventListener('storage', ({ key, newValue }) => {
            if (key !== 'savedWorkStudent' || !newValue) return;
            if (newValue !== me) window.location.reload();
            // The same one again, after a visit signed out: what they do here is still theirs. No reload,
            // because they may have typed something they haven't saved.
            else runners.filter(runner => localStorage.getItem(ownerKey(runner)) === '').forEach(takeOver);
        });
        window.addEventListener('pageshow', ({ persisted }) => {
            const changed = () => localStorage.getItem('savedWorkStudent') !== me
                || (me && runners.some(key => localStorage.getItem(ownerKey(key)) !== me)); // another one was here in between
            if (persisted && changed()) window.location.reload();
        });
    }

    // Where to put a student's work aside: @<owner>, or with a + after it when an older copy is still there,
    // because a copy is never written over. lastCopy is the newest one.
    function freeCopy(storageKey, owner) {
        let copy = `@${owner}`;
        while (savedWork(storageKey, copy).length) copy += '+';
        return copy;
    }

    function lastCopy(storageKey, owner) {
        let copy = `@${owner}`;
        while (savedWork(storageKey, `${copy}+`).length) copy += '+';
        return copy;
    }

    // The keys one runner saved its work under, with `aside` at the end when it was put aside: answers, an
    // MCQ's picks, drafts, the choice to submit, an API runner's requests and a lesson's language choice.
    function savedWork(storageKey, aside = '') {
        return Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter(key => key.startsWith(storageKey)
            && key.endsWith(aside)
            && /^(_picks|_draft|__submit|_\w+_language|:[^@]*)?$/.test(key.slice(storageKey.length, key.length - aside.length)));
    }

    // Moves a runner's work from keys ending in `from` to the same keys ending in `to`: all of it, or with
    // full storage none. Returns how many keys moved.
    function moveWork(storageKey, from, to) {
        const work = savedWork(storageKey, from).map(key => [key, key.slice(0, key.length - from.length) + to, localStorage.getItem(key)]);
        work.forEach(([key]) => localStorage.removeItem(key)); // first, so that nearly full storage has room
        try {
            work.forEach(([, newKey, value]) => localStorage.setItem(newKey, value));
        } catch (error) {
            work.forEach(([, newKey]) => localStorage.removeItem(newKey));
            work.forEach(([key, , value]) => localStorage.setItem(key, value));
            throw error;
        }
        return work.length;
    }

    // The browser remembers whose theme it holds. When that isn't the signed-in student (a new
    // browser, or another student on a shared computer), load their theme from Spring so it shows
    // on every page right away, not only after they open the dashboard.
    async function syncThemeOwner(uid) {
        const previousOwner = localStorage.getItem('sitePreferencesOwner');
        if (!spring || !uid || previousOwner === uid) return;
        try {
            const response = await fetch(`${spring.baseUrl}/api/user/preferences`, spring.fetchOptions);
            if (!response.ok) return;
            const data = await response.json();
            const prefs = data?.id ? FormatConverter.toFrontend(data) : null;
            localStorage.setItem('sitePreferencesOwner', uid);
            if (prefs) {
                localStorage.setItem('sitePreferences', JSON.stringify(prefs));
                window.SitePreferences?.applyPreferences(prefs);
            } else if (previousOwner) {
                // Nothing saved on this account: drop the previous student's theme (a theme this
                // browser had before anyone's sign-in was synced is kept).
                localStorage.removeItem('sitePreferences');
                localStorage.removeItem('siteThemeDecor');
                window.SitePreferences?.resetPreferences();
            }
        } catch (error) {
            console.error('Theme sync error:', error);
        }
    }

    updateCourseEntry(document.querySelectorAll('[data-course-entry]'));
}

// The navbar's course link, chosen with Courses' course-entry rules from the student's classes.
export function courseNavigation({ baseurl, pythonURI, fetchOptions, courseEntry }) {
    // Update navigation based on login status and courses
    async function updateNavigation(isLoggedIn) {
        const trigger = document.querySelector('.trigger');
        if (!trigger) {
            console.error("Navigation trigger not found!");
            return;
        }

        // Only the course entry changes with enrollment.
        const links = trigger.querySelectorAll('[data-course-entry]');
        console.log("Found links:", links.length);
        if (!links.length || !courseEntry) return;

        if (!isLoggedIn) {
            updateCourseEntry(links);
            return;
        }

        // Logged in: fetch user's courses
        console.log("User logged in, fetching courses...");
        try {
            const response = await fetch(`${pythonURI}/api/user/class`, fetchOptions ); 

            if (!response.ok) {
                console.warn("Course fetch failed:", response.status);
                // Keep direct entry available when enrollment cannot be loaded.
                updateCourseEntry(links);
                return;
            }

            const data = await response.json();
            const classes = data.class || [];

            updateCourseEntry(links, classes);

        } catch (error) {
            console.error('Error fetching courses for nav:', error);
            updateCourseEntry(links);
        }
    }

    function updateCourseEntry(links, classes = []) {
        if (!courseEntry) return;
        const { savedCourse, selectEntryCourse, courseEntryUrl } = courseEntry;
        links.forEach(link => {
            const course = selectEntryCourse(classes, savedCourse(), link.dataset.defaultCourse);
            link.href = courseEntryUrl(baseurl, course);
            link.textContent = course === 'csp' || course === 'csa' ? `AP${course.toUpperCase()}` : course.toUpperCase();
        });
    }

    return { updateNavigation, updateCourseEntry };
}
