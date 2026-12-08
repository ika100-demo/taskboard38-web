import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import HomePage from "@/app/page";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

async function open(impl: () => Promise<Response>) {
  vi.stubGlobal("fetch", vi.fn().mockImplementation(impl));
  render(await HomePage());
}

beforeEach(() => {
  process.env.TASK_API_URL = "http://tasks.test";
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("HomePage", () => {
  it("owns the main landmark the skip link targets", async () => {
    await open(() => Promise.resolve(json(200, [])));
    expect(screen.getByRole("main")).toHaveAttribute("id", "main-content");
  });

  it("lists tasks in API order", async () => {
    await open(() =>
      Promise.resolve(
        json(200, [
          { id: "1", title: "Alpha", due_date: null, created_at: "2026-12-01T10:00:00Z" },
          { id: "2", title: "Beta", due_date: "2026-12-24", created_at: "2026-12-02T10:00:00Z" },
        ]),
      ),
    );
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items.map((i) => i.textContent)).toEqual([expect.stringContaining("Alpha"), expect.stringContaining("Beta")]);
  });

  it("shows the empty state for no tasks", async () => {
    await open(() => Promise.resolve(json(200, [])));
    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it.each([
    ["503", () => Promise.resolve(json(503, {}))],
    ["network error", () => Promise.reject(new Error("ECONNREFUSED"))],
  ])("shows the load error and keeps the form on %s", async (_name, impl) => {
    await open(impl);
    expect(screen.getByText(/Tasks could not be loaded/)).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toBeInTheDocument();
  });

  it("keeps a single level-1 heading and the two section headings", async () => {
    await open(() => Promise.resolve(json(200, [])));
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Add a task", "All tasks"]);
  });
});
