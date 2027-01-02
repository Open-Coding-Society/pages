---
layout: post
title: Plain Old Java Objects (POJO)
description: Write and test a Java class with private fields, a constructor and methods, then map it to a database table with JPA.
permalink: /java/spring/pojo/
categories: [Java, Spring]
courses: {'csa': {'week': 4}}
lesson_group: "cs112"
articulation: {"institution":"MiraCosta College","course":"CS112"}
codemirror: true
---

## Who owns the vote count?

A **Plain Old Java Object (POJO)** is an ordinary Java object. In the
[Spring Hacks survey]({{ site.baseurl }}/java/spring/hacks/), each `Choice`
keeps its own votes. You can test that rule before starting Spring or
connecting to a database.

**Predict:** If you vote for Mint chip, what happens to Vanilla's count?
Read `Choice` first, then run `Main` to check your prediction.

{% capture choice_example -%}
public class Main {
    public static void main(String[] args) {
        Choice mint = new Choice("Mint chip");
        Choice vanilla = new Choice("Vanilla");

        System.out.println(mint.getName() + " / " + vanilla.getName());
        System.out.println("Before: " + mint.getUp() + " / " + vanilla.getUp());
        mint.voteUp();
        System.out.println("After:  " + mint.getUp() + " / " + vanilla.getUp());
    }
}

class Choice {
    private String name;
    private int up;

    public Choice(String name) {
        this.name = name;
        this.up = 0;
    }

    public String getName() {
        return name;
    }

    public int getUp() {
        return up;
    }

    public void voteUp() {
        up++;
    }
}
{%- endcapture %}
{% include projects/runners/code.html runner_id="choice-pojo" language="java" code=choice_example challenge="Vote for one choice. Check both objects before and after." %}

The counts go from `0 / 0` to `1 / 0`. Each `new Choice(...)` creates a
separate object. Only `mint` receives the call to `voteUp()`.

| Part of the class | What it does |
| --- | --- |
| [Private instance variables]({{ site.baseurl }}/csa/unit_03/3_3) | Each choice has its own `name` and `up`. Code in `Main` cannot assign `mint.up` directly. |
| [Constructor]({{ site.baseurl }}/csa/unit_03/3_4) | `Choice(String name)` initializes a new choice. In `this.name = name`, [`this.name`]({{ site.baseurl }}/csa/unit_03/3_9) is the object's field and `name` is the parameter. |
| [Accessors]({{ site.baseurl }}/csa/unit_03/3_5) | `getName()` and `getUp()` return values without changing the object. |
| Mutator | `voteUp()` changes the count by one. Unlike `setUp(int total)`, it doesn't let callers replace the total with any number. |

**Try it:**

1. Replace `mint.voteUp();` with `mint.up = 100;` in `Main`. Run it, explain
   the [access error]({{ site.baseurl }}/csa/unit_03/3_8), then undo the edit.
2. Add a private `down` count starting at zero, `getDown()` and `voteDown()`.
   Call `vanilla.voteDown()` after `mint.voteUp()`. Print both pairs of
   `(up, down)` counts. Mint chip should have `(1, 0)` and Vanilla `(0, 1)`.

## Make the same class a JPA entity

Move `Choice` into `Choice.java` in your Spring package. Leave `Main` in the
runner. Make the class public and add the following around your work:

```java
import jakarta.persistence.*;

@Entity
@Table(name = "choices")
public class Choice {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    protected Choice() {}

    public Long getId() {
        return id;
    }

    // Keep your fields, Choice(String name), getters and vote methods here.
}
```

Your code calls `new Choice("Mint chip")` for a **new** choice. The database
generates its `@Id` on insert. To **load** an existing row, JPA needs a public
or protected no-argument constructor. With `@Id` on a field, JPA can fill in
the private fields directly, including saved vote counts. It needs no public
setter for the total.

**Trace one vote:** For `PUT /api/choices/up/7`, the
[controller]({{ site.baseurl }}/java/spring/api/) looks up choice 7 with
`findById(7L)`. If found, it calls `choice.voteUp()` and saves the choice
through the [repository]({{ site.baseurl }}/java/spring/jpa/). If `up` was
3, a fresh `GET /api/choices/7` should now show 4. The
[UI]({{ site.baseurl }}/java/spring/ui/) displays the saved count.

## Apply it to Hack #3

Submit your own entity and matching repository in
[Java Spring Hacks]({{ site.baseurl }}/java/spring/hacks/), not this practice
runner. For a different feature, choose an action your object controls, such
as `book.checkOut()` refusing a second checkout.

Spring Jokes uses [Lombok](https://projectlombok.org/features/): `@Data`
generates getters and setters, and `@NoArgsConstructor` and
`@AllArgsConstructor` generate constructors. Write the Java yourself first.
If your existing project uses Lombok, show the equivalent Java for its
generated constructor or getter in `#` comments in your `.http` file.

## Course connections

- [AP CSA Unit 3: Class Creation](https://apstudents.collegeboard.org/courses/ap-computer-science-a) covers access control, constructors and methods.
- In [MiraCosta's Java sequence](https://catalog.miracosta.edu/disciplines/computerscience/), [CS111]({{ site.baseurl }}/csa/cs111/) introduces classes, methods, parameters and testing. [CS112]({{ site.baseurl }}/csa/cs112/#cs112-encapsulation) develops encapsulation and abstraction: callers ask for a vote without managing the counter.
- [Jakarta Persistence](https://jakarta.ee/specifications/persistence/) is the Spring project extension, not an AP requirement.
