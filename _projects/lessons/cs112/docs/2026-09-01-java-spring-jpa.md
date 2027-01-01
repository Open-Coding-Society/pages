---
layout: post
title: Java Persistence API (JPA)
description: A short reference for persisting Spring entities with JPA and SQLite.
permalink: /java/spring/jpa/
courses: {'csa': {'week': 4}}
categories: [Java, Spring]
lesson_group: "cs112"
articulation: {"institution":"MiraCosta College","course":"CS112"}
---

## JPA Repository

JPA maps an `@Entity` class to a database table. A repository gives a controller standard create, read, update, and delete operations without writing common SQL.

```java
public interface ChoiceJpaRepository extends JpaRepository<Choice, Long> {
    List<Choice> findByNameIgnoreCase(String name);
}
```

[`Choice`]({{ site.baseurl }}/java/spring/pojo/) is the entity type and `Long` is the type of its `@Id`. `findAll()`, `findById(id)`, `save(entity)`, and `deleteById(id)` are supplied by `JpaRepository`; a method such as `findByNameIgnoreCase` is a derived query.

For [Java Spring Hacks]({{ site.baseurl }}/java/spring/hacks/), inspect your table in `volumes/sqlite.db`. The starter uses `ddl-auto=none`, so restarting does not apply entity changes. See the [Announcement initializer]({{ site.baseurl }}/spring/announcement-architecture/) for creating a missing table. Use a migration for an existing table.

- [Spring Data JPA reference](https://docs.spring.io/spring-data/jpa/reference/)
