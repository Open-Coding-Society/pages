---
layout: post
title: "OCS Curriculum Mapping Matrix: Trimester 2 Learning Plan"
description: "Student-taught lessons about the OCS system for CS 111 to CS 113: schedule, weekly matrix, presenter groups, grading, lifecycle and publish checklist."
permalink: /csa/trimester-2-plan/
categories: [CS111, CS112, CS113]
courses: {"csa":{"week":13}}
---

Students teach the class **about the OCS system**. Each lesson shows a real OCS feature, then the CS topic behind it: **predict → change → test → explain**.

We build on Trimester 1, Weeks 1–12. Students who need to review a prerequisite should revisit the relevant [APCSA lesson](https://pages.opencodingsociety.com/navigation/courses/csa/) and bring a specific question.

## Schedule (as set by the teacher)

| Day | What happens |
|---|---|
| **Mon** | **Review** of what we should know, and a **grading check-in** (Points and Progress on AP). No new lesson. |
| **Tue** | PBL + **last 15 min: student teaching session** |
| **Wed** | PBL |
| **Thu** | PBL + **last 15 min: student teaching session** |
| **Fri** | PBL |

Lessons are on Tue and Thu, never on two days in a row. Weeks 1 to 9 run from **Dec 7 to Feb 22**. Weeks 10 to 12 moved to Trimester 3.

**Each lesson has three parts in the calendar:** it is *assigned* (owner and dates), it *opens* Tuesday after the introduction, and it *closes* at the next Monday check-in, which is the close day. A Monday holiday still counts as the close day. Once your work is submitted and AI graded, you can work on PBL.

**Teaching rules:**
- The owner sets a phone alarm, gets up on their own, takes control of the class, and rings the bell only when ready to teach.
- Teach table by table, or two tables at a time with the TV. **4-person instruction is not allowed.** Every table uses the same material.

**What fits in the 15 minutes** (Week 8 example):

| When | Time | Activity |
|---|---|---|
| Tue | 4 min | Show the real OCS feature: delete a DM and see the request |
| Tue | 5 min | Tech Talk: objective, success criteria, the starter bug |
| Tue | 6 min | Popcorn Hack: predict, then run the starter |
| Thu | 6 min | MCQ Check (4 questions) |
| Thu | 6 min | Guided start on the first homework hack, with questions answered |
| Thu | 3 min | Closure: what is required, how to submit, when it closes |
| Homework | about 30 min | The homework hacks (about 10 min each). The Reference Guide is for reading, not class time. |

## Curriculum Mapping Matrix

Each feature links to its lesson page. Pages marked *skeleton* have the eight parts laid out and are waiting for their owner group to fill them in.

| Week | OCS System Feature | System / Network Layer | MiraCosta Course | Target CS Topic | Tue: Show it in OCS, then teach (15 min) | Thu: Prove (15 min) |
|---|---|---|---|---|---|---|
| **1** Dec 7 | **[Session Cookies](/csa/cs111/session-cookies/)** *(skeleton)* | **HTTP Header Payload** (Stateless State) | **CS 111** | String parsing, substring matching, basic token validation conditional logic | Log in to OCS and find the session cookie in DevTools. Then: why does `contains("OCSSESSION")` also match `notOCSSESSION`? | Change it to `equals`. Test normal, look-alike and missing cookies. |
| **2** Dec 14 | **[Chat CRUD Operations](/csa/cs111/chat-crud/)** | **HTTP REST API** (`POST`, `GET`, `PUT`, `DELETE`) | **CS 111** | Object variable mutation, data modeling, basic class methods | Post and edit an OCS chat message, and show each request in the Network tab. Then trace the `Message` object. | Fix `update()`. Test a valid edit and a missing ID. |
| **3** Jan 4 | **[Role-Based Permissions (RBAC)](/csa/cs112/rbac/)** *(skeleton)* | **HTTP Gateway Middleware** / Guard Routing | **CS 112** | Interfaces, Abstract Classes, Polymorphic method overriding | Compare what an admin and a student can do in OCS. Then trace `canDelete()` through an interface, an abstract base class and an override. | Implement one rule. Test the owner, a non-owner and a logged-out user. |
| **4** Jan 11 | **[Text & Image Chat Feed](/csa/cs112/image-chat/)** *(skeleton)* | **HTTP File upload** / Polymorphic JSON payload | **CS 112** | Class Inheritance (`ImageMessage` extends a base `Message` class) | Post an image in OCS chat and show the JSON. Then predict the `render()` output for a mixed list. | Override `render()`. Reject an unsupported file type. |
| **5** Jan 19* | **[Real-Time Update Alerts](/csa/cs112/realtime-alerts/)** *(skeleton)* | **WebSocket Broadcast Engine** (Bi-directional stream) | **CS 112** | Event-Driven Architecture, Asynchronous handlers, Observer Pattern | Open two OCS windows: one sends, the other gets the alert. Then trace subscribe, notify and unsubscribe. | Remove a listener. Show that it gets no more alerts. |
| **6** Jan 26* | **[CS 112 Checkpoint](/csa/cs112/checkpoint/)** *(skeleton)* | (no new feature) | **CS 112** | Contracts and ordering (Collectables lesson) | A `Catalog<T extends Collectable>` stores the records, and a `Registry` analyzes them. Compare `Registry`'s `sortNatural()`, `sortByField()` and `orderBy()`. | Predict each method's output on a new record set. |
| **7** Feb 1 | **[Sequential Chat Streams](/csa/cs113/chat-streams/)** *(skeleton)* | **WebSocket Message Stream** ingestion | **CS 113** | FIFO Queues, Doubly/Singly Linked Lists, chronological appending | Send fast messages in OCS chat and see that they arrive in order. Then use cards to track `head` and `tail`. | Write `enqueue()`. Test an empty, a 1-item and a 3-item queue. |
| **8** Feb 8 | **[History Editing / Deletion](/csa/cs113/history-deletion/)** | **HTTP Mutation Routing** down to the memory layer | **CS 113** | Linked List Node traversal, index searching, and memory pointer manipulation | Edit and delete a message in OCS chat history. Then predict what the starter `delete(0)` does and run it *(see the example below)*. | Answer the MCQ, then do the first homework hack: fix `delete()`. Test the head, middle, tail and an invalid index. |
| **9** Feb 22 | **[Group Alert Routing](/csa/cs113/group-alerts/)** *(skeleton)* | **WebSocket Session Lookup** registry | **CS 113** | Hash Maps / Hash Tables | Send an alert to one OCS group. Then: how does `get(groupId)` find that group? What is a collision? | Fix `register()`. Test a repeated entry and a missing key. |

Dates are the Monday of each week, and the lesson opens that week's Tuesday. \* Monday Jan 18 is a holiday and Monday Jan 25 is a non-student day, so weeks 5 and 6 use the Tuesdays, **Jan 19** and **Jan 26**. Weeks 1 to 9 are calendar weeks 16 to 24 (`school_calendar.yml`). Winter break (Dec 19 to Jan 1) and Feb 15 to 19 have no work.

**Moved to Trimester 3** (no group or date yet; the teacher sets them):

| Week | OCS System Feature | MiraCosta Course | Target CS Topic |
|---|---|---|---|
| **10** | **[Group Alert Routing (cont.)](/csa/cs113/group-alerts-adjacency/)** *(skeleton)* | **CS 113** | Adjacency Lists (mapping Group ID keys to connection values) |
| **11** | **[CS 113 Checkpoint](/csa/cs113/checkpoint/)** *(skeleton)* | **CS 113** | Queue vs. list vs. map |
| **12** | **[Review: all features](/csa/cs113/review/)** *(skeleton)* | **CS 111-113** | Transfer to a new case |

If an OCS feature can't be shown live (for example, it isn't built yet), the owner says so and uses the prepared code demo instead.

## Example Lesson: Week 8, Removing a DM (History Deletion)

A DM thread is a list of messages in order. The textbook way to delete one is to unlink its node. **The real OCS does a soft delete:** `DELETE /api/dm/conversations/{id}/messages/{messageId}` keeps the row, clears its body and sets `deleted=true`, so the order and read markers are kept (`DirectMessageService.deleteMessage`). Only the sender may delete. The lesson teaches both ways.

The lesson follows the teacher's older **1.02 Variables** model: Reference Guide, Real-Life Application, Tech Talk, Code Examples, Popcorn Hack, MCQ Check, 3 Homework Hacks (`delete(index)`, `deleteById`, soft delete), Grading Plan and LxD Cycle. New lessons follow the [Lesson Builder](/lesson-builder/) layout instead; [Chat CRUD](/csa/cs111/chat-crud/) is the model.

The lesson has 5 code runners: an example, a popcorn starter, `delete(index)`, `deleteById` and soft delete. The three hack runners each end with `N / N passed`. The earlier `HistoryDeletion.java` files were the peer-tested first version; the starter bug below is unchanged.

```java
// Starter code: delete the node at index
Node cur = head;
for (int i = 0; i < index; i++) {
    cur = cur.next;
}
cur.next = cur.next.next;
```

**MCQ:** Start with `A → B → C → D` and run with `index = 0`. What is the result?
A) `B,C,D`  **B) `A,C,D`**  C) empty  D) exception

**Answer: B.** `head` still points to A, so the code removes B, not A.

| Test (fresh list each time) | Expected after the fix |
|---|---|
| `A,B,C,D`: delete 0 / 2 / 3 | `B,C,D` / `A,B,D` / `A,B,C` |
| `A`: delete 0 | empty |
| Index −1, or index ≥ size | `IndexOutOfBoundsException`; list unchanged |

Hack 2 adds `deleteById(id)`, which searches and then unlinks. Hack 3 adds `softDeleteById(id)`, which keeps the node and marks it `[deleted]`, the way OCS does.

## Grading (1 Point Total), following the Lesson Builder template

Each lesson is one OCS assignment worth 1 point. The AI grader reads the weighted hack headings on the page, scores each hack against the instructions right under its heading, and weights the scores. The weights total 100%.

| Hack | Part | Typical weight |
|---|---|---|
| `Hack #1 (Weight: N%)` | Popcorn, in class | 15 to 20% |
| `Hack #2 (Weight: N%)` | MCQ Check (an MCQ runner) | 15 to 20% |
| `Hack #3 (Weight: N%)` and up | Homework hacks (code runners that print `N / N passed`) | the largest share |
| Last hack | Reflection (a reflection runner) | 10 to 20% |

- Submission is `code`: students click **Add to submission** on the runners, then **Submit Code**. The runners go into one Gist for AI grading (`assignment_submission_type: code`).
- Each hack's instructions go right under its heading, short and checkable (the grader reads the first 600 characters).
- Popcorn hacks not finished in class come out of the rubric, as the teacher asked.
- The 1 to 3 hours a week covers the two 15-minute sessions plus the homework hacks (about 10 minutes each).

**Lifecycle, using the teacher's six steps:**

| Step | Who | What |
|---|---|---|
| 1. Design | Owner | Lesson, front matter, Grading Plan |
| 2. Open | Teacher | The teacher merges the lesson into the teacher's repo. With `assignment: true`, the Spring assignment is created from the page. |
| 3. Prepare / Test | Owner + teacher | Grade three sample answers (good, code-only, wrong) and check that the AI grade matches. Revise if it doesn't. |
| 4. Teach / Administer | Owner | Tue and Thu sessions; students submit |
| 5. Grade / Override | Owner (as Student Teacher) + teacher | Review the AI grades at the Monday check-in and propose overrides. The teacher approves them. Similarity concerns and petitions stay with the teacher. |
| 6. Close | Teacher | Close at the Monday check-in. Unfinished or ungraded work **stays visible** as unresolved; it is never marked complete. |

While the assignment is open, students can read the AI feedback, revise and resubmit.

## Lesson Owners

- Lesson owners and peer testers rotate, so every student has a named contribution. Owners test with a peer before Tuesday, teach table by table, and answer questions in Microblog/Chat.
- Owners are listed in `assignment_creator_uids`, which is how OCS knows who grades the lesson.
- Owners review their lesson's grades at the Monday check-in (step 5 above).

**Presenter groups** (one group per week; the peer tester column is for the owners to fill in with the teacher):

| Week | Date | Presenters | Peer tester |
|---|---|---|---|
| 1 | Dec 7 | Aneesh, Anishka, Kailyn, Hope | |
| 2 | Dec 14 | Leon, Aditya, Arnav | none (Chat CRUD) |
| 3 | Jan 4 | Darshan, Jacob, Jim, Rudra | |
| 4 | Jan 11 | Meryl, Aidan, Anika, Laya | |
| 5 | Jan 19 | Katherine, Bridget, Avantika | |
| 6 | Jan 26 | Sathwik, Samarth, Skandan, Akhil | |
| 7 | Feb 1 | Harrish, Rishab, Dhyan, Lucas | |
| 8 | Feb 8 | Nick, Tarun, Aaryav, Perry | |
| 9 | Feb 22 | Akshaj, Jacob, William | |
| 10 to 12 | Trimester 3 | not assigned | |

**How to fill in your skeleton:** open your week's lesson page (linked in the matrix), copy its notebook from `_projects/lessons/<course>/notebooks/`, and replace every part marked ✏️. Start from the [Lesson Builder](/lesson-builder/) template for runners and the MCQ. Keep the file name and `permalink`. Your PR changes only your notebook.

- Keep dates out of lessons. Link each lesson to its course/week, its calendar entry and its submission, and show each student their status and next action.

## Before Any Lesson Is Published

- [ ] The starter code runs and shows the intended bug. The fixed version passes all required tests.
- [ ] A peer ran it and tried one edge case.
- [ ] Front matter follows the Lesson Builder template: `categories` (the topic), `courses` (the week), `assignment: true`, `assignment_submission_type: code`, `assignment_creator_uids`, `points: 1.0` and `requirements`. Add `lesson_group` and `articulation`, and delete `lesson_skeleton` and `plan_week`. For CS112 and CS113, map the lesson in `_data/cs112_topics.json` or `cs113_topics.json`; the curriculum report tests require it. (`team_teach` is not used; the teacher has been asked about it.)
- [ ] All grading keys are present, including creators. The teacher removed `assignment: true` from incomplete lessons on Oct 2 (`b20aeb4`).
- [ ] The lesson body has no schedule text, every homework runner ends with `N / N passed`, and the weighted `Hack #N (Weight: N%)` headings total 100%.
- [ ] The lesson appears on the course page when built locally.
- [ ] The presenter is named in the roster, and the calendar has the lesson's open and close days.
- [ ] The Tue and Thu parts fit in 15 minutes each.
- [ ] The Education Team has reviewed it and approved publication.
- [ ] The lesson appears in Topics (`/topics/?category=cs111`, `cs112` or `cs113`). Skeletons already do, because they have `categories` and are not `hide` or `lesson_status: draft`.
