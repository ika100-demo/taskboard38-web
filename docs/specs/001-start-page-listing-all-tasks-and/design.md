# Design — 001 Start page listing all tasks and creating a task through the Task API

## Decisions

- **The browser never calls the Task API.** The start page (`app/page.tsx`, a Server Component) reads `GET /tasks` while rendering; the create form (a Client Component) calls the Server Action `createTaskAction`, which calls `POST /tasks`. Both go through one server-side client, `lib/tasks/api.ts`, the only module that reads `TASK_API_URL`. This is the system plan's note for this repo, not a new choice, so no ADR.
- **Server Action, not a route handler**, for create: no extra public endpoint of this app to secure or document, and the result comes back typed. The action returns a discriminated result (below); it never throws to the client, so every failure lands in the form, never in `app/error.tsx` (AC-001.7).
- **The page is rendered per request** (`export const dynamic = "force-dynamic"`, `fetch(..., { cache: "no-store" })`): the list must reflect the API now, not at build time (AC-001.1).
- **Every API failure is a value, not an exception.** `listTasks` and `postTask` catch network errors, timeouts (`AbortSignal.timeout`), non-JSON bodies and unexpected shapes and return `{ ok: false }` / `{ kind: "failed" }`, logging the cause with `logger.warn` (the `503` `detail` goes to the log only). The page therefore always renders with status `200` (AC-001.6).
- **No retry** on either call: `POST` must not store a task twice, `GET` must answer within its 3 s budget (spec Timeouts).
- **Validation lives in one pure function**, `validateTask` in `lib/tasks/validate.ts`, used by the form before sending (AC-001.4), by the Server Action as a second guard, and by the contract adapter. It checks the trimmed title only; `due_date` is not checked (the date picker only produces valid dates; spec Rules).
- **The client owns the list after the first render.** `TaskBoard` receives the server-read tasks as `initialTasks` and appends the `201` task to its state, so no reload and no `router.refresh()` is needed (AC-001.3). In the load-error state the list is not built from the new task alone; the status line "Task saved. Reload the page to see all tasks." appears instead (ux.md States).
- **`/api/ready` does not check the Task API.** The page is required to work (with its error message) while the API is down; tying readiness to it would take the web UI out of the Service exactly when it should show that message.
- **`TASK_API_URL` unset** is treated like an unreachable API (load error / save failed) and logged at `error`, so a mis-wired deployment is visible but the page still loads.
- The template showcase (`feature-card.tsx`, `icons.tsx`, the hero/grid/steps markup) is removed with the page rewrite: nothing else uses it and it would only lower coverage.

## Modules

| Module | Responsibility | New / changed |
|---|---|---|
| `lib/tasks/types.ts` | `Task`, `TaskFieldErrors` types | new |
| `lib/tasks/validate.ts` | `validateTask`, the two title messages | new |
| `lib/tasks/api.ts` | server-only client of the Task API: `listTasks`, `postTask`, timeouts, 422 mapping, logging | new |
| `app/actions.ts` | `"use server"` `createTaskAction` | new |
| `app/_components/task-board.tsx` | `"use client"` create form + list area (list / empty / load error / saved notice) | new |
| `app/page.tsx` | `metadata.title = "Tasks"`, reads tasks, renders h1 and `TaskBoard` | changed (rewrite) |
| `app/globals.css` | field, field error, form message, task row, visually-hidden styles (existing tokens) | changed |
| `tests/contract/adapter.ts` | wires the contract check to `validateTask` and `TaskBoard` | changed |
| `docs/env-vars.md` | documents `TASK_API_URL` | changed |

## Contract

### Upstream (Task API, binding from the spec)

`GET ${TASK_API_URL}/tasks` and `POST ${TASK_API_URL}/tasks` exactly as in spec.md "System context > Contract". This app calls them with the global `fetch`, so tests answer them by stubbing `fetch` (`vi.stubGlobal("fetch", ...)`) with `process.env.TASK_API_URL` set; the URL is `new URL("/tasks", TASK_API_URL)`.

- `GET`: `method: "GET"`, `cache: "no-store"`, `signal: AbortSignal.timeout(3000)`.
- `POST`: `method: "POST"`, header `content-type: application/json`, body `JSON.stringify({ title: <trimmed title>, due_date: <"YYYY-MM-DD" | null> })`, `cache: "no-store"`, `signal: AbortSignal.timeout(5000)`.

### `lib/tasks/types.ts`

```ts
export interface Task { id: string; title: string; due_date: string | null; created_at: string }
export type TaskField = "title" | "due_date";
export type TaskFieldErrors = Partial<Record<TaskField, string>>;
```

### `lib/tasks/validate.ts`

```ts
export const TITLE_REQUIRED_MESSAGE = "Enter a title.";
export const TITLE_TOO_LONG_MESSAGE = "The title can be at most 200 characters.";
export const TITLE_MAX = 200;
/** {} when valid. title missing, not a string, or empty after trim -> TITLE_REQUIRED_MESSAGE; trimmed length > 200 -> TITLE_TOO_LONG_MESSAGE. */
export function validateTask(body: Record<string, unknown>): TaskFieldErrors;
```

### `lib/tasks/api.ts` (server-only: imported by `app/page.tsx` and `app/actions.ts` only)

```ts
export const LOAD_ERROR_MESSAGE = "Tasks could not be loaded. Please try again later.";
export const SAVE_ERROR_MESSAGE = "The task could not be saved. Please try again.";

export type ListResult = { ok: true; tasks: Task[] } | { ok: false };
/** 200 with a JSON array -> ok with the tasks in the API's order; anything else -> { ok: false }. */
export function listTasks(): Promise<ListResult>;

export type PostResult =
  | { kind: "created"; task: Task }                       // 201 with a Task body
  | { kind: "rejected"; fields: TaskFieldErrors; unknown: boolean } // 422 with a detail[] list
  | { kind: "failed" };                                   // everything else
export function postTask(input: { title: string; due_date: string | null }): Promise<PostResult>;
```

422 mapping: for each entry of `body.detail` (must be an array, else `failed`), the field is the last element of `loc` when `loc` is an array, or `loc` itself when it is a string. `title` / `due_date` set `fields[field] = msg` (first entry per field wins); any other entry sets `unknown = true`. A 422 whose `detail` is not a list is `failed`.

### `app/actions.ts`

```ts
"use server";
export type CreateTaskResult =
  | { status: "created"; task: Task }
  | { status: "invalid"; fields: TaskFieldErrors; form?: string }   // form = SAVE_ERROR_MESSAGE when an entry named no known field
  | { status: "failed"; form: string };                             // form = SAVE_ERROR_MESSAGE
export async function createTaskAction(input: { title: string; dueDate: string }): Promise<CreateTaskResult>;
```

Pseudocode: `errors = validateTask({ title })`; non-empty -> `invalid` with those fields (no request). Else `postTask({ title: title.trim(), due_date: dueDate === "" ? null : dueDate })`; `created` -> `created`; `rejected` with at least one field -> `invalid` (plus `form` when `unknown`); `rejected` with no field -> `failed`; `failed` -> `failed`.

### `app/_components/task-board.tsx`

```ts
"use client";
export function TaskBoard(props: { initialTasks: Task[]; loadFailed: boolean }): JSX.Element;
```

DOM it renders (ids and texts are binding; tests query them):

- `<section aria-labelledby="add-task-title">` with `<h2 id="add-task-title">Add a task</h2>` and `<form noValidate>`:
  - `<label for="task-title">Title</label>` `<input id="task-title" name="title" type="text">` (no `required`, no `maxLength`).
  - Title error, when present: `<p class="field-error"><span aria-hidden="true">!</span> <span id="task-title-error">{message}</span></p>`; the input then has `aria-invalid="true"` and `aria-describedby="task-title-error"`, both removed when cleared.
  - `<label for="task-due-date">Due date (optional)</label>` `<input id="task-due-date" name="due_date" type="date">`.
  - Due date error, same pattern with `id="task-due-date-error"` (only from a 422).
  - Form message, when present: `<p role="alert" class="form-message"><span aria-hidden="true">!</span> <span id="task-form-message">{message}</span></p>`, directly above the button.
  - `<button type="submit" class="btn btn-primary">`: text "Add task"; while submitting "Adding…", `disabled` and `aria-disabled="true"`.
  - Visually hidden `<p role="status" aria-live="polite">`: "Task added: <title>" after a create, or "Task saved. Reload the page to see all tasks." when `loadFailed`.
- `<section aria-labelledby="all-tasks-title">` with `<h2 id="all-tasks-title">All tasks</h2>` and exactly one of:
  - `<ol class="task-list">` of `<li>`: the title, then `<time dateTime="YYYY-MM-DD">YYYY-MM-DD</time>` or the text "No due date" (dates exactly as the API sent them).
  - `<p class="muted">No tasks yet</p>` (no `<ol>`).
  - `<p class="load-error"><span aria-hidden="true">!</span> Tasks could not be loaded. Please try again later.</p>`, and after a successful create in this state, a line "Task saved. Reload the page to see all tasks." under it.

Behaviour: inputs are controlled; every submit first clears all messages. Client `validateTask` errors -> show at Title, focus Title, no action call. Else call `createTaskAction` once (a second submit cannot start while pending). `created` -> append to the list (replacing "No tasks yet"), clear both fields, focus Title. `invalid` -> show field messages (and form message), keep values, focus the first errored field (Title before Due date). `failed`, or a thrown action call -> form message `SAVE_ERROR_MESSAGE`, keep values, focus stays on the button.

### `app/page.tsx`

`export const dynamic = "force-dynamic"`; `export const metadata = { title: "Tasks" }`; async default export: `const result = await listTasks()`, renders `<main id="main-content">`, `<h1 class="section-title">Tasks</h1>`, `<TaskBoard initialTasks={result.ok ? result.tasks : []} loadFailed={!result.ok} />`. The page always returns normally (status 200).

## Data

None in this repo. Configuration: `TASK_API_URL` (no default; e.g. `http://taskboard38-api`), server-side only, never `NEXT_PUBLIC_`; wired by the system plan's gitops part.
