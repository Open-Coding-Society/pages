// The Password card on a Flask-only site's /profile. `rules` is Login's password rule
// (assets/js/api/passwordRules.js), which the starter passes in: { meets, attachChecklist }.
export function initPasswordForm({ profile, form, current, next, button, status, rules }) {
    rules.attachChecklist(next);

    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (!current.value) {
            status.textContent = 'Enter your current password.';
            current.focus();
            return;
        }
        if (!rules.meets(next.value)) {
            status.textContent = 'The new password needs everything on its list.';
            next.focus();
            return;
        }

        button.disabled = true;
        status.textContent = 'Saving…';
        try {
            const { signedIn } = await profile.changePassword(current.value, next.value);
            status.textContent = signedIn
                ? 'Password changed. Other browsers are signed out.'
                : 'Password changed. Log in again with the new one.';
            for (const input of [current, next]) {
                input.value = '';
                input.dispatchEvent(new Event('input'));
            }
        } catch (error) {
            console.error('Error changing the password:', error);
            status.textContent = `Couldn't change it: ${error.message.replace(/\.$/, '')}.`;
        } finally {
            button.disabled = false;
        }
    });
}
