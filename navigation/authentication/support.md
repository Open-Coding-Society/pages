---
layout: page
title: Support
permalink: /support
search_exclude: true
show_reading_time: false
---
<br>

<script src="https://accounts.google.com/gsi/client" async defer></script>

<!-- Landing view: list of support topics -->
<div id="support-topics-container" class="support-topics-container">
    <ul class="support-topic-list">
        <li class="support-topic-item" role="button" tabindex="0" onclick="openSupportTopic('reset')">Password Reset</li>
    </ul>
    <div class="support-back-row">
        <a href="{{site.baseurl}}/login">← Back to Login</a>
    </div>
</div>

<!-- OAuth + Student ID Verified Password Reset: takes over the full page when opened -->
<div id="support-reset-wizard">
    <div class="support-wizard-inner">
        <h1>Let's Reset Your Password</h1>
        <hr>
        <div id="reset-step-uid" class="support-step active">
            <div class="form-group">
                <input type="text" id="resetUid" placeholder="GitHub ID" aria-label="GitHub ID" required>
            </div>
            <p>
                <button type="button" class="large primary submit-button" onclick="startOAuthReset()">Verify with School Account</button>
            </p>
            <p>
                <button type="button" class="large secondary submit-button" onclick="startCodeReset()">I Have a Reset Code</button>
            </p>
            <p class="support-oauth-hint">Mentors, guests, teachers and admins: ask a teacher or admin for a reset code.</p>
        </div>
        <div id="reset-step-oauth" class="support-step support-step-centered">
            <p class="support-oauth-hint">
                Sign in with your <strong>@stu.powayusd.com</strong> school Google account to verify it's you.
            </p>
            <div id="reset-g_id_signin_container" class="support-g-signin-container"></div>
            <div id="reset-oauth-status" class="support-oauth-status"></div>
            <p id="reset-ticket-row" class="support-ticket-row">
                <button type="button" class="large secondary submit-button" onclick="requestResetTicket(this)">Request a Ticket Instead</button>
            </p>
        </div>
        <div id="reset-step-code" class="support-step">
            <div class="form-group">
                <input type="text" id="resetCode" placeholder="Reset Code (XXXX-XXXX-XXXX)" aria-label="Reset code" autocomplete="off" autocapitalize="characters">
            </div>
            <p>
                <button type="button" class="large primary submit-button" onclick="continueCodeReset()">Continue</button>
            </p>
        </div>
        <div id="reset-step-password" class="support-step">
            <div class="form-group">
                <input type="password" id="resetNewPassword" placeholder="New Password" aria-label="New Password" minlength="8" required>
            </div>
            <div class="form-group">
                <input type="password" id="resetConfirmPassword" placeholder="Confirm New Password" aria-label="Confirm New Password" minlength="8" required>
            </div>
            <p id="reset-password-validation-message"></p>
            <p>
                <button type="button" class="large primary submit-button" onclick="submitOAuthResetPassword()">Set New Password</button>
            </p>
        </div>
        <p id="reset-message" class="support-reset-message"></p>
        <div class="support-back-row">
            <a href="#" onclick="backToSupportTopics(); return false;">← Back</a>
        </div>
    </div>
</div>

<script type="module">
    import { javaURI, pythonURI, fetchOptions, GOOGLE_CLIENT_ID } from '{{site.baseurl}}/assets/js/api/config.js';
    // Same rule as Spring's Person.checkPassword(). Flask saves the reset first and Spring is
    // synced after, so a password Spring rejects would leave the two with different passwords.
    import { SPRING_PASSWORD_RULES, meetsSpringPasswordRules, attachPasswordChecklist } from '{{site.baseurl}}/assets/js/api/passwordRules.js';

    // ---- Support topic navigation ----
    window.openSupportTopic = function(topic) {
        if (topic !== 'reset') return;
        document.getElementById('support-topics-container').style.display = 'none';
        document.getElementById('support-reset-wizard').classList.add('active');
    }

    // .support-topic-item is a `role="button"` <li> (not a real <button>/<a>, to keep the
    // existing visual design) -- this is what makes it keyboard-activatable, since a
    // non-form element's onclick doesn't fire on Enter/Space by default the way a real
    // button's does.
    document.addEventListener('keydown', function(event) {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        const target = event.target;
        if (!(target instanceof HTMLElement) || target.getAttribute('role') !== 'button') return;
        event.preventDefault();
        target.click();
    });

    window.backToSupportTopics = function() {
        document.getElementById('support-reset-wizard').classList.remove('active');
        document.getElementById('support-topics-container').style.display = '';
        resetWizardState();
    }

    function resetWizardState() {
        resetUidValue = null;
        resetTokenValue = null;
        resetCodeValue = null;
        document.getElementById('resetCode').value = '';
        document.getElementById('resetUid').value = '';
        document.getElementById('resetNewPassword').value = '';
        document.getElementById('resetConfirmPassword').value = '';
        // Setting .value doesn't fire 'input', so refresh the checklist and match message by hand.
        document.getElementById('resetNewPassword').dispatchEvent(new Event('input'));
        document.getElementById('reset-message').textContent = '';
        document.getElementById('reset-oauth-status').innerHTML = '';
        document.getElementById('reset-ticket-row').style.display = 'none';
        goToResetStep('reset-step-uid');
    }

    // Animates between the reset wizard's steps: the outgoing step fades/slides out,
    // then the incoming step fades/slides in (see supportStepIn/Out keyframes above).
    function goToResetStep(stepId) {
        document.querySelectorAll('.support-step').forEach(step => {
            if (step.id === stepId) {
                step.classList.remove('leaving');
                step.classList.add('active');
            } else if (step.classList.contains('active')) {
                step.classList.remove('active');
                step.classList.add('leaving');
                setTimeout(() => step.classList.remove('leaving'), 300);
            }
        });
    }

    // ---- OAuth + Student ID Verified Password Reset ----
    // The digit-match check is re-verified server-side against a server-verified Google ID
    // token (see /mvc/person/reset/oauth/verify) — this client code only relays the raw
    // credential and renders the UI states the backend tells it about.
    let resetUidValue = null;
    let resetTokenValue = null;
    let resetCodeValue = null;  // set when a teacher or admin issued a code, instead of the student check

    // ---- Reset with a code from a teacher or admin ----
    window.startCodeReset = function() {
        const uid = document.getElementById('resetUid').value.trim();
        if (!uid) {
            document.getElementById('reset-message').textContent = 'Please enter your GitHub ID.';
            return;
        }
        resetUidValue = uid;
        resetTokenValue = null;
        document.getElementById('reset-message').textContent = '';
        goToResetStep('reset-step-code');
    }

    window.continueCodeReset = function() {
        const code = document.getElementById('resetCode').value.trim();
        if (!code) {
            document.getElementById('reset-message').textContent = 'Please enter your reset code.';
            return;
        }
        resetCodeValue = code;
        document.getElementById('reset-message').textContent = '';
        goToResetStep('reset-step-password');
    }

    // Flask checks the code and sets its password, then hands back a signed statement
    // that lets Spring set the same one.
    async function submitCodeReset(password) {
        const message = document.getElementById('reset-message');
        try {
            const res = await fetch(`${pythonURI}/api/reset-code/redeem`, {
                ...fetchOptions,
                method: 'POST',
                body: JSON.stringify({ uid: resetUidValue, code: resetCodeValue, newPassword: password }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.message || 'Could not update your password.');

            let springUpdated = true;
            if (data.statement) {
                const spring = await fetch(`${javaURI}/mvc/person/reset/staff`, {
                    ...fetchOptions,
                    method: 'POST',
                    body: JSON.stringify({ statement: data.statement, newPassword: password }),
                }).catch(() => null);
                // 404: there is no Spring account to update
                springUpdated = !!spring && (spring.ok || spring.status === 404);
            }
            resetUidValue = null;
            resetCodeValue = null;
            message.style.color = springUpdated ? 'green' : 'red';
            message.textContent = springUpdated
                ? '✅ Password updated! Redirecting to login...'
                : 'Password updated for sign-in, but the second server still has your old one. Tell a teacher or admin.';
            if (springUpdated) {
                setTimeout(() => { window.location.href = '{{site.baseurl}}/login'; }, 1500);
            }
        } catch (error) {
            console.error('Code reset failed:', error);
            message.style.color = 'red';
            message.textContent = `${error.message} Use Back to start over.`;
        }
    }

    function showResetOAuthStatus(message, isError = false) {
        const statusDiv = document.getElementById('reset-oauth-status');
        statusDiv.textContent = '';
        const messageEl = document.createElement('div');
        messageEl.className = isError ? 'oauth-error' : 'oauth-success';
        messageEl.textContent = message;
        statusDiv.appendChild(messageEl);
    }

    window.startOAuthReset = function() {
        const uid = document.getElementById('resetUid').value.trim();
        if (!uid) {
            document.getElementById('reset-message').textContent = 'Please enter your GitHub ID.';
            return;
        }
        resetUidValue = uid;
        resetCodeValue = null;
        document.getElementById('reset-message').textContent = '';

        goToResetStep('reset-step-oauth');

        // Clear before rendering so re-entering this step (e.g. going back and retrying
        // with a different uid) doesn't stack a second sign-in button in the container.
        const signinContainer = document.getElementById('reset-g_id_signin_container');
        signinContainer.textContent = '';

        if (window.google && window.google.accounts) {
            window.google.accounts.id.initialize({
                client_id: GOOGLE_CLIENT_ID,
                callback: handleGoogleResetSignIn
            });
            window.google.accounts.id.renderButton(
                signinContainer,
                { type: 'standard', size: 'large', theme: 'filled_blue', text: 'signin_with', shape: 'rectangular' }
            );
        } else {
            // The GSI script (loaded via <script src="https://accounts.google.com/gsi/client">)
            // failed to load or hasn't finished yet -- without this, the user is left staring
            // at an empty container with no sign-in button and no explanation.
            showResetOAuthStatus('❌ Could not load Google sign-in. Please check your connection and try again.', true);
        }
    }

    window.handleGoogleResetSignIn = function(response) {
        showResetOAuthStatus('Verifying your school account...');

        fetch(`${javaURI}/mvc/person/reset/oauth/verify`, {
            ...fetchOptions,
            method: 'POST',
            body: JSON.stringify({ uid: resetUidValue, idToken: response.credential }),
        })
        .then(res => {
            if (res.status === 429) {
                showResetOAuthStatus('❌ Too many reset attempts. Please try again later, or request a ticket below.', true);
                document.getElementById('reset-ticket-row').style.display = 'block';
                return null;
            }
            if (!res.ok) {
                showResetOAuthStatus('❌ We could not verify that this school account belongs to this user. Please check your GitHub ID and try again with your own school account.', true);
                return null;
            }
            return res.json();
        })
        .then(data => {
            if (!data || !data.verified) return;
            resetTokenValue = data.resetToken;
            showResetOAuthStatus('✅ School account verified!');
            setTimeout(() => {
                goToResetStep('reset-step-password');
            }, 1000);
        })
        .catch(error => {
            console.error('Reset verification failed:', error);
            showResetOAuthStatus('❌ Something went wrong verifying your account. Please try again.', true);
        });
    }

    // Fires when a rate-limited user asks for admin help instead of waiting out the
    // window. Creates (or reuses, if one's already open) a ResetTicket for this uid; an
    // admin resolves it from the Spring person/read portal, granting a batch of 5 extra
    // attempts. Doesn't require the OAuth step to have succeeded, since the whole point
    // is to cover the case where the user can't get through it right now.
    window.requestResetTicket = function(btn) {
        if (!resetUidValue) return;
        btn.disabled = true;

        fetch(`${javaURI}/mvc/person/reset/ticket`, {
            ...fetchOptions,
            method: 'POST',
            body: JSON.stringify({ uid: resetUidValue }),
        })
        .then(res => {
            if (!res.ok) throw new Error('ticket-failed');
            showResetOAuthStatus('✅ Ticket submitted! An admin will grant you more attempts soon.');
            btn.style.display = 'none';
        })
        .catch(error => {
            console.error('Reset ticket request failed:', error);
            showResetOAuthStatus('❌ Could not submit a ticket. Please try again.', true);
            btn.disabled = false;
        });
    }

    function validateResetForm() {
        const password = document.getElementById('resetNewPassword').value;
        const confirmPassword = document.getElementById('resetConfirmPassword').value;
        const confirmField = document.getElementById('resetConfirmPassword');
        const messageDiv = document.getElementById('reset-password-validation-message');

        confirmField.classList.remove('password-match', 'password-mismatch', 'password-length');
        messageDiv.classList.remove('success', 'error');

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

    window.submitOAuthResetPassword = function() {
        const password = document.getElementById('resetNewPassword').value;
        const confirmPassword = document.getElementById('resetConfirmPassword').value;
        const validationMessage = document.getElementById('reset-password-validation-message');

        if (!meetsSpringPasswordRules(password)) {
            validationMessage.classList.add('error');
            validationMessage.textContent = SPRING_PASSWORD_RULES;
            return;
        }
        if (password !== confirmPassword) {
            validationMessage.classList.add('error');
            validationMessage.textContent = 'Passwords do not match. Please try again.';
            return;
        }
        if (resetUidValue && resetCodeValue) {
            submitCodeReset(password);
            return;
        }
        if (!resetUidValue || !resetTokenValue) {
            document.getElementById('reset-message').style.color = 'red';
            document.getElementById('reset-message').textContent = 'Your verification expired. Please start over.';
            return;
        }

        // Flask is the system of record for identity, so it goes first and owns this
        // write -- it verifies the same resetToken's HMAC itself (no network call to
        // Spring involved). Spring is only synced afterward, once Flask has actually
        // succeeded, matching how a logged-in password change already syncs both
        // backends separately from the frontend (see profile.html) rather than one
        // backend pushing to the other.
        fetch(`${pythonURI}/api/reset-password`, {
            ...fetchOptions,
            method: 'POST',
            body: JSON.stringify({ uid: resetUidValue, resetToken: resetTokenValue, newPassword: password }),
        })
        .then(res => {
            if (!res.ok) {
                throw new Error('flask-reset-failed');
            }
            return fetch(`${javaURI}/mvc/person/reset/oauth/complete`, {
                ...fetchOptions,
                method: 'POST',
                body: JSON.stringify({ uid: resetUidValue, resetToken: resetTokenValue, newPassword: password }),
            });
        })
        .then(res => {
            if (!res.ok) {
                // Flask (the authoritative side) already succeeded and the resetToken is
                // now spent either way, so this is a sync gap, not a failed reset -- tell
                // the user it worked; Spring's copy falls behind until their next reset.
                console.error('Spring password sync failed after a successful Flask reset');
            }
            document.getElementById('reset-message').style.color = 'green';
            document.getElementById('reset-message').textContent = '✅ Password updated! Redirecting to login...';
            resetUidValue = null;
            resetTokenValue = null;

            // Best-effort: if this browser happens to be holding a stale Spring MVC
            // session/cookie for this account (e.g. an admin portal tab logged in as this
            // same uid), explicitly log it out so those cookies get cleared too. The
            // account's sessions are already force-expired server-side regardless of
            // whether this call succeeds -- this is just belt-and-suspenders for the one
            // browser that's actually here right now.
            fetch(`${javaURI}/logout`, { ...fetchOptions, method: 'POST' }).catch(() => {});

            setTimeout(() => {
                window.location.href = '{{site.baseurl}}/login';
            }, 1500);
        })
        .catch(error => {
            console.error('Reset completion failed:', error);
            document.getElementById('reset-message').style.color = 'red';
            document.getElementById('reset-message').textContent = 'Could not update your password. Your verification may have expired — please start over.';
        });
    }

    window.addEventListener('load', function() {
        const resetPasswordField = document.getElementById('resetNewPassword');
        const resetConfirmPasswordField = document.getElementById('resetConfirmPassword');
        attachPasswordChecklist(resetPasswordField);
        if (resetPasswordField && resetConfirmPasswordField) {
            resetPasswordField.addEventListener('input', validateResetForm);
            resetConfirmPasswordField.addEventListener('input', validateResetForm);
        }

        // Deep-link support: ?topic=reset skips the topic list and jumps straight
        // into the password reset wizard (used by the "Forgot your password?" link
        // elsewhere on the site, so it doesn't force an extra click once /support
        // grows to cover more than just password reset).
        const params = new URLSearchParams(window.location.search);
        if (params.get('topic') === 'reset') {
            openSupportTopic('reset');
        }
    });
</script>

<script type="module" src="{{site.baseurl}}/assets/js/api/passwordFields.js"></script>
