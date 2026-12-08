import type { TaskFieldErrors } from "./types";

export const TITLE_REQUIRED_MESSAGE = "Enter a title.";
export const TITLE_TOO_LONG_MESSAGE = "The title can be at most 200 characters.";
export const TITLE_MAX = 200;

/** Returns {} when valid. Only the trimmed title is checked; due_date is never looked at. */
export function validateTask(body: Record<string, unknown>): TaskFieldErrors {
  const title = body.title;
  if (typeof title !== "string" || title.trim() === "") {
    return { title: TITLE_REQUIRED_MESSAGE };
  }
  if (title.trim().length > TITLE_MAX) {
    return { title: TITLE_TOO_LONG_MESSAGE };
  }
  return {};
}
