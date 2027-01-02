---
layout: post
title: Java Spring Hacks - Build and Deploy Your Own Full Stack
description: Build and deploy a Java feature with a POJO, JPA repository, REST API and UI. Submit your own working code.
permalink: /java/spring/hacks/
courses: {'csa': {'week': 3}}
categories: [Java, Spring]
lesson_group: "csa1"
api_team_runner: spring-stack
breadcrumb: true
toc: true
assignment: true
assignment_submission_type: code
assignment_creator_uids:
  - "jm1021"
points: 1.0
---

[Spring introduction]({{ site.baseurl }}/java/spring/intro/) |
[Project anatomy]({{ site.baseurl }}/java/spring/anatomy)

## Overview: One Feature You Own

**Change a record on your live site. Reload. What Java code made the change stick?**

Create a personal repository from [OCS Spring](https://github.com/Open-Coding-Society/spring)
with **Use this template**. Clone it and follow the
[first-run instructions](https://github.com/Open-Coding-Society/spring#first-run-on-a-fresh-checkout).
Choose **one** feature:

- Adapt the [Easy API]({{ site.baseurl }}/flask/api/easy) voting survey to Java.
- Design your own feature or reuse one you already wrote.
- Use an OCS contribution. Link your pull request (PR) and identify your code.

All three choices require your own POJO, JPA repository, REST API and UI.
Build any missing layers, then deploy and submit **individually**.

### Review the Spring Jokes Example

In [Jokes]({{ site.baseurl }}/java/spring/jokes), click **HaHa**.
`POST /api/jokes/like/{id}` calls `setLike`: find the joke, increment `haha`,
save. Reload and find that ID in `GET /api/jokes/`.

| Layer | Spring Jokes source | Survey example |
| --- | --- | --- |
| [POJO]({{ site.baseurl }}/java/spring/pojo/) | [Jokes.java](https://github.com/Open-Coding-Society/spring/blob/master/src/main/java/com/open/spring/mvc/jokes/Jokes.java) | Each `Choice` owns its vote counts. `choice.voteUp()` changes only that choice. |
| [JPA]({{ site.baseurl }}/java/spring/jpa/) | [JokesJpaRepository.java](https://github.com/Open-Coding-Society/spring/blob/master/src/main/java/com/open/spring/mvc/jokes/JokesJpaRepository.java) | Extend `JpaRepository<Choice, Long>` to find and save choices. |
| [API]({{ site.baseurl }}/java/spring/api/) | [JokesApiController.java](https://github.com/Open-Coding-Society/spring/blob/master/src/main/java/com/open/spring/mvc/jokes/JokesApiController.java) | A `@RestController` returns JSON and HTTP status codes. |
| [UI]({{ site.baseurl }}/java/spring/ui/) | [Jokes frontend](https://github.com/Open-Coding-Society/pages/blob/main/hacks/api-usage/jokes_spring.md) | Display choices, send a vote and show the result. |

Add your package under `src/main/java/com/open/spring/mvc/`. Create and seed
your SQLite table: `ddl-auto=none` means startup won't create it for you.
See the [Announcement table initializer and service]({{ site.baseurl }}/spring/announcement-architecture/).

### Define Your API and Schema

**Survey schema:** an integer ID, a string name and two integer vote counts.

```json
{"id": 7, "name": "Mint chip", "up": 3, "down": 1}
```

| Method | Survey API contract | Success (200) |
| --- | --- | --- |
| GET | `/api/choices/count` | `{"count": 5}` |
| GET | `/api/choices` | Array of choices |
| GET | `/api/choices/7` | Choice 7 |
| PUT | `/api/choices/up/7` | Saved choice with `up` increased by one |
| PUT | `/api/choices/down/7` | Saved choice with `down` increased by one |

Use a real ID, not an array index. Unlike Jokes, this survey uses PUT for
votes. In `SecurityConfig.java`, make only non-sensitive survey GETs public.
Require sign-in for PUT. Reject unauthorized votes (401/403) and missing
IDs (404) without changing data.

**Other features:** use your own routes and fields. Checking out a book,
for example, sets `available` to `false`. Refuse a second checkout.

### Deploy Your Full Stack

**Deployment is required.** Request **AWS Route 53** names from your teacher.
Run your Spring build on the assigned port with persistent storage. Point
your backend name (e.g. `scoop-api.opencodingsociety.com`) at the server
and configure the HTTPS reverse proxy to forward to that port.

#### Option A: GitHub Pages + Spring Boot (two domains)

Set a **second** name, `scoop.opencodingsociety.com`, as your Pages custom
domain. Point its CNAME to `your-username.github.io` and enable HTTPS.
Have the UI call `https://scoop-api.opencodingsociety.com`.

#### Option B: Spring MVC + Thymeleaf (one backend domain)

On the Spring domain, serve `/mvc/choices` with `@Controller` and Thymeleaf.
Call the JSON REST API at `/api/choices` on that same host.

**Both:** verify the request URL in the Network tab. Spring CORS must allow
credentialed calls from `https://pages.opencodingsociety.com` for the runner
and from your frontend for Option A.

### Test the Deployment with VS Code REST Client

Set `baseUrl` to your deployed backend. Example `.http` file (replace the
links and observations):

{% raw %}
```text
# Option A
# UI: https://scoop.opencodingsociety.com/
# API: https://scoop-api.opencodingsociety.com/api/choices
# Spring repo:
# UI source:
# My work and PR (if any):
# UI check: record 7 showed 3 up votes, then 4 after voting and reloading.

@itemId = 7

### Expect 200 and one choice. Observed: 200, up = 3.
GET {{baseUrl}}/api/choices/{{itemId}}
Accept: application/json
```
{% endraw %}

Add one request per route. Click **Send Request** and note the expected
and actual status and JSON fields. Try a signed-out write, then follow the
[REST Client sign-in example](https://github.com/Open-Coding-Society/spring/blob/master/api/announcement.http)
with a test account. Repeat the write and read back the same ID.
Never submit passwords, cookies, tokens or private data.

## Hack #1 (Weight: 30%): API Runner

Test all five deployed routes or your feature's equivalent. Check status
and JSON, log a value and trace one write through the controller, POJO
and JPA. Verify it with a fresh GET.

This runner supports public GET and authenticated PUT. If your API differs,
keep its access rules and use the alternate boxes under Hack #2 for equal credit.

Run and save on this site, not localhost. Use a browser profile signed out
of class services. For PUT, sign in at your Spring domain's `/login` with
your test account. REST Client's login is separate.

**Save** your backend label (`scoop-api`), resource and record ID below.

{% capture spring_config -%}
// @provides SpringConfig
const subdomain = ''; // Your assigned backend label, not a URL
const resource = 'choices';
const itemId = 7;
if (!subdomain) throw new Error('Enter your Spring backend label in SpringConfig.');
const javaURI = `https://${subdomain}.opencodingsociety.com`;
const api = `${javaURI}/api/${resource}`;
// @end SpringConfig
{%- endcapture %}
{% include projects/runners/code.html runner_id="spring-config" language="javascript" code=spring_config height="210px" run="false" challenge="SpringConfig: save, but do not submit." %}

For **each request**, click the update icon beside **SpringConfig**.
Finish the TODOs and `Trace:` using `count` as a model. **Run**, compare
with REST Client and **Save** before switching. Repeat after config changes.
Each successful PUT casts a vote.

<!-- API_RUNNER: Test your deployed Spring API. | id: spring-stack -->
```javascript
// @request GET count: Count records
// @dependency SpringConfig
throw new Error('Save SpringConfig, then update this request.');
// @end SpringConfig
// Trace: GET /api/choices/count -> ChoiceApiController.count() -> ChoiceJpaRepository.count()
const response = await fetch(`${api}/count`, { ...fetchOptions, method: 'GET' });
if (!response.ok) throw new Error(`HTTP ${response.status}`);
const data = await response.json();
if (!Number.isInteger(data?.count) || data.count < 0) throw new Error('Expected a nonnegative count');
console.log('Choices:', data.count);

// @request GET list: List records
// @dependency SpringConfig
throw new Error('Save SpringConfig, then update this request.');
// @end SpringConfig
// TODO: Check the response and use console.table to find an ID.
return fetch(api, { ...fetchOptions, method: 'GET' });

// @request GET one: Read one record
// @dependency SpringConfig
throw new Error('Save SpringConfig, then update this request.');
// @end SpringConfig
// TODO: Check the response and log the fields you expect to change.
return fetch(`${api}/${itemId}`, { ...fetchOptions, method: 'GET' });

// @request PUT up: Vote up
// @dependency SpringConfig
throw new Error('Save SpringConfig, then update this request.');
// @end SpringConfig
// Trace: PUT ... -> controller method -> repository lookup -> POJO change -> save
const response = await fetch(`${api}/up/${itemId}`, { ...fetchOptions, method: 'PUT' });
if (!response.ok) throw new Error(`HTTP ${response.status}`);
const choice = await response.json();
console.log(choice.name, 'Up:', choice.up);

// @request PUT down: Vote down
// @dependency SpringConfig
throw new Error('Save SpringConfig, then update this request.');
// @end SpringConfig
// TODO: Check the response and log the updated value.
return fetch(`${api}/down/${itemId}`, { ...fetchOptions, method: 'PUT' });
```

## Hack #2 (Weight: 30%): API UI

Your **deployed UI** must let users read, change and reload saved data.
Show refusals clearly. Record the UI and API URLs (two hosts for A, one
for B) and what you saw after reloading in your `.http` file. Submit the
matching API UI sections or your equivalent view code.

The preview doesn't replace your site. Follow `count` and `up` to turn raw
JSON into a list, detail card and updated result. Use `textContent` for
server data. Run each matching request and **Save** each UI section.

<!-- API_UI: Draw your API responses. | for: spring-stack -->
```javascript
// @request count
outputElement.textContent = response.ok
  ? `Choices: ${response.data.count}`
  : `Could not count choices (HTTP ${response.status}).`;

// @request list
// TODO: Show one row per choice with its name and both vote counts.
outputElement.textContent = JSON.stringify(response.data);

// @request one
// TODO: Show the selected record's ID and values. Compare before and after.
outputElement.textContent = JSON.stringify(response.data);

// @request up
if (!response.ok) {
  outputElement.textContent = `Vote not saved (HTTP ${response.status}).`;
  return;
}
const card = document.createElement('article');
card.className = 'ocs__card';
card.textContent = `${response.data.name} now has ${response.data.up} up votes.`;
outputElement.append(card);

// @request down
// TODO: Show the saved down count or explain why the change was refused.
outputElement.textContent = JSON.stringify(response.data);
```

### Alternate Source Boxes

Only for incompatible API contracts: paste your deployed code **instead of**
the two runners above. Same grading, same live checks.

{% include projects/runners/file.html file="ApiClient.js" runner_id="spring-client" challenge="Hack #1 alternative: requests, checks and write trace." %}

{% include projects/runners/file.html file="FeatureView.html" runner_id="spring-view" challenge="Hack #2 alternative: UI actions, rendering and errors." %}

## Hack #3 (Weight: 20%): POJO and JPA Repository

Write a [POJO]({{ site.baseurl }}/java/spring/pojo/) with private typed fields,
a parameterized constructor using `this`, a getter and an instance method
that changes state, such as `voteUp()`. If Lombok generates the constructor
or getter in existing work, write the equivalent Java in `.http` comments.

Submit that `@Entity` with an `@Id` and a public or protected no-argument
constructor, plus a `JpaRepository` with matching entity and ID types.
In your Hack #1 trace, name the instance method, changed field and repository calls.

For Hacks #3 and #4, **Submit Code** copies your files from public GitHub.
Push first, paste each file's link and **Save**. Match extensions, not names.
New pushes can take five minutes to appear.

{% include projects/runners/github-file.html file="Choice.java" runner_id="spring-entity" challenge="Your Java class with behavior and JPA mapping." %}

{% include projects/runners/github-file.html file="ChoiceJpaRepository.java" runner_id="spring-repository" challenge="Match the entity and ID types." %}

## Hack #4 (Weight: 20%): REST Controller and Manual Checks

Submit your REST controller and `.http` file. Match each mapping to a
request with expected and actual status and JSON. Include the deployment
option, live URLs, source links, your contribution and PR if applicable.
Record a refusal and a successful change with before and after values for the same ID.

{% include projects/runners/github-file.html file="ChoiceApiController.java" runner_id="spring-controller" challenge="Read and write mappings and error responses." %}

{% include projects/runners/github-file.html file="choices.http" runner_id="spring-checks" challenge="Live checks with expected and observed results." %}

## Submit Your Work (1 Point)

Sign out of your test app and sign in here with your own class account.
**Save** and press **Add to submission** on six items:
API Runner and API UI (or both alternate boxes), three Java files and one
`.http` file. Leave out `SpringConfig`. Press **Submit Code**.
