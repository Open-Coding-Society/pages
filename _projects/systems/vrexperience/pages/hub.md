---
layout: opencs
title: OCS VR
description: Learn AP CSP Unit 4 in VR. Read the adventures, see your missions and due dates, or see how your class is doing.
permalink: /vrexperience/
full_width: true
regenerate: true
post_filter: vr_adventure
---
{%- comment -%}
The VR hub. Jekyll draws the adventures (every post with vr_adventure: true, through the shared
blog catalog), so they can be read without JavaScript and when vr-backend is down. The starter
script then puts the hub's frame around them: js/hub-page.js.

The script is the one place that picks where answers come from, once: ?sample=teacher or
?sample=student uses invented people and never loads the modules that talk to vr-backend.
Other systems' modules are imported here and passed in.
{%- endcomment -%}
{%- assign hub_words = site.data.projects.vrexperience.hub -%}
{%- assign hub_adventures = site.posts | where: "vr_adventure", true | where_exp: "post", "post.hide != true" -%}
{% include projects/vrexperience/hub_data.html %}
<div class="vr-hub" id="vrHub" data-start-failed="{{ hub_words.errors.start | escape }}">
  {%- comment -%}
  Somebody who is signed in, or who opens the sample, is on the way to Today. The adventures below would show for a
  moment and then jump away, so they wait out of sight until js/hub-page.js draws the hub.
  {%- endcomment %}
  <script>
    try {
      if (!location.hash && (localStorage.getItem('vr-hub-signed-in') || /[?&]sample=(teacher|student)/.test(location.search))) {
        document.getElementById('vrHub').dataset.waiting = 'true';
      }
    } catch (_) { /* this browser blocks site data; the adventures show at once */ }
  </script>
  <h1 class="vr-hub__title">{{ hub_words.shell.title | escape }}</h1>
  <noscript><div class="ocs__callout">{{ hub_words.errors.no_js | escape }}</div></noscript>
  <div class="ocs__stack vr-hub__adventures" id="vrHubAdventures">
    <h2 class="ocs__section-title">{{ hub_words.adventures.title | escape }}</h2>
    <p class="ocs__text">{{ hub_words.adventures.lead | escape }}</p>
    {%- comment -%} sass/_student.scss shows one of these two lines, only to somebody who is signed out. {%- endcomment %}
    <p class="ocs__text vr-hub__invite">{{ hub_words.adventures.sign_in.ask | escape }} <a href="#today">{{ hub_words.adventures.sign_in.link | escape }}</a></p>
    <p class="ocs__text vr-hub__invite-down">{{ hub_words.adventures.sign_in_down | escape }}
      <button class="ocs__btn small" type="button">{{ hub_words.status.try_again | escape }}</button></p>
    {%- comment -%} The same as #howToPlay() in js/student-view.js. {%- endcomment %}
    <details class="ocs__callout vr-hub__fold">
      <summary>{{ hub_words.how_to_play.title | escape }}</summary>
      <ol>{% for step in hub_words.how_to_play.steps %}<li>{{ step | escape }}</li>{% endfor %}</ol>
      {% if hub_words.how_to_play.old_button %}<p>{{ hub_words.how_to_play.old_button | escape }}</p>{% endif %}
      <p>{{ hub_words.how_to_play.headset | escape }}</p>
      <p>{{ hub_words.how_to_play.devices | escape }}</p>
      <p><a href="{{ hub_words.how_to_play.more.url | relative_url }}">{{ hub_words.how_to_play.more.title | escape }}</a></p>
    </details>
    <div>{% if hub_adventures.size > 0 %}{% include blog-catalog.html %}{% else %}<p class="ocs__text">{{ hub_words.adventures.empty | escape }}</p>{% endif %}</div>
  </div>
</div>
<script type="module">
  // The site's tracker (assets/js/ocs-analytics-tracker.js) keeps the address of the page when it loads, and sends it
  // with its counts. In the hub an address can name a student, so the tracker gets it without the part after the #.
  // It reads the address only that once.
  const tracker = window.OCSAnalytics?.getState?.();
  if (tracker) tracker.pageUrl = window.location.origin + window.location.pathname;

  const root = document.getElementById('vrHub');
  const asked = new URLSearchParams(window.location.search).get('sample');
  const sample = asked === 'teacher' || asked === 'student' ? asked : null;

  async function source(words, map) {
    if (sample) {
      const { createSampleSource } = await import('{{ site.baseurl }}/assets/js/projects/vrexperience/sample-source.js');
      return { source: createSampleSource({ role: sample, map, now: new Date() }) };
    }
    const [{ fetchOptions }, { createVrSource }, { VrSignIn }] = await Promise.all([
      import('{{ site.baseurl }}/assets/js/api/config.js'),
      import('{{ site.baseurl }}/assets/js/projects/vrexperience/vr-source.js'),
      import('{{ site.baseurl }}/assets/js/projects/vrexperience/vr-sign-in.js'),
    ]);
    // The game reports to the VR team's own server, not to the OCS Flask server in config.js.
    const local = ['localhost', '127.0.0.1'].includes(window.location.hostname);
    const baseUrl = local ? 'http://localhost:8587' : 'https://vr-backend.opencodingsociety.com';
    return { source: createVrSource({ baseUrl, fetchOptions, words }), SignIn: VrSignIn };
  }

  try {
    const [
      { startHub }, { readHubData }, { HubData }, { StudentToday },
      { TeacherToday }, { StudentsView }, { CalendarView }, { showMissionCounts },
    ] = await Promise.all([
      import('{{ site.baseurl }}/assets/js/projects/vrexperience/hub-page.js'),
      import('{{ site.baseurl }}/assets/js/projects/vrexperience/page-data.js'),
      import('{{ site.baseurl }}/assets/js/projects/vrexperience/hub-data.js'),
      import('{{ site.baseurl }}/assets/js/projects/vrexperience/student-view.js'),
      import('{{ site.baseurl }}/assets/js/projects/vrexperience/teacher-today.js'),
      import('{{ site.baseurl }}/assets/js/projects/vrexperience/students-view.js'),
      import('{{ site.baseurl }}/assets/js/projects/vrexperience/calendar-view.js'),
      import('{{ site.baseurl }}/assets/js/projects/vrexperience/adventures-view.js'),
    ]);
    const { words, map, adventures } = readHubData();
    const catalog = document.getElementById('vrHubAdventures');
    showMissionCounts({ catalog, adventures, words });
    await startHub({
      root, catalog,
      ...await source(words, map),
      HubData,
      views: { StudentToday, TeacherToday, StudentsView, CalendarView },
      words, map, adventures, sample,
      baseurl: '{{ site.baseurl }}',
      address: '{{ page.url | relative_url }}',
    });
  } catch (error) {
    console.error('VR hub: it could not start', error);
    delete root.dataset.waiting; // the adventures can be read without the rest
    const box = document.createElement('div');
    box.className = 'ocs__callout';
    box.setAttribute('role', 'alert');
    box.textContent = root.dataset.startFailed.replace('{message}', () => (error && error.message ? error.message : String(error)));
    root.prepend(box);
  }
</script>
