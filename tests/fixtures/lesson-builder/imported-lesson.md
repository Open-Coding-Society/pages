---
layout: post
title: Variables, Imported From Markdown
description: A Markdown lesson opened in the Lesson Builder and saved as a notebook.
categories: [JavaScript, Lesson-Building]
permalink: /lesson-builder/fixtures/imported-lesson/
author: Lesson Builder
lesson_status: draft
hide: true
---

## 1. Opening Question

Answer before you read on.

<!-- REFLECTION_RUNNER: What is a variable, in your own words? | id: imported-opening -->

## 2. Reference

A variable is a name for a value.

```js
let score = 0; // an example, not a runner
```

## 3. Code Examples

```js
// CODE_RUNNER: Run it, then change the score
let score = 0;
score = score + 10;
console.log(score);
```

```python
# CODE_RUNNER: Run it in Python
score = 0
print(score + 10)
```

```html
<!-- UI_RUNNER: A score card -->
<div class="ocs__card">Score: 10</div>
```

### Hack #1 (Weight: 50%): MCQ Check

<!-- MCQ_RUNNER: Variables Check | id: imported-mcq -->
```json
[
  {"q": "Which keyword makes a variable you can change?", "choices": ["const", "let"], "answer": 1, "why": "let can be reassigned."}
]
```

### Hack #2 (Weight: 50%): Reflection

<!-- REFLECTION_RUNNER: When would you use const? | id: imported-reflection -->
