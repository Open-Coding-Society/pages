---
layout: post
title: Runners Architecture
description: How interactive lesson exercises become editors, results and selected submission files.
categories: [Systems]
permalink: /systems/runners/architecture/
show_reading_time: false
---

## View and data source

A runner is part of the document, not a separate page. Its initial content
comes from lesson examples, notebook cells or front matter. Students edit
and save work in their browser. Activity runners read completed game levels
from Flask, and GitHub file runners save a link to a public file.

## From author to browser

1. The notebook converter emits Liquid includes. The Runners Jekyll plugin
   also reads API Runner and API UI declarations in Markdown, including
   converted notebooks and imported readings. It validates request IDs and
   pairs each response display with a request before Liquid renders the page.
2. Templates render the exercise and its controls, pass configuration from
   the site, and load modules under `assets/js/projects/runners/`. The shared
   editor handles saving, statistics and optional dependencies. A dependency
   copies a named block from a saved example on the same page.
3. Executors run the selected example. API requests use a browser worker;
   games use the selected GameEngine. Other systems can use executors
   directly, as Lesson Builder does for previews.

## From saved work to submission

The header scopes storage keys to the signed-in student or guest. The key
depends on the lesson and runner identity, not the JavaScript file location.
API examples save separately and also form one bundle for submission.

On code assignments, `readSubmission` waits for selected runners to finish
reading, checks that the work is saved under the student's account, and
returns the files and a manifest. It fetches linked GitHub files at that
point. The document's submission form handles delivery; Runners does not
create Gists or assign grades.

See the [authoring guide](https://github.com/Open-Coding-Society/pages/blob/main/_projects/systems/runners/README.md),
[Blogs]({{ site.baseurl }}/systems/blogs/architecture/) and
[Courses]({{ site.baseurl }}/systems/courses/architecture/).
