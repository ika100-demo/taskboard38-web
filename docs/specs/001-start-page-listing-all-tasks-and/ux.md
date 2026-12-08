---
spec_id: 001-start-page-listing-all-tasks-and
spec_hash: b8fa4a203259
---

# UX — 001 Start page listing all tasks and creating a task through the Task API

One screen: the start page `/` becomes the taskboard. It replaces the template showcase (hero, "What's included", "Get started") in `app/page.tsx`. The root layout, `SiteHeader`, `SiteFooter` and the skip link stay as they are. No login, no other route, no dialog.

## Flows

The spec has no stories, so the flows follow its criteria. The person is not logged in and starts by opening `/`.

### F1 — See all tasks

1. The person opens `/`. The server reads `GET /tasks` while it renders the page. (AC-001.1, AC-001.2, AC-001.6)
2. When the API returns tasks, the "All tasks" section lists them in the order the API sent them (oldest first). Each item shows the title and the due date as `YYYY-MM-DD`, or "No due date". (AC-001.1)
3. When the API returns `[]`, the section shows "No tasks yet" and no list. (AC-001.2)
4. When the API cannot be reached, takes longer than 3 s, or answers anything other than `200`, the page still loads. The section shows "Tasks could not be loaded. Please try again later." where the list would be, and the create form is still shown above it. (AC-001.6)

### F2 — Create a task

1. On `/` the person types a title in **Title** (for example "Buy milk"). They can pick a date in **Due date (optional)** (for example 2026-12-24). (AC-001.3)
2. They press **Add task**, or press Enter in the Title field. (AC-001.3)
3. The client checks the trimmed title first. If it is valid, the form submits through this app's server (a Server Action or route handler), which sends `POST /tasks` with `{"title": "Buy milk", "due_date": "2026-12-24"}`. `due_date` is `null` when no date was picked. While the request runs, the button reads "Adding…" and is disabled. (AC-001.3)
4. On `201` the returned task is added as the last item of the list without a reload. If the list showed "No tasks yet", that message is replaced by a list with this one item. Both fields are cleared and focus goes back to Title. (AC-001.3)

### F3 — Invalid title (checked before sending)

1. The person presses **Add task** with the title empty, only whitespace, or longer than 200 characters after trimming. (AC-001.4)
2. No request is sent. An error message appears under Title, the entered title and date stay as they are, and focus moves to Title. (AC-001.4)
3. The person fixes the title. Once Title is valid, the error goes away on the next submit, and the flow goes on as in F2 step 3. (AC-001.4)

### F4 — API rejects the input (`422`)

1. The person submits and the API answers `422`. Each `detail` entry whose `loc` ends in `title` or `due_date` (as a path array or a plain field name) applies to that field. (AC-001.5)
2. The form shows that entry's `msg` under the field it names. Both values stay, nothing is added to the list, and focus moves to the first field with an error. (AC-001.5)

### F5 — Save fails (API down, timeout, unlisted answer)

1. The person submits. The API cannot be reached, takes longer than 5 s, or answers anything other than `201` or `422`. (AC-001.7)
2. The form message "The task could not be saved. Please try again." appears above the Add task button. Both values stay, and nothing is added to the list. (AC-001.7)
3. The person can press **Add task** again. The app never retries by itself. (AC-001.7)

## Screens

### S1 — Start page (`/`)

**Purpose:** see every task and add one. Criteria: AC-001.1 to AC-001.7.

**Page title (metadata):** "Tasks" (the layout template renders "Tasks · taskboard38-web").

**What the person sees, in order:**

1. `SiteHeader` (reused, unchanged).
2. `<main id="main-content">`
   1. Heading **h1 "Tasks"**. It uses the `.section-title` style, not the hero gradient.
   2. **Section "Add a task"** (h2), a card-styled form (`.card` look without the hover lift):
      - **Title**: a visible label and a text input, full width. No native `required` and no `maxLength`: a typed or pasted title over 200 characters must reach the check and show its message. The form uses `noValidate`.
      - Title field error (when present), shown directly under the input.
      - **Due date (optional)**: a visible label and a native date picker (`<input type="date">`).
      - Due date field error (when present), shown directly under the input. It only comes from a `422`.
      - Form message (when present), shown directly above the button.
      - **Add task** button (`.btn .btn-primary`), type submit.
   3. **Section "All tasks"** (h2). It holds exactly one of these:
      - the task list: an `<ol>`, because order matters. Each `<li>` holds the title (wraps; long words break) and, below or beside it in muted text, the due date as `<time dateTime="2026-12-24">2026-12-24</time>`, or the text "No due date". Dates are shown exactly as the API sends them, never formatted for a locale.
      - the empty message "No tasks yet"
      - the load error "Tasks could not be loaded. Please try again later."
3. `SiteFooter` (reused, unchanged).

```
+--------------------------------------------------------------+
| [T] taskboard38-web                 Health  Ready  Metrics   |
+--------------------------------------------------------------+
|  Tasks                                                (h1)   |
|                                                              |
|  +-- Add a task (h2) -------------------------------------+  |
|  | Title                                                  |  |
|  | [______________________________________________]       |  |
|  | ! Enter a title.                 (title error, if any) |  |
|  | Due date (optional)                                    |  |
|  | [ yyyy-mm-dd  v ]                                      |  |
|  | ! The task could not be saved. Please try again.       |  |
|  |                              (form message, if any)    |  |
|  | [ Add task ]                                           |  |
|  +--------------------------------------------------------+  |
|                                                              |
|  All tasks (h2)                                              |
|  +--------------------------------------------------------+  |
|  | Buy milk                                               |  |
|  | 2026-12-24                                             |  |
|  |--------------------------------------------------------|  |
|  | Call the plumber                                       |  |
|  | No due date                                            |  |
|  +--------------------------------------------------------+  |
+--------------------------------------------------------------+
| footer                                                       |
+--------------------------------------------------------------+
```

**Reuses:** `SiteHeader`, `SiteFooter`, the skip link and `<main id="main-content">` from the layout. From `globals.css`: `.section`, `.section-head`, `.section-title`, `.card` surface, `.btn`/`.btn-primary`, the `:focus-visible` ring and the colour tokens. The list rows follow the `.steps li` surface (border, radius, `--surface`) without the counter badge. New styles are only for the field, field error, form message and list row. They use the existing tokens.

**Not shown:** the template's hero, feature grid and "Get started" steps. No criterion asks for them, and they would push the tasks below the fold.

## States

### S1 list area ("All tasks")

| State | What the person sees |
|---|---|
| Loading | The page is rendered on the server, so the person sees no loading state for the list. They get the finished page, or the load error once the 3 s timeout has passed. |
| Success | The ordered list of tasks: title, and `YYYY-MM-DD` or "No due date". (AC-001.1) |
| Empty | "No tasks yet" as a plain paragraph in muted text, and no `<ol>` in the page. (AC-001.2) |
| Error | "Tasks could not be loaded. Please try again later." as a paragraph with a "!" mark, in place of the list. The create form above it still works. (AC-001.6) |
| Error, then a task is saved | The load error stays. Under it a line reads "Task saved. Reload the page to see all tasks." The list is not built from the one new task alone, because that would look like the only task. (AC-001.6, AC-001.3) |

### S1 create form

| State | What the person sees |
|---|---|
| Empty (initial) | Empty Title, empty Due date, enabled **Add task**, no messages. |
| Loading (submitting) | The button reads "Adding…", is disabled and has `aria-disabled`. The fields keep their values. A second submit cannot start. (AC-001.3, AC-001.7) |
| Success | The new task is the last list item. Both fields are cleared, all messages are removed, and the status region announces "Task added: Buy milk". (AC-001.3) |
| Client error: empty or whitespace title | Under Title: "Enter a title." Values are kept. No request is sent. (AC-001.4) |
| Client error: over 200 characters | Under Title: "The title can be at most 200 characters." Values are kept. No request is sent. (AC-001.4) |
| API `422` | The entry's `msg` under Title or Due date, as named by `loc`. Values are kept. Nothing is added. (AC-001.5) |
| API `422` naming no known field | Form message "The task could not be saved. Please try again." Values are kept. (AC-001.5) |
| Save failed (unreachable, over 5 s, `503`, any other status, a body that is not JSON) | Form message "The task could not be saved. Please try again." Values are kept. Nothing is added. (AC-001.7) |

Every message is cleared at the next submit and set again from that submit's result.

## Accessibility

- **Headings:** h1 "Tasks". h2 "Add a task" and h2 "All tasks", each section linked to its heading with `aria-labelledby`. The page has no other headings.
- **Keyboard order:** skip link → header brand → Health → Ready → Metrics → Title → Due date → Add task. The list items are text and take no focus. Enter in Title submits the form.
- **Labels:** each input has a visible `<label for>`: "Title", and "Due date (optional)". The button text is "Add task" (while saving, "Adding…").
- **Field errors:** each error sits in an element with an id. The input gets `aria-invalid="true"` and `aria-describedby` pointing to that id while the error is shown, and both are removed when it is cleared.
- **Form message:** `role="alert"`, so the save failure is announced as soon as it appears.
- **Success announcement:** a visually hidden `role="status"` (`aria-live="polite"`) region inside the form reads "Task added: <title>". In the load-error case it reads "Task saved. Reload the page to see all tasks."
- **Focus after each action:**
  - Successful create: focus goes to Title (now empty), ready for the next task.
  - Client validation error: focus goes to Title.
  - API `422`: focus goes to the first field with an error, Title before Due date.
  - Save failed, or a `422` naming no known field: focus stays on **Add task**. `role="alert"` announces the message.
  - Page load (any list state): nothing is focused automatically.
- **Colour-independent messages:** every error is shown in words with a "!" mark before it (`aria-hidden`, because the text says it all), not by red colour or a red border alone. "No due date" is written out, not shown as an empty or grey cell. The load error is a sentence, not an icon.
- **Text:** long titles wrap (`overflow-wrap: anywhere`) and never overflow at 320 px width or at 200 % zoom. Contrast uses the existing `--text`/`--muted` tokens in light and dark themes. The disabled button state also changes the text ("Adding…"), not only the opacity.
- **Motion:** the new list item appears without animation under `prefers-reduced-motion: reduce`, as `globals.css` already does.
