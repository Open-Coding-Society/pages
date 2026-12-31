---
layout: page
title: Login
permalink: /login
search_exclude: true
show_reading_time: false
---
<br>

{% if site.school_verification_enabled != false %}<script src="https://accounts.google.com/gsi/client" async defer></script>{% endif %}

<div class="login-container">
    <!-- Python Login Form -->
    <div class="login-card">
        <h1 id="pythonTitle">User Login</h1>
        <hr>
        <form id="pythonForm" onsubmit="loginBoth(); return false;">
            <div class="form-group">
                <input type="text" id="uid" placeholder="GitHub ID" required>
            </div>
            <div class="form-group">
                <input type="password" id="password" placeholder="Password" required>
            </div>
            <p>
                <button type="submit" class="large primary submit-button">Login</button>
            </p>
            <p id="message" style="color: red;"></p>
            {% if site.school_verification_enabled != false %}
            <!-- Shown after login when a student's verification has lapsed -->
            <div id="reverify" style="display: none; text-align: center;">
                <h3>School Email Verification</h3>
                <p>Your verification has lapsed. Sign in with your school Google account to continue.</p>
                <div class="g_id_signin"
                     data-type="standard"
                     data-size="large"
                     data-theme="filled_blue"
                     data-text="signin_with"
                     data-shape="rectangular"
                     data-logo_alignment="left"></div>
                <p id="reverify-status"></p>
            </div>
            {% endif %}
            <p style="text-align: center;">
                {% if site.spring == false %}Forgot your password? Ask the person who runs this site to reset it.{% else %}<a href="{{site.baseurl}}/support?topic=reset">Forgot your password?</a>{% endif %}
            </p>
        </form>
    </div>
    <div class="signup-card" id="signupCard">
        <h1 id="signupTitle">Sign Up</h1>
        <hr>
        {% if site.school_verification_enabled != false %}
        <!-- Google OAuth Section (initially hidden) -->
        <div id="oauth-verification" style="display: none; text-align: center; margin-bottom: 2rem;">
            <h3 style="color: #6366f1; margin-bottom: 1rem;">🎓 School Email Verification</h3>
            <p style="margin-bottom: 1.5rem; color: #d1d5db;">
                Please sign in with your school Google account to verify you're a Poway USD student or teacher.
                <br><strong>You must use an email ending in @stu.powayusd.com or @powayusd.com</strong>
            </p>
            <div id="g_id_onload"
                 data-client_id="{{ site.google_client_id }}"
                 data-callback="handleGoogleSignIn"
                 data-auto_prompt="false">
            </div>
            <div class="g_id_signin" 
                 data-type="standard"
                 data-size="large"
                 data-theme="filled_blue"
                 data-text="signin_with"
                 data-shape="rectangular"
                 data-logo_alignment="left"
                 style="margin-bottom: 1rem;">
            </div>
            <button type="button" class="large secondary" onclick="showSignupForm()" 
                    style="background-color: #6b7280;">
                ← Back to Form
            </button>
            <div id="oauth-status" style="margin-top: 1rem;"></div>
        </div>
        {% endif %}
        <!-- Signup Form -->
        <form id="signupForm" onsubmit="handleSignupSubmit(event);">
            <div class="form-group">
                <select id="signupRole" aria-label="Account type">
                    {% for type in site.data.projects.login.account_types %}{% unless type.requires_open_window %}
                    <option value="{{ type.id | escape }}">{{ type.label | escape }}</option>
                    {% endunless %}{% endfor %}
                </select>
                <p id="signup-note" hidden></p>
                <p id="signup-window" hidden>Sign-up is open until <span id="signup-closes"></span>.</p>
            </div>
            <div class="form-group">
                <input type="text" id="name" placeholder="Name" required>
            </div>
            <div class="form-group">
                <input type="text" id="signupUid" placeholder="GitHub ID" required>
            </div>
            {% if site.courses_enabled != false %}
            <div class="form-group">
                <input type="text" id="signupSid" placeholder="Student ID" required>
            </div>
            <div class="form-group">
                <select id="signupSchool" required>
                    <option value="" disabled selected>Select Your High School</option>
                    <option value="Abraxas High School">Abraxas</option>
                    <option value="Del Norte High School">Del Norte</option>
                    <option value="Mt Carmel High School">Mt Carmel</option>
                    <option value="Poway High School">Poway</option>
                    <option value="Poway to Palomar">Poway to Palomar</option>
                    <option value="Rancho Bernardo High School">Rancho Bernardo</option>
                    <option value="Westview High School">Westview</option>
                </select>
            </div>
            {% endif %}
            <div class="form-group">
                <input type="email" id="signupEmail" placeholder="{% if site.courses_enabled == false %}Email{% else %}Personal (not school) Email{% endif %}" required>
            </div>
            <div class="form-group">
                <input type="password" id="signupPassword" placeholder="Password" required>
            </div>
            <!-- Confirm Password Field -->
            <div class="form-group">
                <input type="password" id="confirmPassword" placeholder="Confirm Password" required>
                <div id="password-validation-message" class="validation-message"></div>
            </div>
            <p>
                <button type="submit" class="large primary submit-button">Sign Up</button>
            </p>
            <!-- Backend Status Display -->
            <div class="backend-status">
                <div id="flaskStatus" class="status-item">
                    <span class="status-icon">⏳</span>
                    <span class="status-text">Flask</span>
                </div>
                <div id="springStatus" class="status-item">
                    <span class="status-icon">⏳</span>
                    <span class="status-text">Spring</span>
                </div>
            </div>
            <div id="overallStatus" class="overall-status hidden"></div>
        </form>
    </div>
</div>

<script type="module">
    import { baseurl, pythonURI, javaURI, fetchOptions, GOOGLE_CLIENT_ID, springEnabled } from '{{site.baseurl}}/assets/js/api/config.js';
    import { loginReturnPath } from '{{site.baseurl}}/assets/js/api/login-return.js';
    import { reverifyNeeded, staffMustVerify, reverify } from '{{site.baseurl}}/assets/js/api/reverify.js';
    import { SPRING_PASSWORD_RULES, meetsSpringPasswordRules, attachPasswordChecklist } from '{{site.baseurl}}/assets/js/api/passwordRules.js';
    import { AccountTypes } from '{{site.baseurl}}/assets/js/login/account-types.js';
    import { createBackends } from '{{site.baseurl}}/assets/js/login/backend.js';
    import { createSession } from '{{site.baseurl}}/assets/js/login/session.js';
    import { startLoginPage } from '{{site.baseurl}}/assets/js/login/login-page.js';
    {% if site.data.tour_route %}import { TourState } from '{{site.baseurl}}/assets/js/projects/tour/tour-state.js';{% endif %}

    startLoginPage({
        session: createSession(createBackends({ pythonURI, javaURI, fetchOptions, springEnabled })),
        pythonURI, javaURI, fetchOptions, GOOGLE_CLIENT_ID, loginReturnPath,
        reverifyNeeded, staffMustVerify, reverify,
        SPRING_PASSWORD_RULES, meetsSpringPasswordRules, attachPasswordChecklist,
        AccountTypes, builtInTypes: {{ site.data.projects.login.account_types | jsonify }},
        baseurl,
        profileEnabled: {% if site.profile_enabled == false %}false{% else %}true{% endif %},
        coursesEnabled: {% if site.courses_enabled == false %}false{% else %}true{% endif %},
        schoolVerification: {% if site.school_verification_enabled == false %}false{% else %}true{% endif %},
        {% if site.data.tour_route %}onSignedUp: uid => TourState.ofPage().invite(uid), // the tour welcomes them once they sign in{% endif %}
    });
</script>

<script type="module" src="{{site.baseurl}}/assets/js/api/passwordFields.js"></script>
