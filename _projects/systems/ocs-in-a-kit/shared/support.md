---
layout: page
title: Support
permalink: /support
search_exclude: true
show_reading_time: false
---

<p>Forgot your password? Send a request to the person who runs this site, and they will help you reset it.</p>

<form id="support-form">
  <div class="form-group">
    <input type="text" id="support-uid" placeholder="GitHub ID" aria-label="GitHub ID" autocomplete="username" required>
  </div>
  <p><button type="submit" class="large primary submit-button" id="support-send">Request a password reset</button></p>
  <p id="support-status" role="status"></p>
</form>
<p><a href="{{ site.baseurl }}/login">← Back to Login</a></p>

<script type="module">
  import { javaURI, fetchOptions } from '{{ site.baseurl }}/assets/js/api/config.js';

  const status = document.getElementById('support-status');
  const send = document.getElementById('support-send');
  document.getElementById('support-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const uid = document.getElementById('support-uid').value.trim();
    if (!uid) return;
    send.disabled = true;
    status.textContent = 'Sending…';
    try {
      const response = await fetch(`${javaURI}/mvc/person/reset/ticket`, {
        ...fetchOptions, method: 'POST', body: JSON.stringify({ uid }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      status.textContent = 'Request sent. The person who runs this site can now see it.';
    } catch (error) {
      console.error('Reset request failed:', error);
      status.textContent = 'Could not send the request. Try again, or contact the person who runs this site.';
      send.disabled = false;
    }
  });
</script>
