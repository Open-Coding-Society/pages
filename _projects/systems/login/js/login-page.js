// The /login page: sign-in, sign-up and Google re-verification. `session` is a FlaskSession, or a
// SpringSession on a site that also runs Spring, so the page asks the session (usesSpring,
// createsSpringAccount) and never reads the site's spring setting itself.
// It is published to assets/js/login/, so the page's starter passes in every shared helper.
// schoolVerification: a student proves their school email with Google. coursesEnabled: a student gives
// a student ID and high school. The page leaves out what the site has turned off.
// builtInTypes: the account types to offer until Flask sends its own (see account-types.js).
export function startLoginPage({
    session, pythonURI, javaURI, fetchOptions, GOOGLE_CLIENT_ID, loginReturnPath,
    reverifyNeeded, staffMustVerify, reverify,
    SPRING_PASSWORD_RULES, meetsSpringPasswordRules, attachPasswordChecklist,
    AccountTypes, builtInTypes,
    baseurl, profileEnabled = true, coursesEnabled = true, schoolVerification = true,
    onSignedUp = () => {}, // told the new account's user ID, once Flask has created it
}) {

    const NEEDS_APPROVAL = 'An admin of this site has to approve it before you can use it.';

    // Capture once so failed attempts and verification steps retain the destination.
    const returnPath = loginReturnPath(window.location.href, document.referrer, baseurl);

    let signupFormData = {};
    let submittedType;  // signupFormData's account type: Flask's list may arrive while a sign-up is under way
    let validationTimeout = null;

    // Password validation with debouncing (1.5 second delay)
    function validatePasswordsDebounced() {
        // Clear existing timeout
        if (validationTimeout) {
            clearTimeout(validationTimeout);
        }

        // Set new timeout for 1.5 seconds
        validationTimeout = setTimeout(() => {
            validateForm();
        }, 1500);
    }

    function validateForm() {
        const password = document.getElementById('signupPassword').value;
        const confirmPassword = document.getElementById('confirmPassword').value;
        const confirmField = document.getElementById('confirmPassword');
        const messageDiv = document.getElementById('password-validation-message');

        // Clear previous validation styles
        confirmField.classList.remove('password-match', 'password-mismatch', 'password-length');
        messageDiv.classList.remove('success', 'error');

        // Don't validate if confirm password is empty
        if (confirmPassword === '') {
            messageDiv.textContent = '';
            return true;
        }

        if (!meetsSpringPasswordRules(password)) {
            confirmField.classList.add('password-length');
            messageDiv.classList.add('error');
            messageDiv.textContent = `✗ ${SPRING_PASSWORD_RULES}`;
            return false;
        }

        if (password === confirmPassword) {
            confirmField.classList.add('password-match');
            messageDiv.classList.add('success');
            messageDiv.textContent = '✓ Passwords match';
            return true;
        } else {
            confirmField.classList.add('password-mismatch');
            messageDiv.classList.add('error');
            messageDiv.textContent = '✗ Passwords do not match';
            return false;
        }
    }

    // Form submission validation
    function validateSignupForm() {
        const password = document.getElementById('signupPassword').value;
        const confirmPassword = document.getElementById('confirmPassword').value;

        if (password !== confirmPassword) {
            alert('Passwords do not match. Please try again.');
            document.getElementById('confirmPassword').focus();
            return false;
        }

        if (!meetsSpringPasswordRules(password)) {
            alert(SPRING_PASSWORD_RULES);
            document.getElementById('signupPassword').focus();
            return false;
        }

        return true;
    }

    // Backend status management
    function updateBackendStatus(backend, status) {
        const element = document.getElementById(`${backend}Status`);
        const icon = element.querySelector('.status-icon');
        const text = element.querySelector('.status-text');

        // Remove existing status classes
        element.classList.remove('pending', 'success', 'error');

        switch(status) {
            case 'pending':
                element.classList.add('pending');
                icon.textContent = '⏳';
                text.textContent = backend.charAt(0).toUpperCase() + backend.slice(1);
                break;
            case 'success':
                element.classList.add('success');
                icon.textContent = '✅';
                text.textContent = `${backend.charAt(0).toUpperCase() + backend.slice(1)} ✓`;
                break;
            case 'error':
                element.classList.add('error');
                icon.textContent = '❌';
                text.textContent = `${backend.charAt(0).toUpperCase() + backend.slice(1)} ✗`;
                break;
        }
    }

    function updateOverallStatus(springErrorMessage = '', flaskErrorMessage = '', needsApproval = false) {
        const flaskEl = document.getElementById('flaskStatus');
        const springEl = document.getElementById('springStatus');
        const overallEl = document.getElementById('overallStatus');

        const flaskSuccess = flaskEl.classList.contains('success');
        const springSuccess = springEl.classList.contains('success');
        const flaskError = flaskEl.classList.contains('error');
        const springError = springEl.classList.contains('error');

        const nextStep = needsApproval ? NEEDS_APPROVAL : 'You can now login.';

        overallEl.classList.remove('hidden', 'success', 'partial', 'error');

        // A Flask-only site (spring: false in _config.yml), or a type such as a guest, has an account in Flask alone.
        if (!session.createsSpringAccount(submittedType)) {
            overallEl.classList.add(flaskSuccess ? 'success' : 'error');
            overallEl.textContent = flaskSuccess
                ? `🎉 Account created! ${nextStep}`
                : `❌ Signup failed: ${flaskErrorMessage || 'the account could not be created.'} Please check your details and try again.`;
            return;
        }
        if (flaskSuccess && springSuccess) {
            overallEl.classList.add('success');
            overallEl.textContent = `🎉 Account created on both backends! ${nextStep}`;
        } else if (flaskSuccess && springError) {
            overallEl.classList.add('partial');
            // Without a Spring account, DMs, calendar and announcements fail after login,
            // so say why Spring failed instead of implying everything works.
            overallEl.textContent = '⚠️ Flask account created, but Spring signup failed'
                + (springErrorMessage ? `: ${springErrorMessage}` : '.')
                + ' DMs, calendar and announcements need a working Spring account. Ask your teacher to fix it before logging in.';
        } else if (flaskError && springSuccess) {
            overallEl.classList.add('partial');
            overallEl.textContent = '⚠️ Spring account created! Flask failed - please try again.';
        } else if (flaskError) {
            // Flask is tried first and Spring only after Flask succeeds, so Spring was not tried
            overallEl.classList.add('error');
            overallEl.textContent = `❌ Signup failed: ${flaskErrorMessage || 'the account could not be created.'}`
                + ' Please check your details and try again.';
        }
    }

    // A Flask-only site has no Spring account, so sign-up shows only Flask's status.
    if (!session.usesSpring) document.getElementById('springStatus').style.display = 'none';

    // Flask's answer to a question the form asks before anyone has an account, or null when there is none.
    async function askFlask(path) {
        try {
            const response = await fetch(`${pythonURI}${path}`, fetchOptions);
            return response.ok ? await response.json() : null;
        } catch (_) {
            return null;
        }
    }

    function optionFor(value, label) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = label;  // text, never markup
        return option;
    }

    // The schools to choose from are Flask's data. The list in the markup stays as what is offered when
    // Flask cannot be asked, such as a Flask that has not been updated yet.
    function offerSchools(schools) {
        if (!Array.isArray(schools) || schools.length === 0) return;
        const select = document.getElementById('signupSchool');
        const chosen = select.value;
        const placeholder = select.querySelector('option[value=""]');
        select.replaceChildren(placeholder, ...schools.map(school => optionFor(school.name, school.label)));
        // a school picked before Flask answered stays picked, if Flask still offers it
        select.value = schools.some(school => school.name === chosen) ? chosen : '';
    }

    const typeSelect = document.getElementById('signupRole');
    const emailPlaceholder = document.getElementById('signupEmail').placeholder;
    let accountTypes = AccountTypes.read(builtInTypes) ?? [];
    let typeChosen = false;           // someone picked a type, so it stays picked when Flask answers
    let windowOpen = false;           // whether the Guest Window is open, and when it closes on the visitor's clock
    let windowCloses = '';
    let signupType;                   // the chosen type, which the form follows

    // A site whose types all need the Guest Window has nothing to offer while it is closed, so the whole card goes.
    function offerTypes(preferred) {
        const offered = AccountTypes.offered(accountTypes, windowOpen);
        document.getElementById('signupCard').style.display = offered.length > 0 ? '' : 'none';
        if (offered.length === 0) return;
        const type = AccountTypes.choose(offered, typeChosen ? typeSelect.value : preferred, preferred);
        typeSelect.replaceChildren(...offered.map(({ id, label }) => optionFor(id, label)));
        typeSelect.value = type.id;
        followType();
    }

    // The form asks only for what the chosen type needs, and a field it hides is not required.
    function followType() {
        signupType = AccountTypes.choose(accountTypes, typeSelect.value);
        const email = document.getElementById('signupEmail');
        email.required = signupType.emailRequired;
        email.placeholder = signupType.emailRequired ? emailPlaceholder : 'Email (optional, helps you keep one account)';
        const note = document.getElementById('signup-note');
        note.textContent = signupType.note;
        note.hidden = signupType.note === '';
        document.getElementById('signup-closes').textContent = windowCloses;
        document.getElementById('signup-window').hidden = !signupType.needsWindow || windowCloses === '';
        if (session.usesSpring) document.getElementById('springStatus').style.display = session.createsSpringAccount(signupType) ? '' : 'none';
        if (coursesEnabled) ['signupSid', 'signupSchool'].forEach(id => {
            const field = document.getElementById(id);
            field.required = signupType.asksSchool;
            field.closest('.form-group').style.display = signupType.asksSchool ? '' : 'none';
        });
    }

    typeSelect.addEventListener('change', () => {
        typeChosen = true;
        followType();
    });

    // Both answers are waited for, so a type that needs the Guest Window never shows and then goes away.
    async function askSignupOptions() {
        const [options, guestWindow] = await Promise.all([askFlask('/api/signup-options'), askFlask('/api/guest/window')]);
        if (coursesEnabled) offerSchools(options?.schools);
        accountTypes = AccountTypes.read(options?.account_types) ?? accountTypes;
        windowOpen = guestWindow?.open === true;
        // Flask gives UTC with no zone mark: say so, so the time shown is the visitor's own
        const closes = new Date(`${guestWindow?.closes_at}Z`);
        if (windowOpen && !Number.isNaN(closes.getTime())) windowCloses = closes.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        offerTypes(options?.default_account_type);
    }
    offerTypes(typeSelect.value);  // the browser may have kept the type from an earlier visit
    askSignupOptions();

    window.handleSignupSubmit = function(event) {
        event.preventDefault();

        // Validate form
        const form = document.getElementById('signupForm');
        if (!form.checkValidity()) {
            form.reportValidity();
            return;
        }

        // Check password confirmation
        if (!validateSignupForm()) {
            return;
        }

        // What was typed into a field before the type changed is not sent when the type doesn't ask for it.
        const hasSchool = signupType.asksSchool && coursesEnabled;

        // Store form data
        submittedType = signupType;
        signupFormData = {
            name: document.getElementById("name").value,
            uid: document.getElementById("signupUid").value,
            sid: hasSchool ? document.getElementById("signupSid").value : '',
            school: hasSchool ? document.getElementById("signupSchool").value : '',
            email: document.getElementById("signupEmail").value,
            password: document.getElementById("signupPassword").value,
            accountType: signupType.id,
        };
        if (!signupType.emailRequired && !signupFormData.email) delete signupFormData.email;

        // A type with a Google step verifies a school email first, on a site that asks for it. Any other
        // account waits for a Teacher or Admin when Flask says it has to.
        if (signupType.googleStep && schoolVerification) {
            showOAuthVerification();
        } else {
            signup();
        }
    }

    function showOAuthVerification() {
        // Starting a signup drops any re-verification that was waiting on the same Google button
        reverifying = false;
        document.getElementById('reverify').style.display = 'none';
        const endings = document.createElement('strong');
        endings.textContent = `You must use an email ending in ${AccountTypes.emailEndings(submittedType)}`;
        document.getElementById('google-prompt').replaceChildren(submittedType.googlePrompt, document.createElement('br'), endings);
        document.getElementById('signupForm').style.display = 'none';
        document.getElementById('oauth-verification').style.display = 'block';
    }

    window.showSignupForm = function() {
        document.getElementById('oauth-verification').style.display = 'none';
        document.getElementById('signupForm').style.display = 'block';
        clearOAuthStatus();
    }

    function clearOAuthStatus() {
        document.getElementById('oauth-status').innerHTML = '';
    }

    function showOAuthStatus(message, isError = false) {
        const status = document.createElement('div');
        status.className = isError ? 'oauth-error' : 'oauth-success';
        status.textContent = message;  // text, never markup
        document.getElementById('oauth-status').replaceChildren(status);
    }

    // After login, a student whose verification has lapsed signs in with Google once more.
    // The same Google button callback serves signup and this, so it needs to know which.
    let reverifying = false;
    let afterReverify = null;

    async function finishReverify(idToken) {
        const status = document.getElementById('reverify-status');
        status.className = '';
        status.textContent = 'Checking with Google...';
        const result = await reverify(pythonURI, fetchOptions, idToken);
        if (!result.ok) {
            status.className = 'oauth-error';
            status.textContent = result.message;
            return;
        }
        reverifying = false;
        document.getElementById('reverify').style.display = 'none';
        afterReverify();
    }

    window.handleGoogleSignIn = function(response) {
        if (reverifying) {
            finishReverify(response.credential);
            return;
        }
        try {
            const userInfo = parseJwt(response.credential);
            const email = userInfo.email;
            if (!AccountTypes.takesEmail(submittedType, email)) {
                showOAuthStatus(`❌ You must use your school email address ending with ${AccountTypes.emailEndings(submittedType)}`, true);
                return;
            }
            signupFormData.idToken = response.credential;
            showOAuthStatus(`✅ School email verified: ${email}`);

            setTimeout(() => {
                document.getElementById('oauth-verification').style.display = 'none';
                document.getElementById('signupForm').style.display = 'block';

                signup();
            }, 1500);

        } catch (error) {
            console.error("Error handling Google Sign-In:", error);
            showOAuthStatus('❌ Error processing Google Sign-In. Please try again.', true);
        }
    }

    function parseJwt(token) {
        const base64Url = token.split('.')[1];
        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
        const jsonPayload = decodeURIComponent(atob(base64).split('').map(function(c) {
            return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
        }).join(''));
        return JSON.parse(jsonPayload);
    }

    // Initialize password validation when page loads
    window.addEventListener('load', function() {
        const passwordField = document.getElementById('signupPassword');
        const confirmPasswordField = document.getElementById('confirmPassword');

        attachPasswordChecklist(passwordField);

        if (passwordField && confirmPasswordField) {
            // Add debounced validation listeners
            passwordField.addEventListener('input', validatePasswordsDebounced);
            confirmPasswordField.addEventListener('input', validatePasswordsDebounced);
        }

        if (window.google && window.google.accounts) {
            window.google.accounts.id.initialize({
                client_id: GOOGLE_CLIENT_ID,
                callback: handleGoogleSignIn
            });
        }
    });

    // Signs in to Flask, and to Spring at the same time when the site has it, and only redirects after
    // both finish. When Flask refuses, the error shows in #message and the page stays put.
    window.loginBoth = function () {
        // One attempt at a time: repeat clicks while the servers answer would each send
        // another login to Flask and Spring. The button comes back whenever the page stays put.
        const loginButton = document.querySelector('#pythonForm button[type="submit"]');
        loginButton.disabled = true;
        const stayOnPage = () => { loginButton.disabled = false; };
        const messageEl = document.getElementById('message');
        messageEl.textContent = '';
        const uid = document.getElementById('uid').value;
        const password = document.getElementById('password').value;
        session.signIn(uid, password).then(({ flask: flaskBody, spring, springLock }) => {
            // A Flask-only site has no Spring sign-in, so only an answer of false means Spring refused.
            const springLoggedIn = spring !== false;
            const finish = () => {
                // Guests have no profile; direct logins fall back to the home page.
                if (flaskBody && flaskBody.user && flaskBody.user.limited) {
                    window.location.href = returnPath || `${baseurl}/`;
                    return;
                }
                if (springLoggedIn) {
                    window.location.href = returnPath || (profileEnabled ? `${baseurl}/profile` : `${baseurl}/`);
                    return;
                }
                stayOnPage();
                if (springLock) showSpringLockWarning(springLock);
                else showSpringLoginWarning();
            };
            // Flask lets an account that isn't approved yet sign in, then refuses everything else.
            if (flaskBody?.user?.active === false) {
                stayOnPage();
                showNotice(`Your account isn't approved yet. ${NEEDS_APPROVAL} `, finish);
                return;
            }
            const lapsed = reverifyNeeded(flaskBody);
            if (lapsed && schoolVerification) {
                stayOnPage();
                reverifying = true;
                afterReverify = finish;
                document.getElementById('reverify').style.display = 'block';
                return;
            }
            if (lapsed || staffMustVerify(flaskBody)) {
                stayOnPage();
                // Only a Teacher or Admin can verify a Mentor, or anyone on a site without the Google check.
                showNotice('Your verification has lapsed. Ask your Teacher or Admin to verify your account. ', finish);
                return;
            }
            finish();
        }, (error) => {
            // Flask refused (or couldn't be reached): the page stays put, so the button comes back.
            stayOnPage();
            console.log(loginErrorText(error));
            messageEl.textContent = '';
            messageEl.append(loginErrorText(error));
            if (error.springLock) messageEl.append(' ', lockNotice(error.springLock));
            else if (error.springTries) messageEl.append(' ', triesNotice(error.springTries));
        });
    };
    // The same words config.js's login() uses: a 403 says why (an expired guest, a closed Guest Window,
    // a pending account), and no answer at all means a network, CORS or server problem.
    function loginErrorText(error) {
        if (error.status === 0) return 'Possible CORS or service down error: ' + error.cause;
        const why = error.status === 403 && error.body && error.body.message;
        return 'Login error: ' + error.status + (why ? ' - ' + why : '');
    }
    // Signed in, but there is something to know first: say it, with a link to carry on.
    function showNotice(text, finish) {
        const messageEl = document.getElementById('message');
        const carryOn = springLink(profileEnabled ? `${baseurl}/profile` : `${baseurl}/`, 'Continue');
        carryOn.addEventListener('click', (event) => {
            event.preventDefault();
            finish();
        });
        messageEl.innerHTML = '';
        messageEl.append(text, carryOn);
    }
    // Flask accepted the login but Spring did not. The navbar would still show the
    // user as signed in, while every Spring feature returns 401, so say so here.
    function showSpringLoginWarning() {
        const messageEl = document.getElementById('message');
        messageEl.innerHTML = '';
        messageEl.append(
            'Signed in to Flask, but the Spring server rejected this login, so DMs, calendar and announcements will not work. '
            + 'Your Spring password may differ from your Flask password. ',
            springLink(`${javaURI}/mvc/person/reset`, 'Reset your Spring password'),
            ' or ask your teacher, then log in again. ',
            springLink(`${baseurl}/profile`, 'Continue anyway'),
        );
    }
    // Flask accepted the login but Spring has locked sign-ins to this account after too many wrong
    // passwords, so the password is right and only the lock is in the way.
    function showSpringLockWarning(lock) {
        const messageEl = document.getElementById('message');
        messageEl.innerHTML = '';
        messageEl.append(
            'Signed in to Flask, but DMs, calendar and announcements will not work yet. ',
            lockNotice(lock),
            springLink(`${baseurl}/profile`, 'Continue anyway'),
        );
    }
    // Spring locks sign-ins to an account on this computer after too many wrong passwords. Says so
    // with the time left, when Spring sent it, and holds the Login button until the lock ends.
    function lockNotice(lock) {
        const notice = document.createElement('span');
        notice.append('Too many wrong passwords: Spring has locked sign-ins to this account on this computer');
        if (lock.seconds) {
            const time = document.createElement('strong');
            notice.append(' for ', time);
            holdLoginButton(lock.seconds, time);
        }
        notice.append(
            '. Wait for the lock to end, then log in again. ',
            springLink(`${baseurl}/support?topic=reset`, 'Forgot your password?'),
            ' ',
        );
        return notice;
    }
    // Before the lock: how many wrong passwords are left and how long the lock would last, so a
    // student who keeps mistyping sees it coming.
    function triesNotice({ left, lockMinutes }) {
        const notice = document.createElement('span');
        const count = document.createElement('strong');
        count.textContent = `${left} ${left === 1 ? 'try' : 'tries'} left`;
        const length = lockMinutes ? ` for ${lockMinutes} ${lockMinutes === 1 ? 'minute' : 'minutes'}` : '';
        notice.append(count, ` before sign-ins to this account lock on this computer${length}. `,
            springLink(`${baseurl}/support?topic=reset`, 'Forgot your password?'));
        return notice;
    }
    // Counts down the lock on the Login button, and in `time`, then gives the button back.
    let lockTimer = null;
    function holdLoginButton(seconds, time) {
        const button = document.querySelector('#pythonForm button[type="submit"]');
        button.dataset.label ??= button.textContent;
        const end = Date.now() + seconds * 1000;
        const tick = () => {
            const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
            const shown = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
            time.textContent = shown;
            if (left > 0) {
                button.disabled = true;
                button.textContent = `Try again in ${shown}`;
                return;
            }
            clearInterval(lockTimer);
            button.disabled = false;
            button.textContent = button.dataset.label;
        };
        clearInterval(lockTimer);
        lockTimer = setInterval(tick, 1000);
        tick();
    }
    function springLink(href, label) {
        const link = document.createElement('a');
        link.href = href;
        link.textContent = label;
        return link;
    }
    async function signup() {
        const signupButton = document.querySelector(".signup-card button");
        // Disable the button and change its color
        signupButton.disabled = true;
        signupButton.classList.add("disabled");
        // Reset status indicators
        updateBackendStatus('flask', 'pending');
        if (session.createsSpringAccount(submittedType)) updateBackendStatus('spring', 'pending');
        document.getElementById('overallStatus').classList.add('hidden');

        // Never log signupFormData: it holds the plaintext password and the Google ID token.

        try {
            // Flask is the blocking source of truth for auth/signup: the session rejects when it refuses.
            const { spring, needsApproval } = await session.signUp(signupFormData, submittedType);

            updateBackendStatus('flask', 'success');
            if (!submittedType.needsWindow) onSignedUp(signupFormData.uid);
            if (!spring) {
                setTimeout(() => updateOverallStatus('', '', needsApproval), 500);
                return;
            }

            // Spring is best-effort; do not block signup success on this path.
            spring.then(({ created, error }) => {
                updateBackendStatus('spring', created ? 'success' : 'error');
                setTimeout(() => updateOverallStatus(error, '', needsApproval), 500);
            });
        } catch (error) {
            console.error("Flask signup error:", error);
            updateBackendStatus('flask', 'error');
            setTimeout(() => updateOverallStatus('', flaskFailureMessage(error)), 500);
        } finally {
            signupButton.disabled = false;
            signupButton.classList.remove("disabled");
        }
    }
    // What to tell the user when Flask refused the signup. Status 0 means the request itself failed
    // (offline, CORS, server down), so there is no reply from Flask to quote.
    function flaskFailureMessage(error) {
        if (error.status === 0) {
            return 'Could not reach the server. Check your connection and try again.';
        }
        return error.message;
    }
}
