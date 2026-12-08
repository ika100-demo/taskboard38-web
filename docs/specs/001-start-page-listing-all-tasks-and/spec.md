---
spec_id: 001-start-page-listing-all-tasks-and
title: Start page listing all tasks and creating a task through the Task API
status: done
priority: P1
shape: web-nextjs
parent: ika100-demo/taskboard38-gitops:001-persistent-tasks-in-postgres-viewed-and
---

# 001 — Start page listing all tasks and creating a task through the Task API

## Problem

The Task API keeps tasks in memory only, so every restart or redeploy of the API loses every task that was recorded. And the only way to record or see a task is to call the API directly: the taskboard's website has no task features yet and is not connected to the API. Taskboard users therefore cannot rely on the taskboard at all. Now that create and list work in the API, keeping the tasks durably and putting them in front of people in the browser makes the taskboard usable for the first time.

## System context

Slice of the system plan `001-persistent-tasks-in-postgres-viewed-and` in `ika100-demo/taskboard38-gitops` for `taskboard38-web` (web-nextjs). The system criteria and the contract below are binding: every criterion of this spec implements one of them and names it: `(system AC-<NNN>.<n>)`.

### System criteria

- **AC-001.3** Given tasks exist, when a person who is not logged in opens the start page of the web UI, then it lists every task, oldest first, each showing its title and its due date as `YYYY-MM-DD`, or "No due date" when it has none.
- **AC-001.4** Given no task exists, when a person opens the start page of the web UI, then it shows the message "No tasks yet" instead of a list.
- **AC-001.5** Given the start page of the web UI, when a person who is not logged in enters the title "Buy milk" and the due date 2026-12-24 in the create form and submits it, then "Buy milk" with due date 2026-12-24 appears in the list without the person reloading the page, the form is cleared, and `GET /tasks` of the API contains the task.
- **AC-001.6** Given the create form of the web UI, when a person submits it with the title empty, only whitespace or longer than 200 characters, then the form shows an error message at the title field, keeps the entered values, and no task is created.
- **AC-001.7** Given the Task API or its database cannot be reached, when a person opens the start page of the web UI, then the page still loads and shows "Tasks could not be loaded. Please try again later." instead of the list; and when a person submits the create form, then it shows "The task could not be saved. Please try again." and keeps the entered values.

### Contract

Provider: `taskboard38-api`. Consumer: `taskboard38-web`, server-side only, at `TASK_API_URL` (`http://taskboard38-api` in the cluster). Content type `application/json`. No authentication (spec non-goal). Base path: none. This is the existing contract of spec 001-create-and-list-in-memory-tasks of the API, unchanged except for the `rule` key on title errors and the new `503` answers.

### Task (response object)

| Field | Type | Meaning |
|---|---|---|
| `id` | string | server-assigned UUID4, lowercase hyphenated |
| `title` | string | the trimmed title, 1 to 200 characters |
| `due_date` | string `YYYY-MM-DD` or `null` | calendar date without time; past dates allowed |
| `created_at` | string | ISO 8601 UTC, `YYYY-MM-DDTHH:MM:SS.ffffffZ`; unchanged across restarts |

### `GET /tasks`

- `200`: JSON array of Task, all tasks, oldest first by `created_at`, no pagination; `[]` when there are none.
- `503`: `{"detail": "Task storage is unavailable"}` when the database cannot be reached.

### `POST /tasks`

Request body:

| Field | Type | Rules |
|---|---|---|
| `title` | string, required | JSON string only; trimmed of leading and trailing whitespace; 1 to 200 characters after trimming |
| `due_date` | string or `null`, optional (default `null`) | exactly `YYYY-MM-DD` and a real calendar date |

Other fields (`id`, `created_at`, anything else) are ignored.

- `201`: the created Task.
- `422`: validation error (see Errors); nothing is stored.
- `503`: `{"detail": "Task storage is unavailable"}` when the database cannot be reached; nothing is stored.

### Probes

- `GET /health`: `200` whenever the process runs, also while the database is down.
- `GET /ready`: `200` `{"status": "ready"}` when the database answers; `503` while it cannot be reached; back to `200` without restart once it answers again.

### Rules

```yaml
rules:
  - id: title-required
    endpoint: POST /tasks
    field: title
    kind: required
    value: true
    provider: taskboard38-api
    consumers: [taskboard38-web]
  - id: title-min
    endpoint: POST /tasks
    field: title
    kind: min_length
    value: 1
    provider: taskboard38-api
    consumers: [taskboard38-web]
  - id: title-max
    endpoint: POST /tasks
    field: title
    kind: max_length
    value: 200
    provider: taskboard38-api
    consumers: [taskboard38-web]
```

Lengths count the title after trimming leading and trailing whitespace, so a title of only whitespace breaks `title-min`. `due_date` must be `null`, absent, or a real calendar date `YYYY-MM-DD` (`"24.12.2026"`, `"2026-02-30"` and `"2026-12-24T10:00:00"` are rejected with `loc` `["body", "due_date"]`); the web UI's date picker only produces valid dates, so it does not check the format itself, and shows the API's `msg` at the due date field if a `422` names it.

### Errors

```yaml
errors:
  status: 422
  body:
    list: detail
    field: loc
    rule: rule
    message: msg
  unlisted:
    message: "The task could not be saved. Please try again."
```

A `422` body is FastAPI's validation body: `{"detail": [{"loc": ["body", "title"], "msg": "...", "type": "...", "rule": "title-max"}]}`. `loc` is a path whose last element is the field (`title` or `due_date`); a consumer also accepts a plain field name there. `rule` is set to the rule id of the Rules above for title errors (missing or not a string: `title-required`; empty or whitespace: `title-min`; over 200: `title-max`) and absent otherwise. The web UI shows the entry's `msg` at the field its `loc` names and keeps the entered values; an entry naming no known field is shown as the form message "The task could not be saved. Please try again.".

A response the contract does not list (any other status, a `503`, a body that is not JSON, a network error or a timeout) is treated alike: on `POST /tasks` the form shows "The task could not be saved. Please try again." and keeps the entered values; on `GET /tasks` the start page shows "Tasks could not be loaded. Please try again later." in place of the list. The `503` body's `detail` is for logs only.

### Timeouts

- Web UI to API, `GET /tasks` (server-side, while rendering the start page): 3 seconds. On timeout or connection error the page renders with status `200` and "Tasks could not be loaded. Please try again later."; no retry within the request.
- Web UI to API, `POST /tasks`: 5 seconds. On timeout or connection error the form shows "The task could not be saved. Please try again." and keeps the entered values; never retried automatically, because a retried create could store the task twice.
- API to Postgres: connect timeout 2 seconds, statement timeout 3 seconds, so the API answers `503` within 6 seconds at worst while the database is down or slow. The connection pool re-validates connections, so the API recovers without restart once the database answers again; `/ready` checks the database with the same 2 second connect timeout.
- When the API is down altogether (pod not ready), the Service has no endpoint and the web UI sees a connection error, handled as above.

### Contract rules

Copy: `contract/001-persistent-tasks-in-postgres-viewed-and.json`, from plan `001-persistent-tasks-in-postgres-viewed-and` at `ika100-demo/taskboard38-gitops@9dfc6c7`. The repo's contract check reads it.

| Rule | Endpoint | Field | Kind | Value | Status | Role |
|---|---|---|---|---|---|---|
| title-max | POST /tasks | title | max_length | 200 | 422 | consumer |
| title-min | POST /tasks | title | min_length | 1 | 422 | consumer |
| title-required | POST /tasks | title | required | True | 422 | consumer |

Errors: status 422; body `detail[]` of objects with `loc`, `rule`, `msg`; responses the contract does not list: show "The task could not be saved. Please try again.".

### Provided by the system

The gitops part of this plan wires these for this repo; rely on them, do not ask for them again:

- env `TASK_API_URL=http://taskboard38-api`

### Notes for this repo

The browser never calls the Task API: the page reads tasks on the server and the form submits through a Server Action or route handler of this app, which calls `TASK_API_URL` (server-side only, never a NEXT_PUBLIC_ variable).
Wire tests/contract/adapter.ts to the create form; it must accept `loc` both as a path array and as a plain field name.

## Stories

<!-- As a <persona>, I want <goal>, so that <benefit>. -->

## Acceptance criteria

- **AC-001.1** Given `GET /tasks` of the Task API at `TASK_API_URL` returns tasks, when a person who is not logged in opens the start page `/`, then the page lists every task in the order the API returned them (oldest first), each showing its `title` and its `due_date` as `YYYY-MM-DD`, or the text "No due date" when `due_date` is `null` (system AC-001.3)
- **AC-001.2** Given `GET /tasks` returns `[]`, when a person opens the start page, then it shows the message "No tasks yet" and no list (system AC-001.4)
- **AC-001.3** Given the start page with its create form (a title text field and an optional date picker), when a person who is not logged in enters "Buy milk" and 2026-12-24 and submits, then the web UI sends `POST /tasks` with `{"title": "Buy milk", "due_date": "2026-12-24"}` (`due_date` `null` when no date is picked), and on `201` the returned task appears at the end of the list without a page reload and both fields are cleared (system AC-001.5)
- **AC-001.4** Given the create form, when a person submits it with the title empty, only whitespace or longer than 200 characters (checked on the trimmed title, rules `title-required`, `title-min`, `title-max`), then the form shows an error message at the title field, keeps the entered values and sends no request (system AC-001.6)
- **AC-001.5** Given the API answers `POST /tasks` with `422` and a `detail` entry whose `loc` ends in `title` or `due_date`, when the form receives it, then the form shows that entry's `msg` at that field, keeps the entered values and adds nothing to the list (system AC-001.6)
- **AC-001.6** Given the Task API cannot be reached, does not answer `GET /tasks` within 3 seconds, or answers it with `503` or any status other than `200`, when a person opens the start page, then the page still loads with status `200` and shows "Tasks could not be loaded. Please try again later." where the list would be, with the create form still shown (system AC-001.7)
- **AC-001.7** Given the Task API cannot be reached, does not answer `POST /tasks` within 5 seconds, or answers it with `503` or any status other than `201` and `422`, when a person submits the create form, then the form shows "The task could not be saved. Please try again.", keeps the entered values and adds nothing to the list (system AC-001.7)

## Non-goals

## Assumptions

<!-- Spec 149: decisions taken by default, approved with the spec. One bullet each: - **A1** <the decision> (other option: <…>; affects AC-…). A revised one is struck through (~~…~~), never deleted. -->

## Open questions

<!-- Only what may not be decided by default (spec 149): security or access, money, destroying or migrating data, or a request too ambiguous to build. Approval is refused while any is open. Strike answered ones (~~…~~) and fold the answer into the criteria. -->

<!-- Priority levels (spec 196) for the product-manager's PRIORITY line: P0 an outage, data loss, a security problem, or something that blocks all other work; P1 a normal bug or feature; the fallback when nothing signals urgency; P2 cosmetic, a convenience, or something with an easy workaround. A reason is "P<n>: <phrase>", one of: P0: outage, data loss, security problem, blocks all other work; P1: normal bug or feature; P2: cosmetic, convenience, easy workaround. -->

## Changelog

- 2026-12-08 created from the system plan, with its criteria (spec 147)
- 2026-12-08 approved
- 2026-12-08 building
- 2026-12-08 done
