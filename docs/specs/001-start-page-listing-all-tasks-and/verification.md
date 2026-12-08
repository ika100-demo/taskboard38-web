# Verification — 001 Start page listing all tasks and creating a task through the Task API

**Result:** pass
**Commit:** b58f44a · **Base:** 2870358 · **Trace:** 7/7 criteria named by tests

| Criterion | Verdict | Tests | Implementation | Notes |
|---|---|---|---|---|
| AC-001.1 | met | `tests/start-page.test.tsx::AC-001.1 lists every task in API order…`, `tests/task-board.test.tsx::AC-001.1 renders the given tasks…`, `tests/tasks-api.test.ts::AC-001.1 reads GET /tasks without caching…` | `lib/tasks/api.ts:49-72`, `app/page.tsx:9-13`, `app/_components/task-board.tsx:163-176` | three tasks asserted by index (order), title, `YYYY-MM-DD` and "No due date"; URL, `GET`, `no-store` checked |
| AC-001.2 | met | `tests/start-page.test.tsx::AC-001.2 shows 'No tasks yet' and no list for []`, `tests/task-board.test.tsx::AC-001.2…`, `tests/tasks-api.test.ts::AC-001.2…` | `app/_components/task-board.tsx:160-161` | asserts the text and the absence of any `list` role |
| AC-001.3 | met | `tests/task-board.test.tsx::AC-001.3 sends the title and date, appends…`, `::AC-001.3 replaces 'No tasks yet'…`, `::AC-001.3 passes an empty due date…`, `tests/tasks-actions.test.ts::AC-001.3 posts the trimmed title…`, `::AC-001.3 sends due_date null…`, `tests/tasks-api.test.ts::AC-001.3 sends POST /tasks…` | `app/_components/task-board.tsx:54-67`, `app/actions.ts:19-20`, `lib/tasks/api.ts:93-109` | exact body `{"title":"Buy milk","due_date":"2026-12-24"}` / `due_date: null` parsed and compared; new task is the last `li`; both fields `""` afterwards; no reload (client state) |
| AC-001.4 | met | `tests/task-board.test.tsx::AC-001.4 shows an error at the title for a title that is %s…` (empty, whitespace, 201 chars), `tests/tasks-actions.test.ts::AC-001.4 sends no request…`, `tests/tasks-api.test.ts::AC-001.4 validateTask` (1 and 200 trimmed accepted) | `lib/tasks/validate.ts:8-17`, `app/_components/task-board.tsx:47-52`, `app/actions.ts:16-17` | message at `#task-title-error`, `aria-invalid`/`aria-describedby`, both values kept, action and `fetch` never called |
| AC-001.5 | met | `tests/task-board.test.tsx::AC-001.5 shows the 422 messages at their fields…`, `tests/tasks-actions.test.ts::AC-001.5 returns the field messages of a 422`, `::AC-001.5 adds the save error as form message…`, `tests/tasks-api.test.ts::AC-001.5 maps detail entries…`, `::AC-001.5 accepts loc as a plain field name…` | `lib/tasks/api.ts:74-91,110-113`, `app/actions.ts:21-25`, `app/_components/task-board.tsx:68-73` | `msg` shown at the `loc`-named field (array and plain string), values kept, list length unchanged |
| AC-001.6 | met | `tests/start-page.test.tsx::AC-001.6 still renders with the load error and the create form when the API is %s` (unreachable, timeout, 503, 500), `tests/task-board.test.tsx::AC-001.6…`, `tests/tasks-api.test.ts::AC-001.6 …` (statuses 503/500/404/201/204, non-JSON, non-array, `AbortSignal.timeout(3000)`) | `lib/tasks/api.ts:49-72`, `app/page.tsx:8-15`, `app/_components/task-board.tsx:153-159` | "status 200" is evidenced by the async Server Component resolving without throwing for every failure (no error boundary reached); no HTTP-level test of a down API, acceptable since a normally returning page is 200 by framework definition |
| AC-001.7 | met | `tests/task-board.test.tsx::AC-001.7 shows the save error…` (failed result and thrown action), `tests/tasks-actions.test.ts::AC-001.7 …` (503/500/400, 422 without known field, timeout), `tests/tasks-api.test.ts::AC-001.7 …` (unreachable, timeout, 503/500/400/200, malformed 201, `AbortSignal.timeout(5000)`, 422 with non-list detail) | `lib/tasks/api.ts:93-120`, `app/actions.ts:26`, `app/_components/task-board.tsx:74-80` | exact message asserted, values kept, list length unchanged; no retry in `postTask` |

## Non-goals

The spec lists no non-goals. No authentication was added; the browser never calls the Task API (`TASK_API_URL` is read only in `lib/tasks/api.ts:20`, no `NEXT_PUBLIC_` variable). Layout, `SiteHeader`, `SiteFooter` and navigation are not among the touched files; only the page body was replaced, as ux.md asks. ✔

## Deviations from the plan

- `tests/start-page.test.tsx`, `tests/tasks-api.test.ts`, `tests/tasks-actions.test.ts` are in no task's `files`: they are the acceptance tests written before the build. Acceptable.
- Planned unit-test files `tests/lib-tasks-validate.test.ts`, `tests/lib-tasks-api.test.ts`, `tests/actions.test.ts` were not created; the acceptance tests cover the same cases (timeouts, non-JSON, 503/500, 422 array/string/unknown `loc`). Acceptable.
- `contract/001-persistent-tasks-in-postgres-viewed-and.json`, `docs/backlog.md` and the spec documents are outside task `files`: written by `/component:spec --from-plan`, `cplat spec index` and the spec/plan steps. Acceptable.
- `app/_components/task-board.tsx:14-16` repeats the three message strings instead of importing them from `lib/tasks/api.ts`, keeping the server-only module out of the client bundle. Acceptable; texts are identical.
- All tasks `done: true`; every ux.md screen and state (list, empty, load error, load error after save, submitting, client errors, 422, 422 unknown field, save failed) is present in `task-board.tsx`.

## Contract

Matches `design.md`: `listTasks` / `postTask` / `createTaskAction` / `TaskBoard` signatures, DOM ids (`task-title-error`, `task-due-date-error`, `task-form-message`), timeouts 3000/5000 ms, `no-store`, 422 mapping (last `loc` element or plain string, first message wins, unknown field -> form message). `tests/contract/adapter.ts` is wired to `validateTask` and `TaskBoard`. ✔

## Mutation check (report only)

Skipped: no mutation check for shape web-nextjs yet.
