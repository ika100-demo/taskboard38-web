// Project-owned: wire this to your form so the contract check (tests/contract.test.ts) can drive it (spec 110).
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { expect, vi } from "vitest";

import { TaskBoard } from "@/app/_components/task-board";
import type { ContractAdapter, FieldErrors } from "@/lib/contract/engine";
import { validateTask } from "@/lib/tasks/validate";

const text = (selector: string): string | undefined =>
  document.querySelector(selector)?.textContent?.trim() || undefined;

export const adapter: ContractAdapter = {
  base: () => ({ title: "Buy milk", due_date: null }),
  validate: (_endpoint, body) => validateTask(body) as FieldErrors,
  showResponse: async (_endpoint, response) => {
    const previousUrl = process.env.TASK_API_URL;
    process.env.TASK_API_URL = "http://tasks.test";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify(response.body), {
          status: response.status,
          headers: { "content-type": "application/json" },
        }),
      ),
    );
    try {
      render(createElement(TaskBoard, { initialTasks: [], loadFailed: false }));
      fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Buy milk" } });
      fireEvent.click(screen.getByRole("button", { name: "Add task" }));
      await screen.findByRole("button", { name: "Adding…" }).catch(() => undefined);
      await waitFor(() => expect(screen.getByRole("button", { name: "Add task" })).toBeEnabled());

      const fields: FieldErrors = {};
      const title = text("#task-title-error");
      const dueDate = text("#task-due-date-error");
      if (title) fields.title = title;
      if (dueDate) fields.due_date = dueDate;
      return { fields, form: text("#task-form-message") };
    } finally {
      cleanup();
      vi.unstubAllGlobals();
      if (previousUrl === undefined) delete process.env.TASK_API_URL;
      else process.env.TASK_API_URL = previousUrl;
    }
  },
};
