---
layout: post
title: Easy API - Jokes
description: Use JavaScript fetch to read a small Flask API and trace the response to its JSON file.
permalink: /python/flask/api/jokes
categories: [Flask, Python]
lesson_group: Flask
toc: true
---

[Flask API learning path]({{ site.baseurl }}/python/flask/api)

## Start with two reads

Can you count the jokes without downloading the whole list? Open your browser's
developer tools and follow these two guides in order:

1. [Jokes API: follow your first Flask request]({{ site.baseurl }}/flask/hacks/jokes-api/).
   Use the API Runner to count the jokes and read the list. Compare **Status**
   and **Data** with the Network tab. For the same manual checks in VS Code,
   open `hacks/joke.http` beside `hacks/joke.py`.
2. [Jokes data: follow a joke into a JSON file]({{ site.baseurl }}/flask/hacks/jokes-data/).
   Open `hacks/jokes.py`. Does returning less data to the client mean the
   server reads less data from disk?

## Explain Your Trace

Use your existing project discussion to identify the handler for each read,
show its response shape, and point to the data function it calls. Next, read
the [User API]({{ site.baseurl }}/flask/api/users) to add authentication
and a database-backed model boundary.
