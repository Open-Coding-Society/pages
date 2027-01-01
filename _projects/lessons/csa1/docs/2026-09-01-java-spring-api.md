---
layout: post
title: API Controller
description: A short reference for Spring REST controllers and API endpoints.
permalink: /java/spring/api/
courses: {'csa': {'week': 4}}
categories: [Java, Spring]
lesson_group: "csa1"
---

## REST API Controller

Both deployment options in [Java Spring Hacks]({{ site.baseurl }}/java/spring/hacks/) use a REST controller. The UI can call it from a separate GitHub Pages domain or from a Thymeleaf page on the Spring domain.

- `@RestController` returns response data as JSON.
- `@RequestMapping("/api/choices")` sets the base path for the survey.
- `@GetMapping`, `@PostMapping`, `@PutMapping`, and `@DeleteMapping` define HTTP operations.
- `ResponseEntity<T>` combines a typed response body with an HTTP status.

```java
@RestController
@RequestMapping("/api/choices")
public class ChoiceApiController {
    private final ChoiceJpaRepository repository;

    public ChoiceApiController(ChoiceJpaRepository repository) {
        this.repository = repository;
    }

    @GetMapping
    public ResponseEntity<List<Choice>> getAll() {
        return ResponseEntity.ok(repository.findAll());
    }
}
```

The `/api/*` filter chain is configured in `SecurityConfig.java` with `Order(1)`. Allow credentialed requests from the class API Runner and, for Option A, your GitHub Pages origin through CORS. In Option B, a separate `/mvc/*` controller serves the HTML.

- [Spring REST guide](https://spring.io/guides/gs/rest-service/)
- [Java Spring Hacks]({{ site.baseurl }}/java/spring/hacks/)
