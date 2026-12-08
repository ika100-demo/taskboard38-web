import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import Page from "@/app/page";

const tasks = [
  { id: "1", title: "First task", due_date: "2026-12-24", created_at: "2026-12-01T10:00:00Z" },
  { id: "2", title: "Second task", due_date: null, created_at: "2026-12-02T10:00:00Z" },
  { id: "3", title: "Third task", due_date: "2027-01-05", created_at: "2026-12-03T10:00:00Z" },
];

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

async function open() {
  render(await Page());
}

beforeEach(() => {
  process.env.TASK_API_URL = "http://tasks.test";
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("start page", () => {
  it("AC-001.1 lists every task in API order with its due date or 'No due date'", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(200, tasks)));
    await open();
    expect(screen.getByRole("heading", { level: 1, name: "Tasks" })).toBeInTheDocument();
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("First task");
    expect(items[0]).toHaveTextContent("2026-12-24");
    expect(items[1]).toHaveTextContent("Second task");
    expect(items[1]).toHaveTextContent("No due date");
    expect(items[2]).toHaveTextContent("Third task");
    expect(items[2]).toHaveTextContent("2027-01-05");
  });

  it("AC-001.2 shows 'No tasks yet' and no list for []", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(200, [])));
    await open();
    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it.each([
    ["unreachable", () => Promise.reject(new Error("ECONNREFUSED"))],
    ["timed out", () => Promise.reject(new DOMException("timed out", "TimeoutError"))],
    ["503", () => Promise.resolve(json(503, { detail: "Task storage is unavailable" }))],
    ["500", () => Promise.resolve(json(500, {}))],
  ])("AC-001.6 still renders with the load error and the create form when the API is %s", async (_name, impl) => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(impl));
    await open();
    expect(screen.getByText(/Tasks could not be loaded\. Please try again later\./)).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add task" })).toBeInTheDocument();
  });
});
