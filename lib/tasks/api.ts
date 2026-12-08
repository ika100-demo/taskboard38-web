import { logger } from "@/lib/logger";
import type { Task, TaskFieldErrors } from "./types";

// Server-side only: imported by app/page.tsx and app/actions.ts, never by client code.

export const LOAD_ERROR_MESSAGE = "Tasks could not be loaded. Please try again later.";
export const SAVE_ERROR_MESSAGE = "The task could not be saved. Please try again.";

export type ListResult = { ok: true; tasks: Task[] } | { ok: false };

export type PostResult =
  | { kind: "created"; task: Task }
  | { kind: "rejected"; fields: TaskFieldErrors; unknown: boolean }
  | { kind: "failed" };

const LIST_TIMEOUT_MS = 3000;
const POST_TIMEOUT_MS = 5000;

function tasksUrl(op: string): URL | null {
  const base = process.env.TASK_API_URL;
  if (!base) {
    logger.error("task api call failed", { op, error: "TASK_API_URL is not set" });
    return null;
  }
  try {
    return new URL("/tasks", base);
  } catch {
    logger.error("task api call failed", { op, error: "TASK_API_URL is not a valid URL" });
    return null;
  }
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "unknown";
}

function isTask(value: unknown): value is Task {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.title === "string" &&
    (v.due_date === null || typeof v.due_date === "string") &&
    typeof v.created_at === "string"
  );
}

/** 200 with a JSON array -> ok with the tasks in the API's order; anything else -> { ok: false }. */
export async function listTasks(): Promise<ListResult> {
  const url = tasksUrl("list");
  if (!url) return { ok: false };
  try {
    const response = await fetch(url, {
      method: "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(LIST_TIMEOUT_MS),
    });
    if (response.status !== 200) {
      logger.warn("task api call failed", { op: "list", status: response.status });
      return { ok: false };
    }
    const body: unknown = await response.json();
    if (!Array.isArray(body)) {
      logger.warn("task api call failed", { op: "list", status: response.status, error: "body is not an array" });
      return { ok: false };
    }
    return { ok: true, tasks: body as Task[] };
  } catch (error) {
    logger.warn("task api call failed", { op: "list", error: errorName(error) });
    return { ok: false };
  }
}

function mapRejection(body: unknown): { fields: TaskFieldErrors; unknown: boolean } | null {
  if (typeof body !== "object" || body === null) return null;
  const detail = (body as Record<string, unknown>).detail;
  if (!Array.isArray(detail)) return null;
  const fields: TaskFieldErrors = {};
  let unknown = false;
  for (const entry of detail) {
    const e = (typeof entry === "object" && entry !== null ? entry : {}) as Record<string, unknown>;
    const loc: unknown = e.loc;
    const field: unknown = Array.isArray(loc) ? (loc as unknown[])[loc.length - 1] : loc;
    if ((field === "title" || field === "due_date") && typeof e.msg === "string") {
      if (fields[field] === undefined) fields[field] = e.msg;
    } else {
      unknown = true;
    }
  }
  return { fields, unknown };
}

export async function postTask(input: { title: string; due_date: string | null }): Promise<PostResult> {
  const url = tasksUrl("create");
  if (!url) return { kind: "failed" };
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: input.title, due_date: input.due_date }),
      cache: "no-store",
      signal: AbortSignal.timeout(POST_TIMEOUT_MS),
    });
    if (response.status === 201) {
      const body: unknown = await response.json();
      if (isTask(body)) return { kind: "created", task: body };
      logger.warn("task api call failed", { op: "create", status: 201, error: "malformed task" });
      return { kind: "failed" };
    }
    if (response.status === 422) {
      const rejection = mapRejection(await response.json());
      if (rejection) return { kind: "rejected", ...rejection };
    }
    logger.warn("task api call failed", { op: "create", status: response.status });
    return { kind: "failed" };
  } catch (error) {
    logger.warn("task api call failed", { op: "create", error: errorName(error) });
    return { kind: "failed" };
  }
}
