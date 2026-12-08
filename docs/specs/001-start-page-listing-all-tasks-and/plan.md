---
spec_id: 001-start-page-listing-all-tasks-and
shape: web-nextjs
spec_hash: b8fa4a203259
summary: Start page lists the Task API's tasks server-side and creates tasks through a Server Action, with every failure shown in the page
tasks:
  - id: t1
    title: Server-side Task API client, task types and title validation
    files: [lib/tasks/types.ts, lib/tasks/validate.ts, lib/tasks/api.ts, tests/lib-tasks-validate.test.ts, tests/lib-tasks-api.test.ts, docs/env-vars.md]
    covers: [AC-001.1, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7]
    parallel_safe: true
    depends_on: []
    done: true
  - id: t2
    title: Create-task Server Action and TaskBoard client component, contract adapter wired
    files: [app/actions.ts, app/_components/task-board.tsx, app/globals.css, tests/contract/adapter.ts, tests/actions.test.ts, tests/task-board.test.tsx]
    covers: [AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7]
    parallel_safe: true
    depends_on: [t1]
    done: true
  - id: t3
    title: Rewrite the start page to read tasks and render TaskBoard
    files: [app/page.tsx, app/_components/feature-card.tsx, app/_components/icons.tsx, tests/page.test.tsx, e2e/home.spec.ts, e2e/smoke.spec.ts]
    covers: [AC-001.1, AC-001.2, AC-001.3, AC-001.6]
    parallel_safe: true
    depends_on: [t1, t2]
    done: true
---

# Plan — 001 Start page listing all tasks and creating a task through the Task API

Contract, DOM ids and messages: [design.md](design.md). Screens and states: [ux.md](ux.md).

## t1 — Server-side Task API client, task types and title validation

**Files:** lib/tasks/types.ts, lib/tasks/validate.ts, lib/tasks/api.ts, tests/lib-tasks-validate.test.ts, tests/lib-tasks-api.test.ts, docs/env-vars.md
**Covers:** AC-001.1, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7
**Goal:** the pure, framework-free layer: the `Task` types, `validateTask` with its two messages, and `listTasks` / `postTask` that turn every Task API answer (including network errors, timeouts and non-JSON bodies) into a typed value, as specified in design.md "Contract".

**Implementation notes:**
- `validateTask(body)`: title missing / not a string / empty after trim -> "Enter a title."; trimmed length > 200 -> "The title can be at most 200 characters."; never looks at `due_date`.
- `api.ts` reads `process.env.TASK_API_URL` per call (not at import time, so tests can set it); unset -> `logger.error` and the failure value, no `fetch`.
- `listTasks`: `fetch(new URL("/tasks", base), { cache: "no-store", signal: AbortSignal.timeout(3000) })`; only `200` with a JSON array is `ok`; tasks returned in the API's order.
- `postTask`: `POST` JSON `{ title, due_date }`, `AbortSignal.timeout(5000)`, no retry; `201` -> `created`; `422` -> `rejected` per design.md's mapping (`loc` as array or plain string); everything else -> `failed`.
- Log every failure with `logger.warn("task api call failed", { op, status?, error? })`; never log request bodies.
- Export `LOAD_ERROR_MESSAGE` and `SAVE_ERROR_MESSAGE` from `api.ts`.
- `docs/env-vars.md`: add a "Task API" table with `TASK_API_URL` (no default, server-side only, set by the gitops repo).
- Unit tests stub `fetch` with `vi.stubGlobal`; cover timeout (an aborting fetch), non-JSON, 503, 500, 422 with array/string/unknown `loc`.

**Done when:** `devbox run typecheck` and `devbox run lint` are clean and the new unit tests pass (page-level acceptance tests still fail until t2/t3).

## t2 — Create-task Server Action and TaskBoard client component, contract adapter wired

**Files:** app/actions.ts, app/_components/task-board.tsx, app/globals.css, tests/contract/adapter.ts, tests/actions.test.ts, tests/task-board.test.tsx
**Covers:** AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7
**Goal:** the interactive part of the page: `createTaskAction` and `TaskBoard` (form + list area) with exactly the DOM, texts, focus and ARIA of design.md and ux.md, and the contract check driving it.

**Implementation notes:**
- `app/actions.ts` (`"use server"`): `createTaskAction({ title, dueDate })` per design.md pseudocode; re-validates, maps `PostResult` to `CreateTaskResult`, never throws.
- `TaskBoard` (`"use client"`): controlled inputs; submit clears all messages, runs `validateTask`, then calls the action once with a pending flag ("Adding…", `disabled`, `aria-disabled`).
- On `created`: append to list state (replaces "No tasks yet"), clear both fields, focus Title, status region "Task added: <title>"; when `loadFailed`, keep the load error and show "Task saved. Reload the page to see all tasks." instead of building a list.
- On `invalid`: field messages via the `id="task-title-error"` / `id="task-due-date-error"` spans, `aria-invalid` + `aria-describedby` on the input, focus first errored field; optional form message.
- On `failed` or a rejected action promise: form message in `role="alert"` with `id="task-form-message"`, values kept, focus on the button.
- List area: `<ol class="task-list">` with `<time dateTime>` or "No due date"; empty -> "No tasks yet" paragraph; `loadFailed` -> load error paragraph with "!" (`aria-hidden`).
- `globals.css`: `.field`, `.field-error`, `.form-message`, `.task-list` rows (the `.steps li` surface without the counter), `.visually-hidden`, `overflow-wrap: anywhere` on titles; existing tokens only.
- `tests/contract/adapter.ts`: `base` -> `{ title: "Buy milk", due_date: null }`; `validate` -> `validateTask(body)`; `showResponse` sets `TASK_API_URL`, stubs `fetch` to answer with the given status/body, renders `<TaskBoard initialTasks={[]} loadFailed={false} />`, types "Buy milk", submits, waits for "Add task" to return, and reads `#task-title-error`, `#task-due-date-error` (as `title`, `due_date`) and `#task-form-message` (as `form`).

**Done when:** `tests/contract.test.ts` passes (all `title-*` and unlisted cases), the acceptance tests for AC-001.3, AC-001.4, AC-001.5, AC-001.7 that render `TaskBoard` pass, and coverage of the new `app/` files stays above the gate.

## t3 — Rewrite the start page to read tasks and render TaskBoard

**Files:** app/page.tsx, app/_components/feature-card.tsx, app/_components/icons.tsx, tests/page.test.tsx, e2e/home.spec.ts, e2e/smoke.spec.ts
**Covers:** AC-001.1, AC-001.2, AC-001.3, AC-001.6
**Goal:** `/` becomes the taskboard: rendered per request, reads `listTasks()`, shows h1 "Tasks" and `TaskBoard`, and always renders with status 200 whatever the API does.

**Implementation notes:**
- `app/page.tsx`: `dynamic = "force-dynamic"`, `metadata = { title: "Tasks" }`, async Server Component per design.md; `<main id="main-content">`, `<h1 className="section-title">Tasks</h1>`; no hero, grid or steps.
- Delete `app/_components/feature-card.tsx` and `app/_components/icons.tsx` (unused after the rewrite).
- `tests/page.test.tsx`: replace the showcase tests; render `await HomePage()` with `fetch` stubbed: tasks in order, `[]`, 503 / network error -> load error with the form still present; single h1, h2s "Add a task", "All tasks".
- `e2e/home.spec.ts`: expect h1 "Tasks" instead of "taskboard38-web"; drop the "Check health" link test (keep the `/api/health` request check); keep 404 and 375 px checks.
- `e2e/smoke.spec.ts`: keep the read-only root check; add a read-only `@smoke` check that "All tasks" shows a list or "No tasks yet" (not the load error), and a `@smoke @writes` test that creates `smoke-<uuid>` and sees it appended.

**Done when:** the acceptance tests for AC-001.1, AC-001.2 and AC-001.6 pass, all of AC-001.1 to AC-001.7 pass together, and `devbox run ci` is green.
