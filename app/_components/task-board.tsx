"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import { createTaskAction } from "@/app/actions";
import type { Task, TaskFieldErrors } from "@/lib/tasks/types";
import { validateTask } from "@/lib/tasks/validate";

export type TaskBoardProps = { initialTasks: Task[]; loadFailed: boolean };

type FocusTarget = "title" | "due_date" | "button";

const SAVE_ERROR = "The task could not be saved. Please try again.";
const LOAD_ERROR = "Tasks could not be loaded. Please try again later.";
const SAVED_RELOAD = "Task saved. Reload the page to see all tasks.";

export function TaskBoard({ initialTasks, loadFailed }: TaskBoardProps) {
  const [tasks, setTasks] = useState<Task[]>(initialTasks);
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [errors, setErrors] = useState<TaskFieldErrors>({});
  const [formMessage, setFormMessage] = useState("");
  const [status, setStatus] = useState("");
  const [savedNotice, setSavedNotice] = useState(false);
  const [pending, setPending] = useState(false);
  const [focusRequest, setFocusRequest] = useState<{ target: FocusTarget; n: number } | null>(null);
  const setFocusTarget = (target: FocusTarget) => setFocusRequest((prev) => ({ target, n: (prev?.n ?? 0) + 1 }));

  const titleRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!focusRequest) return;
    const target = { title: titleRef, due_date: dateRef, button: buttonRef }[focusRequest.target];
    target.current?.focus();
  }, [focusRequest]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setErrors({});
    setFormMessage("");
    setStatus("");

    const clientErrors = validateTask({ title });
    if (Object.keys(clientErrors).length > 0) {
      setErrors(clientErrors);
      setFocusTarget("title");
      return;
    }

    setPending(true);
    try {
      const result = await createTaskAction({ title, dueDate });
      if (result.status === "created") {
        if (loadFailed) {
          setSavedNotice(true);
          setStatus(SAVED_RELOAD);
        } else {
          setTasks((current) => [...current, result.task]);
          setStatus(`Task added: ${result.task.title}`);
        }
        setTitle("");
        setDueDate("");
        setFocusTarget("title");
      } else if (result.status === "invalid") {
        setErrors(result.fields);
        if (result.form) setFormMessage(result.form);
        if (result.fields.title) setFocusTarget("title");
        else if (result.fields.due_date) setFocusTarget("due_date");
        else setFocusTarget("button");
      } else {
        setFormMessage(result.form);
        setFocusTarget("button");
      }
    } catch {
      setFormMessage(SAVE_ERROR);
      setFocusTarget("button");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <section aria-labelledby="add-task-title" className="section-block">
        <h2 id="add-task-title" className="block-title">
          Add a task
        </h2>
        <form noValidate onSubmit={onSubmit} className="task-form">
          <div className="field">
            <label htmlFor="task-title">Title</label>
            <input
              ref={titleRef}
              id="task-title"
              name="title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              aria-invalid={errors.title ? "true" : undefined}
              aria-describedby={errors.title ? "task-title-error" : undefined}
            />
            {errors.title ? (
              <p className="field-error">
                <span aria-hidden="true">!</span> <span id="task-title-error">{errors.title}</span>
              </p>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor="task-due-date">Due date (optional)</label>
            <input
              ref={dateRef}
              id="task-due-date"
              name="due_date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              aria-invalid={errors.due_date ? "true" : undefined}
              aria-describedby={errors.due_date ? "task-due-date-error" : undefined}
            />
            {errors.due_date ? (
              <p className="field-error">
                <span aria-hidden="true">!</span> <span id="task-due-date-error">{errors.due_date}</span>
              </p>
            ) : null}
          </div>
          {formMessage ? (
            <p role="alert" className="form-message">
              <span aria-hidden="true">!</span> <span id="task-form-message">{formMessage}</span>
            </p>
          ) : null}
          <button
            ref={buttonRef}
            type="submit"
            className="btn btn-primary"
            disabled={pending}
            aria-disabled={pending ? "true" : undefined}
          >
            {pending ? "Adding…" : "Add task"}
          </button>
          <p role="status" aria-live="polite" className="visually-hidden">
            {status}
          </p>
        </form>
      </section>

      <section aria-labelledby="all-tasks-title" className="section-block">
        <h2 id="all-tasks-title" className="block-title">
          All tasks
        </h2>
        {loadFailed ? (
          <>
            <p className="load-error">
              <span aria-hidden="true">!</span> {LOAD_ERROR}
            </p>
            {savedNotice ? <p className="muted">{SAVED_RELOAD}</p> : null}
          </>
        ) : tasks.length === 0 ? (
          <p className="muted">No tasks yet</p>
        ) : (
          <ol className="task-list">
            {tasks.map((task) => (
              <li key={task.id}>
                <span className="task-title">{task.title}</span>
                {task.due_date ? (
                  <time dateTime={task.due_date} className="muted">
                    {task.due_date}
                  </time>
                ) : (
                  <span className="muted">No due date</span>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}
