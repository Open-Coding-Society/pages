---
layout: post
title: Frontend UI
description: A short reference for connecting a frontend to Spring Boot.
permalink: /java/spring/ui/
courses: {'csa': {'week': 4}}
categories: [Java, Spring]
lesson_group: "cs112"
articulation: {"institution":"MiraCosta College","course":"CS112"}
---

## Choose Where to Serve Your UI

Both options in [Java Spring Hacks]({{ site.baseurl }}/java/spring/hacks/) use the same Spring REST API.

### Option A: GitHub Pages and Spring on two domains

In your Pages project, set `javaURI` in `config.js` to your deployed Spring origin. Import `javaURI` and `fetchOptions` from that file to call the API and render its JSON response.

```javascript
const response = await fetch(`${javaURI}/api/choices`, { ...fetchOptions, method: 'GET' });
if (!response.ok) throw new Error(`HTTP ${response.status}`);
const data = await response.json();
```

The `/api/*` endpoints use `SecurityConfig.java` with `Order(1)`. CORS must allow the GitHub Pages origin.

### Option B: Thymeleaf and Spring on one domain

Serve a Thymeleaf template from `/mvc/choices` with `@Controller`. The page can call `/api/choices` with a relative URL because the REST controller is on the same host. The MVC filter chain (`MvcSecurityConfig.java`, `Order(2)`) handles the page and its forms, not the JSON API.

- [MDN: Using Fetch](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch)
- [Thymeleaf documentation](https://www.thymeleaf.org/documentation.html)
