"use server";

import { postTask, SAVE_ERROR_MESSAGE } from "@/lib/tasks/api";
import type { Task, TaskFieldErrors } from "@/lib/tasks/types";
import { validateTask } from "@/lib/tasks/validate";

export type CreateTaskResult =
  | { status: "created"; task: Task }
  | { status: "invalid"; fields: TaskFieldErrors; form?: string }
  | { status: "failed"; form: string };

export async function createTaskAction(input: { title: string; dueDate: string }): Promise<CreateTaskResult> {
  const title = typeof input?.title === "string" ? input.title : "";
  const dueDate = typeof input?.dueDate === "string" ? input.dueDate : "";

  const errors = validateTask({ title });
  if (Object.keys(errors).length > 0) return { status: "invalid", fields: errors };

  const result = await postTask({ title: title.trim(), due_date: dueDate === "" ? null : dueDate });
  if (result.kind === "created") return { status: "created", task: result.task };
  if (result.kind === "rejected" && Object.keys(result.fields).length > 0) {
    return result.unknown
      ? { status: "invalid", fields: result.fields, form: SAVE_ERROR_MESSAGE }
      : { status: "invalid", fields: result.fields };
  }
  return { status: "failed", form: SAVE_ERROR_MESSAGE };
}
