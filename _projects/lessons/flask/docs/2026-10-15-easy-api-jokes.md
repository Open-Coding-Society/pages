---
layout: post
title: Easy API - Jokes
description: Trace the Jokes API, then build your own survey on your team's Flask server and submit your work individually.
permalink: /flask/api/easy
categories: [Flask, APIs]
courses: {'csp': {'week': 17}}
lesson_group: Flask
api_team_runner: votes
breadcrumb: true
toc: true
assignment: true
assignment_submission_type: code
assignment_creator_uids:
  - "jm1021"
points: 1.0
---

[Flask API learning path]({{ site.baseurl }}/flask/api)

## Overview: Your Own Voting List

Your team of up to five shares **one GitHub repository and one deployed Flask
server**, such as `https://myproject.opencodingsociety.com`. Pick a different
survey for each teammate, such as `candy`, `ice_cream`, `stocks`, or one for
your business.
**Each student writes and submits their own survey voting implementation**, from the
Python functions and routes to the manual checks and browser UI.

The **subdomain** selects your team's server. The **survey** selects your API
on that server. Your team agrees on two contracts:

- **API contract**: methods, paths and status codes. Hack #1 tests it.
- **Schema contract**: JSON fields and types. Hack #2 tests it.

For example, `GET /api/candy/count` and `GET /api/ice_cream/count` return
different numbers, but both return an object with an integer `count`, so the
same client reads every survey.

### Review the Jokes Example

Before the hacks, get to know the Jokes project.

```text
Jokes:  API Runner request -> (hacks/joke_api.py -> hacks/jokes.py -> file) -> response -> API UI
```

1. [Jokes API: run a request and draw the response]({{ site.baseurl }}/flask/api/easy/jokes-api/).
   Run each request, compare **Status** and **Data** with the Network tab, and
   watch the API UI draw the same response. For the same manual checks in VS
   Code, open `hacks/joke.http` beside `hacks/joke_api.py`.
2. [Jokes data: follow a joke into a JSON file]({{ site.baseurl }}/flask/api/easy/jokes-data).
   Open `hacks/jokes.py`. Does returning less data to the client mean the
   server reads less data from disk?

### Learning Objectives

You will build full stack with a backend focus: API endpoints that meet the
API contract and return data that meets the schema contract.

#### Create Flask Files

Plan, organize and code your files. Follow the Jokes files. Any file names and
folders work, even flat in `hacks/` like Jokes.

| Part | Jokes | Yours |
| --- | --- | --- |
| Data file | `instance/data/jokes.json` | a `.json` file |
| Data functions | `hacks/jokes.py` | a `.py` file |
| Routes | `hacks/joke_api.py`, prefix `/api/jokes` | a `.py` file, prefix `/api/(survey)` |
| Manual checks | `hacks/joke.http` | a `.http` file |

Register your API and data files in `main.py`.

#### Store Data

In your data functions file, follow `hacks/jokes.py`: it stores, reads and updates the
data file. In `main.py`, import your init function and call it inside
`with app.app_context():`, next to `initJokes()`. **Schema contract:** every
choice has:

- integer: `id`, unique identifier for the choice
- string: `name`, name of the choice
- integer: `up`, positive votes
- integer: `down`, negative votes

Stored data for an `ice_cream` survey:

```json
[
  {"id": 0, "name": "Mint chip", "up": 0, "down": 0},
  {"id": 1, "name": "Rocky road", "up": 0, "down": 0}
]
```

#### Create an API Contract

In your routes file, give your blueprint a unique name and replace `(survey)` with your survey name. The examples use choice id `0`.

| Method | Route | Success response (200) |
| --- | --- | --- |
| GET | `/api/(survey)/count` | An object with an integer `count`, e.g. `{"count": 5}` |
| GET | `/api/(survey)` | An array of choices |
| GET | `/api/(survey)/0` | One choice |
| PUT | `/api/(survey)/up/0` | The choice with `up` increased by one |
| PUT | `/api/(survey)/down/0` | The choice with `down` increased by one |

Keep the three reads public. Guard both PUT routes with `@token_required()`,
return 401 or 403 for a refused vote without changing the file, and answer 503 with
`storage_down` when the file cannot be written, as `_vote_response()` does.
Import and register each teammate's blueprint in `main.py` and deploy together.

#### Test Endpoints

Your `.http` file is a VS Code REST Client file. Select an environment whose
`baseUrl` is your team's deployed address, e.g.
`https://myproject.opencodingsociety.com`. Start it like this, with `@survey`
set to your survey name:

{% raw %}
```text
@survey = ice_cream

### Count choices - expect 200 and an object with an integer count
GET {{baseUrl}}/api/{{survey}}/count
Accept: application/json
```
{% endraw %}

Add the other four requests. As in `hacks/joke.http`, comment each with the
status and JSON shape you expect. Click **Send Request** to check each one by
hand. Start the hacks only after every check passes.

## Hack #1 (Weight: 30%): API Runner

**Test the API contract.** Each request must reach its method and path and get
the status in the API contract table.

### Set Your Team and Survey Once

Edit **only the two values** below. The starter uses the class example,
`flask` and `jokes`. Then **Save**.

{% capture survey_config -%}
// @provides SurveyConfig
const subdomain = 'flask'; // your team's subdomain, not a URL
const survey = 'jokes';    // your survey name, not a path

const pythonURI = `https://${subdomain}.opencodingsociety.com`;
const surveyURI = `${pythonURI}/api/${survey}`;
// @end SurveyConfig
{%- endcapture %}
{% include projects/runners/code.html runner_id="survey-config" language="javascript" code=survey_config height="160px" run="false" challenge="Dependency input: set your team's subdomain and your survey name, then Save. There is nothing to run here." %}

### Check Your Dependency

Click the update icon (<i class="fa-solid fa-arrows-rotate" aria-hidden="true"></i>) beside **SurveyConfig** to copy your saved settings here, then
**Run**. Every line should say `true`, and the URL should match your `.http` file.
If not, fix `SurveyConfig`, Save, and update again.

{% capture survey_check -%}
// @dependency SurveyConfig
throw new Error('Save SurveyConfig, then click the update icon beside SurveyConfig.');
// @end SurveyConfig
const subdomainOK = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(subdomain);
const surveyOK = /^[a-z][a-z0-9_]*$/i.test(survey);
console.log('Subdomain is one name, not a URL:', subdomainOK);
console.log('Survey is one name, not a path:', surveyOK);
console.log('SurveyConfig is correct:', subdomainOK && surveyOK);
console.log(`GET ${surveyURI}/count`);
{%- endcapture %}
{% include projects/runners/code.html runner_id="survey-check" language="javascript" code=survey_check height="240px" challenge="Dependency check: click the update icon, then Run. Is SurveyConfig correct, true or false?" %}

### Connect the Five Requests

Work through the five requests one at a time:

1. Select a request, then click the update icon beside **SurveyConfig**
   (hovering it says `Update SurveyConfig`).
   This copies the saved settings into **that request**.
2. Finish the chain the way the Jokes API Runner does: check `response.ok`,
   read the JSON, log a useful value (it shows under **Log**), and rethrow
   from `.catch` with a message.
3. Fill in `Trace:` with your route, resource method and data function.
   **Run**: **Status** must match the API contract and your `.http` file. Then
   **Save** before switching requests.

Changed a setting? Save `SurveyConfig`, then update and save each request again.

Reads need no login. Signed out, a PUT must return 401 or 403. To vote, sign in
to your team's backend in this browser (REST Client's login does not carry
over). Each successful PUT adds a real vote.

When all five pass, press **➕ Add to submission** on the API Runner.

<!-- API_RUNNER: Call each route of your voting list. | id: votes -->
```javascript
// @request GET count: Count the choices
// @dependency SurveyConfig
throw new Error('Save SurveyConfig, then click the update icon beside SurveyConfig.');
// @end SurveyConfig
// Trace: GET /api/(survey)/count -> _ReadCount.get() -> countVotes()
return fetch(`${surveyURI}/count`, {
  ...fetchOptions,
  method: 'GET',
})
  .then(response => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  })
  .then(data => {
    if (!Number.isInteger(data?.count) || data.count < 0) throw new Error('Expected a nonnegative integer count');
    console.log('Choices:', data.count);
  })
  .catch(error => {
    throw new Error(`Could not count the choices: ${error.message}`);
  });

// @request GET list: Read every choice
// @dependency SurveyConfig
throw new Error('Save SurveyConfig, then click the update icon beside SurveyConfig.');
// @end SurveyConfig
// Trace: GET /api/(survey) -> ? -> ?
// TODO: finish the chain like count, then show the choices with console.table(data).
return fetch(surveyURI, {
  ...fetchOptions,
  method: 'GET',
});

// @request GET one: Read choice 0
// @dependency SurveyConfig
throw new Error('Save SurveyConfig, then click the update icon beside SurveyConfig.');
// @end SurveyConfig
// Trace: GET /api/(survey)/0 -> ? -> ?
// TODO: finish the chain, then log the choice's name.
return fetch(`${surveyURI}/0`, {
  ...fetchOptions,
  method: 'GET',
});

// @request PUT up: Vote choice 0 up (sign in)
// @dependency SurveyConfig
throw new Error('Save SurveyConfig, then click the update icon beside SurveyConfig.');
// @end SurveyConfig
// Trace: PUT /api/(survey)/up/0 -> ? -> ?
// TODO: finish the chain, then log the new up count.
return fetch(`${surveyURI}/up/0`, {
  ...fetchOptions,
  method: 'PUT',
});

// @request PUT down: Vote choice 0 down (sign in)
// @dependency SurveyConfig
throw new Error('Save SurveyConfig, then click the update icon beside SurveyConfig.');
// @end SurveyConfig
// Trace: PUT /api/(survey)/down/0 -> ? -> ?
// TODO: finish the chain, then log the new down count.
return fetch(`${surveyURI}/down/0`, {
  ...fetchOptions,
  method: 'PUT',
});
```

## Hack #2 (Weight: 30%): API UI

**Test the schema contract.** The UI reads fields by name: `count`, `name`,
`up` and `down`. A missing or misnamed field draws blank or `undefined`.

Each request above has a section below with the same name. Raw JSON stays in
the API Runner; here you turn it into page elements, and each run draws again.
`count` and `up` are finished models. `list`, `one` and `down` start by
printing the raw JSON: replace that in each one.

- **list**: one row per choice with a bar for its share of up votes. Start from
  the Jokes list section and change `joke.joke` to `choice.name`, `haha` to
  `up`, and `boohoo` to `down`.
- **one**: a card with the name and both counts.
- **down**: the same pattern as `up`, for the down count.

Put fixed markup in `innerHTML` and text from the server in `textContent`, so
a name can never add HTML to the page.

Save each section once it draws what you want, then press
**➕ Add to submission** on the API UI.

<!-- API_UI: Turn each response into page elements. | for: votes -->
```javascript
// @request count
// Model: {"count": 5} becomes one large figure.
const figure = document.createElement('dl');
figure.className = 'ocs__readout ocs__readout--large';
figure.innerHTML = '<div class="ocs__readout-item"><dt>Choices</dt><dd></dd></div>';
figure.querySelector('dd').textContent = response.data.count;
outputElement.append(figure);

// @request list
// TODO: replace this raw JSON with one bar row per choice.
const raw = document.createElement('pre');
raw.textContent = JSON.stringify(response.data, null, 2);
outputElement.append(raw);

// @request one
// TODO: replace this raw JSON with a card showing the name and both counts.
const raw = document.createElement('pre');
raw.textContent = JSON.stringify(response.data, null, 2);
outputElement.append(raw);

// @request up
// Model: a refused vote shows the server's reason; a counted vote shows the updated choice.
if (!response.ok) {
  const note = document.createElement('p');
  note.className = 'ocs__callout';
  note.textContent = `${response.status}: ${response.data?.message ?? response.statusText}`;
  outputElement.append(note);
  return;
}
const card = document.createElement('article');
card.className = 'ocs__card';
card.innerHTML = `<p></p><dl class="ocs__readout">
  <div class="ocs__readout-item"><dt>👍 Up</dt><dd></dd></div></dl>`;
card.querySelector('p').textContent = response.data.name;
card.querySelector('dd').textContent = response.data.up;
outputElement.append(card);

// @request down
// TODO: replace this raw JSON with the same pattern as up, for the down count.
const raw = document.createElement('pre');
raw.textContent = JSON.stringify(response.data, null, 2);
outputElement.append(raw);
```

## Hack #3 (Weight: 20%): Data Functions

**Upload your support code** once Hacks #1 and #2 work. Push, open your data
functions file on GitHub, paste its link and **Save**, then press
**➕ Add to submission**.

Submit Code copies your files from GitHub, so push first. The repository must
be public, and a new push can take about 5 minutes to show.

{% include projects/runners/github-file.html file="data_functions.py" title="Data functions" runner_id="hacks-votes-py" challenge="Init, read all, read one, count, vote up and vote down." %}

## Hack #4 (Weight: 20%): Routes and Manual Checks

Paste the GitHub link to your routes file and your `.http` file, **Save** each,
then press **➕ Add to submission** on each.

{% include projects/runners/github-file.html file="routes.py" title="Routes" runner_id="hacks-vote-api-py" challenge="Five resources, PUT guarded by sign-in, 503 storage_down." %}

{% include projects/runners/github-file.html file="manual_checks.http" title="Manual checks" runner_id="hacks-vote-http" challenge="One request per route, each with its expected status and shape." %}
