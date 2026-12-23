---
layout: post
title: Easy API - Jokes
description: Read a small Flask API, send REST Client requests, and follow its file-backed data calls.
permalink: /python/flask/api/jokes
categories: [Flask, Python, APIs]
lesson_group: Flask
toc: true
---

[Flask API learning path]({{ site.baseurl }}/python/flask/api)

## Start with two reads

Can you count the jokes without downloading the whole list? Open the Flask
repository in VS Code and follow these two guides in order:

1. [Jokes API: follow your first Flask request]({{ site.baseurl }}/flask/hacks/jokes-api/).
   Open `hacks/joke.http` beside `hacks/joke.py`. Use REST Client for two
   manual checks against your local server: count the jokes, then read the list.
2. [Jokes data: follow a joke into a JSON file]({{ site.baseurl }}/flask/hacks/jokes-data/).
   Open `hacks/jokes.py`. Does returning less data to the client mean the
   server reads less data from disk?

## Explain Your Trace

Use your existing project discussion to identify the handler for each read,
show its response shape, and point to the data function it calls. Next, read
the [User API]({{ site.baseurl }}/flask/api/users) to add authentication
and a database-backed model boundary.
