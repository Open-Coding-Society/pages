---
layout: post
title: Easy API - Jokes
description: Trace the Jokes API, then build your own Flask voting list and submit its files, API Runner and API UI.
permalink: /flask/api/easy
categories: [Flask, APIs]
lesson_group: Flask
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

Jokes is one of the smallest complete API stacks in Flask: a file, a few Python
functions, one blueprint, and persistent votes. In this assignment you will build the same
style for a list you care about (ie favorite cars, ice cream flavors,
preferred stocks) and connect it to this page.

### Remember the Jokes Example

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

By the end of this assignment, you will:

1. **Store data** in a file and read or update it through Python functions.
2. **Expose those functions** as REST routes with a Flask blueprint.
3. **Check each route** with manual checks before writing a client.
4. **Call each route** with a JavaScript `fetch` chain.
5. **Turn raw JSON into page elements** that update when a request answers.

### Your Data Object

Pick one topic. Every choice has the same four fields, so the starter UI can
draw any topic:

```json
[
  {"id": 0, "name": "Mint chip", "up": 0, "down": 0},
  {"id": 1, "name": "Rocky road", "up": 0, "down": 0}
]
```

Use these names whatever your topic, so each part matches its Jokes model:

| Part | Jokes | Your list |
| --- | --- | --- |
| Data file | `instance/data/jokes.json` | `instance/data/votes.json` |
| Data functions | `hacks/jokes.py` | `hacks/votes.py` |
| Routes | `hacks/joke_api.py`, prefix `/api/jokes` | `hacks/vote_api.py`, prefix `/api/votes` |
| Manual checks | `hacks/joke.http` | `hacks/vote.http` |

## Hack #1 (Weight: 20%): Data Functions

In `hacks/votes.py`, follow `hacks/jokes.py`:

- A starter list of at least five names, and an init function that writes the
  JSON file only when it does not exist yet, with `up` and `down` set to 0.
- Functions that return every choice, one choice by id, and the count.
- Vote functions for up and down that update the file under an exclusive lock,
  as `_vote_joke()` does.

Call your init function in `main.py` inside `with app.app_context():`, next to
`initJokes()`.

Paste the file below and Save. It is submitted under its own name.

{% include runners/file.html file="hacks/votes.py" challenge="Data functions: init, read all, read one, count, vote up and vote down." %}

## Hack #2 (Weight: 20%): Routes and Manual Checks

In `hacks/vote_api.py`, follow `hacks/joke_api.py` and register five routes:

| Method | Route | Returns |
| --- | --- | --- |
| GET | `/api/votes/count` | `{"count": 5}` |
| GET | `/api/votes` | every choice |
| GET | `/api/votes/0` | one choice |
| PUT | `/api/votes/up/0` | the updated choice |
| PUT | `/api/votes/down/0` | the updated choice |

Guard both PUT routes with `@token_required()`, and answer 503 with
`storage_down` when the file cannot be written, as `_vote_response()` does.
Import and register the blueprint in `main.py`.

Write `hacks/vote.http` with one request per route. Copy the comments in
`hacks/joke.http`: each says what status and shape to expect. These are manual
checks, not automated tests: you send each request and read the answer.

Paste both files and Save.

{% include runners/file.html file="hacks/vote_api.py" challenge="Routes: five resources, PUT guarded by sign-in, 503 storage_down." %}

{% include runners/file.html file="hacks/vote.http" challenge="Manual checks: one request per route, each with its expected status and shape." %}

## Hack #3 (Weight: 30%): API Runner

Run Pages on localhost with your Flask backend. The requests below are marked
local: on the deployed site you can edit and save them, but **Run** stays off.
Sign in before you vote.

In every request:

1. Change `votes` in the address to your route prefix.
2. Finish the chain the way the Jokes API Runner does: check `response.ok`,
   read the JSON, log a useful value (it shows under **Log**), and rethrow
   from `.catch` with a message.
3. Fill in the `Trace:` line with your route, the resource method in your
   routes module, and the function it calls in your data module. The trace is
   how a reader of your submission sees your backend.

Run each request until it works, then Save.

<!-- API_RUNNER: Call each route of your voting list. | id: votes -->
```javascript
// @request GET count [local]: Count the choices
// Trace: GET /api/votes/count -> _ReadCount.get() in hacks/vote_api.py -> countVotes() in hacks/votes.py
return fetch(`${pythonURI}/api/votes/count`, {
  ...fetchOptions,
  method: 'GET',
})
  .then(response => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  })
  .then(data => console.log('Choices:', data.count))
  .catch(error => {
    throw new Error(`Could not count the choices: ${error.message}`);
  });

// @request GET list [local]: Read every choice
// Trace: GET /api/votes -> ? -> ?
// TODO: finish the chain like count, then show the choices with console.table(data).
return fetch(`${pythonURI}/api/votes`, {
  ...fetchOptions,
  method: 'GET',
});

// @request GET one [local]: Read choice 0
// Trace: GET /api/votes/0 -> ? -> ?
// TODO: finish the chain, then log the choice's name.
return fetch(`${pythonURI}/api/votes/0`, {
  ...fetchOptions,
  method: 'GET',
});

// @request PUT up [local]: Vote choice 0 up (sign in)
// Trace: PUT /api/votes/up/0 -> ? -> ?
// TODO: finish the chain, then log the new up count.
return fetch(`${pythonURI}/api/votes/up/0`, {
  ...fetchOptions,
  method: 'PUT',
});

// @request PUT down [local]: Vote choice 0 down (sign in)
// Trace: PUT /api/votes/down/0 -> ? -> ?
// TODO: finish the chain, then log the new down count.
return fetch(`${pythonURI}/api/votes/down/0`, {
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

Submit from the deployed page: work saved on localhost stays on localhost.

1. Save your three files, every request and every section. Only saved work is
   submitted.
2. Press **➕ Add to submission** on the three files, the API Runner and the
   API UI.
3. Press **Submit Code**. One Gist holds your files and your code.

### Checklist

- [ ] `hacks/votes.py` creates the JSON file once and reads, counts and votes.
- [ ] Five routes answer as the table in Hack #2 says, and both votes need sign-in.
- [ ] `hacks/vote.http` has one manual check per route.
- [ ] Every request uses your prefix, a finished chain and a filled-in `Trace:` line.
- [ ] Every API UI section draws page elements, and a refused vote shows the server's reason.

## Next

Read the [User API]({{ site.baseurl }}/flask/api/users) to add authentication
and a database-backed model boundary.
