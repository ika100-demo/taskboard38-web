import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { createTaskAction } from "@/app/actions";

const task = { id: "1", title: "Buy milk", due_date: "2026-12-24", created_at: "2026-12-01T10:00:00Z" };

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

beforeEach(() => {
  process.env.TASK_API_URL = "http://tasks.test";
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createTaskAction", () => {
  it("AC-001.3 posts the trimmed title and date and returns the created task", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(201, task));
    vi.stubGlobal("fetch", fetchMock);
    const result = await createTaskAction({ title: "  Buy milk  ", dueDate: "2026-12-24" });
    expect(result).toEqual({ status: "created", task });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ title: "Buy milk", due_date: "2026-12-24" });
  });

  it("AC-001.3 sends due_date null when no date is picked", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(201, { ...task, due_date: null }));
    vi.stubGlobal("fetch", fetchMock);
    await createTaskAction({ title: "Buy milk", dueDate: "" });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ title: "Buy milk", due_date: null });
  });

  it.each([[""], ["   "], ["a".repeat(201)]])("AC-001.4 sends no request for an invalid title (%#)", async (title) => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const result = await createTaskAction({ title, dueDate: "" });
    expect(result.status).toBe("invalid");
    if (result.status === "invalid") expect(result.fields.title).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("AC-001.5 returns the field messages of a 422", async () => {
    const detail = [
      { loc: ["body", "title"], msg: "Title is bad", type: "x" },
      { loc: ["body", "due_date"], msg: "Date is bad", type: "x" },
    ];
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(422, { detail })));
    const result = await createTaskAction({ title: "x", dueDate: "2026-12-24" });
    expect(result).toMatchObject({ status: "invalid", fields: { title: "Title is bad", due_date: "Date is bad" } });
  });

  it("AC-001.5 adds the save error as form message when a 422 entry names an unknown field", async () => {
    const detail = [
      { loc: ["body", "title"], msg: "Title is bad", type: "x" },
      { loc: ["body", "other"], msg: "?", type: "x" },
    ];
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(422, { detail })));
    const result = await createTaskAction({ title: "x", dueDate: "" });
    expect(result).toMatchObject({
      status: "invalid",
      fields: { title: "Title is bad" },
      form: "The task could not be saved. Please try again.",
    });
  });

  it("AC-001.7 fails with the save message for a 422 that names no known field", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(422, { detail: [{ loc: ["body", "x"], msg: "?", type: "x" }] })));
    expect(await createTaskAction({ title: "x", dueDate: "" })).toEqual({
      status: "failed",
      form: "The task could not be saved. Please try again.",
    });
  });

  it.each([503, 500, 400])("AC-001.7 fails with the save message for status %i", async (status) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(status, {})));
    expect(await createTaskAction({ title: "x", dueDate: "" })).toEqual({
      status: "failed",
      form: "The task could not be saved. Please try again.",
    });
  });

  it("AC-001.7 fails with the save message when the API is unreachable or times out", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new DOMException("timed out", "TimeoutError")));
    expect(await createTaskAction({ title: "x", dueDate: "" })).toEqual({
      status: "failed",
      form: "The task could not be saved. Please try again.",
    });
  });
});
