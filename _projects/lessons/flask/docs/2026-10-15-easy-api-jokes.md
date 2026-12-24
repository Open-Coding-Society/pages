---
layout: post
title: Easy API - Jokes
description: Trace the Jokes API, then build your own survey on your team's Flask server and submit your work individually.
permalink: /flask/api/easy
categories: [Flask, APIs]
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
survey for each teammate, such as `candy`, `ice_cream`, `stocks` or `cars`.
**Each student writes and submits their own voting implementation**, from the
Python functions and routes to the manual tests and browser UI.

The **subdomain** selects your team's server. The **survey** selects your API
on that server. Your team agrees on an **API contract** (methods, paths and
status codes) and a **response schema** (JSON fields and types). For example,
`GET /api/candy/count` and `GET /api/ice_cream/count` can return different
numbers, but both return an object with an integer `count`. That lets your
client switch surveys without changing how it reads the response.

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

You will build full stack with a backend focus: API endpoints that follow a
contract and return the expected schema to an API UI.

#### Create Flask Files

Plan, organize and code your files. The table maps `jokes` to an `ice_cream` example.

| Part | Jokes | Your survey |
| --- | --- | --- |
| Data file | `instance/data/jokes.json` | `instance/data/ice_cream.json` |
| Data functions | `hacks/jokes.py` | `hacks/ice_cream/votes.py` |
| Routes | `hacks/joke_api.py`, prefix `/api/jokes` | `hacks/ice_cream/vote_api.py`, prefix `/api/ice_cream` |
| Manual checks | `hacks/joke.http` | `hacks/ice_cream/vote.http` |

Register your API and data files in `main.py`.

#### Store Data

In your `votes.py`, follow `hacks/jokes.py`: it stores, reads and updates the
data file. In `main.py`, import your init function and call it inside
`with app.app_context():`, next to `initJokes()`. Every survey choice has:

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

In your `vote_api.py`, give your blueprint a unique name and replace `{survey}` with your survey name. The examples use choice id `0`.

| Method | Route | Success response (200) |
| --- | --- | --- |
| GET | `/api/{survey}/count` | An object with an integer `count`, e.g. `{"count": 5}` |
| GET | `/api/{survey}` | An array of choices |
| GET | `/api/{survey}/0` | One choice |
| PUT | `/api/{survey}/up/0` | The choice with `up` increased by one |
| PUT | `/api/{survey}/down/0` | The choice with `down` increased by one |

Keep the three reads public. Guard both PUT routes with `@token_required()`,
return 401 or 403 for a refused vote without changing the file, and answer 503 with
`storage_down` when the file cannot be written, as `_vote_response()` does.
Import and register each teammate's blueprint in `main.py` and deploy together.

#### Test Endpoints

`vote.http` is a VS Code REST Client file. Select an environment whose
`baseUrl` is your team's deployed address, e.g.
`https://myproject.opencodingsociety.com`. Start it like this, with `@survey`
set to your folder name, then add the other four requests. As in
`hacks/joke.http`, comment each with the status and JSON shape you expect.

Click **Send Request** to check each one by hand. Start the hacks only after
every check passes.

```text
@survey = ice_cream

### Count choices - expect 200 and an object with an integer count
GET {{baseUrl}}/api/{{survey}}/count
Accept: application/json
```

## Hack #1 (Weight: 20%): Data Functions

Paste the file below and Save. It is submitted under its own name.

{% include runners/file.html file="votes.py" runner_id="hacks-votes-py" challenge="Data functions: init, read all, read one, count, vote up and vote down." %}

## Hack #2 (Weight: 20%): Routes and Manual Checks

Paste both files and Save.

{% include runners/file.html file="vote_api.py" runner_id="hacks-vote-api-py" challenge="Routes: five resources, PUT guarded by sign-in, 503 storage_down." %}

{% include runners/file.html file="vote.http" runner_id="hacks-vote-http" challenge="Manual checks: one request per route, each with its expected status and shape." %}

## Hack #3 (Weight: 30%): API Runner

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
{% include runners/code.html runner_id="survey-config" language="javascript" code=survey_config height="160px" run="false" challenge="Dependency input: set your team's subdomain and your survey name, then Save. There is nothing to run here." %}

### Check Your Dependency

Click the update icon (<i class="fa-solid fa-arrows-rotate" aria-hidden="true"></i>) beside **Dependencies** to copy your saved `SurveyConfig` here, then
**Run**. Every line should say `true`, and the URL should match `vote.http`.
If not, fix `SurveyConfig`, Save, and update again.

{% capture survey_check -%}
// @dependency SurveyConfig
throw new Error('Save SurveyConfig, then click the update icon beside Dependencies.');
// @end SurveyConfig
const subdomainOK = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(subdomain);
const surveyOK = /^[a-z][a-z0-9_]*$/i.test(survey);
console.log('Subdomain is one name, not a URL:', subdomainOK);
console.log('Survey is one name, not a path:', surveyOK);
console.log('SurveyConfig is correct:', subdomainOK && surveyOK);
console.log(`GET ${surveyURI}/count`);
{%- endcapture %}
{% include runners/code.html runner_id="survey-check" language="javascript" code=survey_check height="240px" challenge="Dependency check: click the update icon, then Run. Is SurveyConfig correct, true or false?" %}

### Connect the Five Requests

Work through the five requests one at a time:

1. Select a request, then click the update icon beside **Dependencies**
   (hovering it says `Update SurveyConfig`).
   This copies the saved settings into **that request**.
2. Finish the chain the way the Jokes API Runner does: check `response.ok`,
   read the JSON, log a useful value (it shows under **Log**), and rethrow
   from `.catch` with a message.
3. Fill in `Trace:` with your route, resource method and data function.
   **Run** and compare **Status** and **Data** with `vote.http`, then **Save**
   before switching requests.

If you change either setting, save `SurveyConfig` again, then update and save
each request. The copies do not change automatically.

The three reads send no cookies. Before either PUT, check the target and
sign in for your team's backend in the browser. REST Client and your browser
do not share a login. Each successful PUT adds a real vote.

<!-- API_RUNNER: Call each route of your voting list. | id: votes -->
```javascript
// @request GET count: Count the choices
// @dependency SurveyConfig
throw new Error('Save SurveyConfig, then click the update icon beside Dependencies.');
// @end SurveyConfig
// Trace: GET /api/{survey}/count -> _ReadCount.get() in vote_api.py -> countVotes() in votes.py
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
throw new Error('Save SurveyConfig, then click the update icon beside Dependencies.');
// @end SurveyConfig
// Trace: GET /api/{survey} -> ? -> ?
// TODO: finish the chain like count, then show the choices with console.table(data).
return fetch(surveyURI, {
  ...fetchOptions,
  method: 'GET',
});

// @request GET one: Read choice 0
// @dependency SurveyConfig
throw new Error('Save SurveyConfig, then click the update icon beside Dependencies.');
// @end SurveyConfig
// Trace: GET /api/{survey}/0 -> ? -> ?
// TODO: finish the chain, then log the choice's name.
return fetch(`${surveyURI}/0`, {
  ...fetchOptions,
  method: 'GET',
});

// @request PUT up: Vote choice 0 up (sign in)
// @dependency SurveyConfig
throw new Error('Save SurveyConfig, then click the update icon beside Dependencies.');
// @end SurveyConfig
// Trace: PUT /api/{survey}/up/0 -> ? -> ?
// TODO: finish the chain, then log the new up count.
return fetch(`${surveyURI}/up/0`, {
  ...fetchOptions,
  method: 'PUT',
});

// @request PUT down: Vote choice 0 down (sign in)
// @dependency SurveyConfig
throw new Error('Save SurveyConfig, then click the update icon beside Dependencies.');
// @end SurveyConfig
// Trace: PUT /api/{survey}/down/0 -> ? -> ?
// TODO: finish the chain, then log the new down count.
return fetch(`${surveyURI}/down/0`, {
  ...fetchOptions,
  method: 'PUT',
});
```

## Hack #4 (Weight: 30%): API UI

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

Save each section once it draws what you want.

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

## Submit Your Code

**Submit individually from your own account** on the deployed lesson page.
Your submission covers only your survey, not the team repository. A teammate's
submission does not count for you.

1. Save your `votes.py`, `vote_api.py` and `vote.http`, all five API requests
   and all five UI sections on this page.
2. Press **➕ Add to submission** on your three files, the **API Runner** and
   the **API UI**. Leave the two `SurveyConfig` cells unselected: each saved
   request already includes its copy.
3. Check that you have **five selections**, then press **Submit Code** to
   send your work in one Gist.

### Checklist

- [ ] My `votes.py` creates my survey's JSON file once and reads, counts and votes.
- [ ] Five routes answer as the API contract says, and both votes need sign-in.
- [ ] My `vote.http` checks all five routes on our deployed backend.
- [ ] Every saved request uses my `SurveyConfig`, a finished chain and a filled-in `Trace:` line.
- [ ] Every API UI section draws page elements, and a refused vote shows the server's reason.
- [ ] I selected only my own files, API Runner and API UI and submitted from my account.

## Next

Read the [User API]({{ site.baseurl }}/flask/api/users) to add authentication
and a database-backed model boundary.
