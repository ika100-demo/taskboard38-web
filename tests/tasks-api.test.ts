import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { listTasks, postTask } from "@/lib/tasks/api";
import { validateTask } from "@/lib/tasks/validate";

const task = { id: "1", title: "Buy milk", due_date: "2026-12-24", created_at: "2026-12-01T10:00:00Z" };

function json(status: number, body: unknown): Response {
  if (status === 204) return new Response(null, { status });
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function text(status: number, body: string): Response {
  return new Response(body, { status, headers: { "content-type": "text/plain" } });
}

beforeEach(() => {
  process.env.TASK_API_URL = "http://tasks.test";
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AC-001.1 listTasks", () => {
  it("AC-001.1 reads GET /tasks without caching, with a timeout signal, and keeps the API order", async () => {
    const second = { ...task, id: "2", title: "Walk dog", due_date: null };
    const fetchMock = vi.fn().mockResolvedValue(json(200, [task, second]));
    vi.stubGlobal("fetch", fetchMock);
    const result = await listTasks();
    expect(result).toEqual({ ok: true, tasks: [task, second] });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("http://tasks.test/tasks");
    expect(init.method).toBe("GET");
    expect(init.cache).toBe("no-store");
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });
});

describe("AC-001.2 listTasks", () => {
  it("AC-001.2 returns ok with no tasks for []", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(200, [])));
    expect(await listTasks()).toEqual({ ok: true, tasks: [] });
  });
});

describe("AC-001.6 listTasks failures", () => {
  it("AC-001.6 reports not ok when the API cannot be reached or the request is aborted", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("ECONNREFUSED")));
    expect(await listTasks()).toEqual({ ok: false });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new DOMException("timed out", "TimeoutError")));
    expect(await listTasks()).toEqual({ ok: false });
  });

  it.each([503, 500, 404, 201, 204])("AC-001.6 reports not ok for status %i", async (status) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(status, [task])));
    expect(await listTasks()).toEqual({ ok: false });
  });

  it("AC-001.6 reports not ok for a 200 with a non-JSON body", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(text(200, "<html>oops</html>")));
    expect(await listTasks()).toEqual({ ok: false });
  });

  it("AC-001.6 reports not ok for a 200 with a JSON body that is not an array", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(200, {})));
    expect(await listTasks()).toEqual({ ok: false });
  });

  it("AC-001.6 limits the request to 3000 ms", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(200, [])));
    await listTasks();
    expect(timeout).toHaveBeenCalledWith(3000);
    timeout.mockRestore();
  });
});

describe("AC-001.3 postTask", () => {
  it("AC-001.3 sends POST /tasks with the JSON body and returns the created task", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(201, task));
    vi.stubGlobal("fetch", fetchMock);
    const result = await postTask({ title: "Buy milk", due_date: "2026-12-24" });
    expect(result).toEqual({ kind: "created", task });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("http://tasks.test/tasks");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("content-type")).toBe("application/json");
    expect(JSON.parse(init.body)).toEqual({ title: "Buy milk", due_date: "2026-12-24" });
    expect(init.cache).toBe("no-store");
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("AC-001.3 sends due_date null when no date is given", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(201, { ...task, due_date: null }));
    vi.stubGlobal("fetch", fetchMock);
    await postTask({ title: "Buy milk", due_date: null });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ title: "Buy milk", due_date: null });
  });
});

describe("AC-001.4 validateTask", () => {
  it("AC-001.4 accepts a title of 1 and of 200 characters after trimming", () => {
    expect(validateTask({ title: "a" })).toEqual({});
    expect(validateTask({ title: `  ${"a".repeat(200)}  ` })).toEqual({});
  });

  it.each([[""], ["   "], [undefined], [42]])("AC-001.4 requires a title (%s)", (title) => {
    expect(validateTask({ title }).title).toBe("Enter a title.");
  });

  it("AC-001.4 rejects a title longer than 200 characters after trimming", () => {
    expect(validateTask({ title: "a".repeat(201) }).title).toBe("The title can be at most 200 characters.");
  });
});

describe("AC-001.5 postTask 422", () => {
  it("AC-001.5 maps detail entries by the last element of loc, first message per field wins", async () => {
    const detail = [
      { loc: ["body", "title"], msg: "too long", type: "x", rule: "title-max" },
      { loc: ["body", "title"], msg: "second", type: "x" },
      { loc: ["body", "due_date"], msg: "bad date", type: "x" },
    ];
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(422, { detail })));
    expect(await postTask({ title: "x", due_date: null })).toEqual({
      kind: "rejected",
      fields: { title: "too long", due_date: "bad date" },
      unknown: false,
    });
  });

  it("AC-001.5 accepts loc as a plain field name and flags unknown fields", async () => {
    const detail = [
      { loc: "title", msg: "nope", type: "x" },
      { loc: ["body", "other"], msg: "huh", type: "x" },
    ];
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(422, { detail })));
    expect(await postTask({ title: "x", due_date: null })).toEqual({
      kind: "rejected",
      fields: { title: "nope" },
      unknown: true,
    });
  });
});

describe("AC-001.7 postTask failures", () => {
  it("AC-001.7 fails when the API cannot be reached or the request is aborted", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("ECONNREFUSED")));
    expect(await postTask({ title: "x", due_date: null })).toEqual({ kind: "failed" });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new DOMException("timed out", "TimeoutError")));
    expect(await postTask({ title: "x", due_date: null })).toEqual({ kind: "failed" });
  });

  it.each([503, 500, 400, 200])("AC-001.7 fails for status %i", async (status) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(status, { detail: "x" })));
    expect(await postTask({ title: "x", due_date: null })).toEqual({ kind: "failed" });
  });

  it("AC-001.7 fails for a 201 with a non-JSON body", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(text(201, "created")));
    expect(await postTask({ title: "x", due_date: null })).toEqual({ kind: "failed" });
  });

  it.each([[{}], [{ id: "1" }], [{ ...task, title: 5 }], [[task]]])(
    "AC-001.7 fails for a 201 with a malformed task body %j",
    async (body) => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(201, body)));
      expect(await postTask({ title: "x", due_date: null })).toEqual({ kind: "failed" });
    },
  );

  it("AC-001.7 limits the request to 5000 ms", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(201, task)));
    await postTask({ title: "x", due_date: null });
    expect(timeout).toHaveBeenCalledWith(5000);
    timeout.mockRestore();
  });

  it("AC-001.7 fails for a 422 whose detail is not a list", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(422, { detail: "broken" })));
    expect(await postTask({ title: "x", due_date: null })).toEqual({ kind: "failed" });
  });
});
