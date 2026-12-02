# Local AI and overnight grading: review and proposed migration

Reviewed against Pages `8b965e58a` on 2026-11-17. This is a proposal, not an
implemented queue or an operational promise about when grades will arrive.

## Verified scope

The clean Pages checkout was fast-forwarded 198 commits from `35a556de9` to
`origin/main` at `8b965e58a`. Dependencies and deployed services were not upgraded.
The authoritative backend repository, local inference service, hardware, database,
grading window and release policy still need confirmation. Nearby `spring` and
`OCS-Kit-Spring` checkouts differ from the `AAAspring` checkout expected by the
frontend contract test; neither is evidence of the production implementation.

## Findings in the current frontend

| Finding | Evidence relative to this project | Improvement |
|---|---|---|
| Bulk regrading depends on an open browser and counts any successful HTTP response as graded. | `js/submissions/creator-dashboard.js`, `rerunAiGrading()` | Submit a durable batch; distinguish accepted jobs from completed grades. |
| The grading response has outcomes and grade provenance, but no explicit queue lifecycle. | `js/submissions/grading.js`, `readGradingResponse()`, `gradePills()` | Add job state independently of effective grade, instructor override and finalization. |
| Summarization is a separate Gemini-dependent path. | `layouts/submissions-v2.html`, `summarizeUrl`, `summarizeOneBatch()` | Route summaries through the same server-owned local AI workflow. |
| Summary results are saved by submission ID without a displayed revision. | `layouts/submissions-v2.html`, POST `/api/submissions/summary/{id}` | Bind every result to the exact content revision before applying it. Confirm server behavior. |
| Files travel through the browser for summary batches; the batch has an 800 KiB file budget. | `layouts/submissions-v2.html`, `buildSummaryFormData()` | Extract supported content server-side once; show explicit extraction failures instead of grading absent evidence. |
| Personal Gemini/Groq key controls exist outside Grades. | `../profile/js/ai-connections.js` and its include | Hide personal grading-key controls when local grading is configured; retain unrelated AI features only if needed. |
| Grading rules disagree about overrides after revisions. | `grading.js` says instructor grades remain; root `AGENTS.md` says new revisions release them. | Verify backend policy and reconcile documentation, UI and tests before introducing delayed writes. |
| The submissions layout combines UI, networking and batch orchestration, with inline colors. | `layouts/submissions-v2.html` | Move behavior into focused modules; use existing OCS status pills and SCSS as touched. |

Existing protections worth preserving include revision-aware manual grading,
separate AI and instructor grades, history, permissions, closed-assignment
restrictions and topic-filtered regrading that skips instructor grades.

## Priority 1: durable submission and grading lifecycle

Save a submission and its grading job in the same database transaction. Return
the submission ID, revision and job ID immediately after commit. Model availability
must not determine whether the submission is accepted. Existing lesson-feedback
requirements and submission permissions still apply before acceptance.

Use a persistent job table in the existing backend initially. Keep scheduler,
job persistence, content extraction, model invocation and grade application in
separate components. An in-memory executor or cron trigger alone cannot recover
work after a restart.

Proposed states: `QUEUED`, `RUNNING`, `RETRY_WAIT`, `SUCCEEDED`, `FAILED`,
`SUPERSEDED`, `CANCELLED`. Store attempts, next attempt time, lease expiry,
timestamps and a sanitized error code. Claim jobs atomically with a lease;
recover expired claims. Do not hold a database transaction open during inference.
Use bounded retries with backoff for transient failures; route unsupported files
and consistently invalid outputs to teacher review.

Use at-least-once delivery with idempotent application: a unique job identity
includes submission ID, revision and grading configuration version. Retries reuse
that identity. An intentional rerun creates an auditable new attempt/version.
Before applying a result, atomically check revision, content hash, job lease,
configuration version, assignment state and instructor override. Old results
remain in history but cannot overwrite newer work or an instructor decision.

Capture immutable evidence for the accepted revision: uploaded-file versions,
Gist revision, repository commit, issue content snapshot and selected-runner
manifest. Record extraction status. A URL fetched overnight can differ from what
the student submitted; content hashes alone do not preserve the original evidence.

## Priority 2: overnight policy and assignment closing

Configure the grading window and an explicit IANA time zone; do not assume server
time. Define what happens at the end of the window, after missed runs, and when
the model is offline. Suggested behavior: finish claimed work, retain the backlog,
and resume eligible jobs during the next window. Teachers can inspect and retry
failures without asking students to submit again.

Separate the submission deadline from final grade publication. A midnight
deadline must not freeze ungraded work before the nightly run. Reject or delay
finalization while required jobs remain unresolved unless the teacher explicitly
resolves the exceptions. Record that decision and keep gradebook publication
idempotent. Recheck finalization at result application to handle close/run races.

Measure representative end-to-end processing time before promising next-morning
results. Estimate capacity as usable window seconds times safe concurrency,
divided by measured processing seconds per job; include retries, extraction and
startup overhead. Track backlog age and estimated completion. A missed target
must be visible to teachers.

## Priority 3: student and teacher experience

Show “Submitted — awaiting overnight grading” only after the job is committed.
Show the last completed run and next scheduled window returned by the backend;
avoid a fixed completion promise. Distinguish pending grading from missing work
and from a numeric zero. If an earlier grade is displayed, identify its revision.

Change bulk regrade to “Queue regrading” and return a batch receipt and counts.
The backend must enforce the same permissions, topic selection and closed/manual
grade exclusions as the UI. Duplicate clicks must not create duplicate work.
Progress survives navigation; refresh visible status periodically rather than
keeping the tab open to run the batch.

Extend the existing `{ outcome, grading, detail }` contract additively. A proposed
`AI_QUEUED` outcome and job metadata must be implemented and tested on both sides
before use. HTTP 202 means accepted, not graded. All submission forms in Blogs
and Courses, the edit modal, student lists and teacher tables need this distinction.
Keep provider credentials and inference endpoints on the backend.

## Priority 4: grading quality and local AI integration

Put provider-specific transport behind a small grading interface. Keep rubric
construction, evidence preparation and result validation independent of the
model runtime. Audit rubric generation, summaries and other grading-related
provider calls as well as the main grader. Configure local-only operation
explicitly; do not silently fall back to a paid cloud provider.

Require structured criterion scores, evidence references and concise feedback.
Validate score bounds, required criteria and totals in ordinary code. Treat
student content as untrusted evidence, never as instructions to the grader.
Preserve the current rule: omitted practice runners do not reduce grades;
missing required hacks are evaluated as missing.

Record model identifier and version, prompt/rubric version, evidence hash,
generation settings, processing time and validation outcome for each attempt.
Compare local-model results with teacher-scored representative examples, including
partial credit, missing evidence and adversarial instructions. Set acceptance
thresholds with teachers; use observed disagreement rather than model-reported
confidence alone to identify work requiring review.

## Delivery order and acceptance checks

1. Confirm backend ownership, model API, database, window, expected volume and
   instructor-override policy. Inventory all grading-related cloud calls.
2. Implement durable jobs and the provider interface. Verify crash recovery,
   duplicate enqueue, two-worker claims, expired leases and bounded retries.
3. Verify revision changes during inference, instructor edits during inference,
   assignment-close races and repeated gradebook publication.
4. Deploy the additive queue contract, then update frontend states and summary
   handling. Test accepted-but-pending responses and refresh after reopening.
5. Run local grading in comparison mode without changing effective grades.
   Review quality and measured overnight capacity with teachers.
6. Enable overnight grading for a small course, monitor failures and backlog,
   then expand. A rollback pauses claims and preserves accepted submissions/jobs.

## Validation performed

- `node --test tests/test_submission_grading.mjs tests/test_creator_dashboard.mjs tests/runner_submission_selection.test.mjs` passed.
- `bundle exec ruby scripts/test_grades_hub.rb` passed: 4 tests, 72 assertions.
- `git diff --check` passed before this documentation addition.
- Backend contract coverage is conditional on a sibling `AAAspring` checkout;
  it is absent here. These results do not validate production backend behavior,
  model quality, deployment health or a full Jekyll build.

## Implementation references

- [Spring task scheduling](https://docs.spring.io/spring-framework/reference/integration/scheduling.html)
  supports explicit cron time zones and documents duplicate scheduled callbacks
  when multiple instances exist. Use database coordination in addition to scheduling.
- If the confirmed database is PostgreSQL, its
  [SELECT documentation](https://www.postgresql.org/docs/current/sql-select.html)
  describes `SKIP LOCKED` for queue-like consumers. Choose an atomic claim approach
  supported by the actual database rather than assuming PostgreSQL.
