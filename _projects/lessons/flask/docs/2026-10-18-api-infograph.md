---
layout: post
title: Flask APIs
tailwind: true
description: Read Flask APIs through jokes, users, and microblog examples using JavaScript and VS Code REST Client.
categories: [Flask, APIs]
courses:
  csp:
    week: 10
infoGraph: python_flask_api
permalink: /flask/api
breadcrumb: true
show_reading_time: false
lesson_group: Flask
---

{%- include tailwind/infograph.html maps=site.data.projects.flask -%}

## From Examples to Reading Flask Code

Follow the three lessons above in order. Start with JavaScript in the Jokes API
Runner and compare with VS Code REST Client. Follow each Flask handler to its
data or model call. The goal is to learn how to read the backend, not collect
separate tutorials for every API.

| Example | Read the Handler | Follow the Data Call |
| --- | --- | --- |
| [Easy API - Jokes]({{ site.baseurl }}/flask/api/easy) | `hacks/joke_api.py` | Functions in `hacks/jokes.py`, backed by a JSON file |
| [User API]({{ site.baseurl }}/flask/api/users) | `api/user.py` | User operations in `model/user.py` |
| [Microblog API]({{ site.baseurl }}/flask/api/microblog) | `api/microblog_api.py` | `MicroBlog` and `Topic` in `model/microblog.py` |

## The Reading Routine

1. Find the blueprint prefix and resource registration to identify the URL.
2. Locate the method handling the request and check authentication or permissions.
3. Identify input fields, query parameters, and validation failures.
4. Follow the data/model call far enough to explain its input and returned value.
5. Compare the handler's status and response structure with the API Runner or REST Client output.

After these three examples, use this routine to read additional APIs directly
in the Flask repository. API handlers and their registered routes are the
reference for current behavior. These lessons introduce model boundaries;
detailed SQLAlchemy relationships, schemas, SQL, migrations, and transactions
belong in a separate model/database series.

For setup and directory orientation, use the
[Flask structure guide]({{ site.baseurl }}/flask/anatomy). Other non-API
references remain in [Flask Topics]({{ site.baseurl }}/topics/?category=flask).
