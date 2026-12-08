import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CreateTaskResult } from "@/app/actions";
import { TaskBoard } from "@/app/_components/task-board";
import type { Task } from "@/lib/tasks/types";

const createTaskAction = vi.hoisted(() => vi.fn());
vi.mock("@/app/actions", () => ({ createTaskAction }));

const existing: Task = { id: "1", title: "Existing", due_date: null, created_at: "2026-12-01T10:00:00Z" };
const SAVE = "The task could not be saved. Please try again.";

function fill(title: string, date = "") {
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: title } });
  if (date) fireEvent.change(screen.getByLabelText("Due date (optional)"), { target: { value: date } });
}
function submit() {
  fireEvent.click(screen.getByRole("button", { name: "Add task" }));
}
function mockResult(result: CreateTaskResult) {
  createTaskAction.mockResolvedValue(result);
}

beforeEach(() => {
  createTaskAction.mockReset();
});

describe("TaskBoard", () => {
  it("AC-001.1 renders the given tasks in order with dates and 'No due date'", () => {
    const tasks = [{ ...existing, title: "A", due_date: "2026-12-24" }, { ...existing, id: "2", title: "B" }];
    render(<TaskBoard initialTasks={tasks} loadFailed={false} />);
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("A");
    expect(items[0]).toHaveTextContent("2026-12-24");
    expect(items[1]).toHaveTextContent("B");
    expect(items[1]).toHaveTextContent("No due date");
  });

  it("AC-001.2 shows 'No tasks yet' and no list when empty", () => {
    render(<TaskBoard initialTasks={[]} loadFailed={false} />);
    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("AC-001.3 sends the title and date, appends the task at the end and clears both fields", async () => {
    const created: Task = { id: "2", title: "Buy milk", due_date: "2026-12-24", created_at: "2026-12-02T10:00:00Z" };
    mockResult({ status: "created", task: created });
    render(<TaskBoard initialTasks={[existing]} loadFailed={false} />);
    fill("Buy milk", "2026-12-24");
    submit();
    await waitFor(() => expect(within(screen.getByRole("list")).getAllByRole("listitem")).toHaveLength(2));
    expect(createTaskAction).toHaveBeenCalledTimes(1);
    expect(createTaskAction).toHaveBeenCalledWith({ title: "Buy milk", dueDate: "2026-12-24" });
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items[1]).toHaveTextContent("Buy milk");
    expect(items[1]).toHaveTextContent("2026-12-24");
    expect(screen.getByLabelText("Title")).toHaveValue("");
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("");
  });

  it("AC-001.3 replaces 'No tasks yet' by a list holding the new task", async () => {
    mockResult({ status: "created", task: { ...existing, id: "9", title: "Only one" } });
    render(<TaskBoard initialTasks={[]} loadFailed={false} />);
    fill("Only one");
    submit();
    await waitFor(() => expect(screen.getByRole("list")).toBeInTheDocument());
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("AC-001.3 passes an empty due date when none is picked", async () => {
    mockResult({ status: "created", task: existing });
    render(<TaskBoard initialTasks={[]} loadFailed={false} />);
    fill("Buy milk");
    submit();
    await waitFor(() => expect(createTaskAction).toHaveBeenCalledWith({ title: "Buy milk", dueDate: "" }));
  });

  it.each([
    ["empty", "", "Enter a title."],
    ["whitespace only", "   ", "Enter a title."],
    ["longer than 200 characters", "a".repeat(201), "The title can be at most 200 characters."],
  ])("AC-001.4 shows an error at the title for a title that is %s and sends nothing", async (_n, title, message) => {
    render(<TaskBoard initialTasks={[existing]} loadFailed={false} />);
    fill(title, "2026-12-24");
    submit();
    const input = await screen.findByLabelText("Title");
    await waitFor(() => expect(screen.getByText(message)).toBeInTheDocument());
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-describedby", "task-title-error");
    expect(screen.getByText(message)).toHaveAttribute("id", "task-title-error");
    expect(input).toHaveValue(title);
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("2026-12-24");
    expect(createTaskAction).not.toHaveBeenCalled();
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("AC-001.5 shows the 422 messages at their fields, keeps values and adds nothing", async () => {
    mockResult({ status: "invalid", fields: { title: "Title rejected", due_date: "Date rejected" } });
    render(<TaskBoard initialTasks={[existing]} loadFailed={false} />);
    fill("Buy milk", "2026-12-24");
    submit();
    expect(await screen.findByText("Title rejected")).toBeInTheDocument();
    expect(screen.getByText("Date rejected")).toBeInTheDocument();
    expect(screen.getByText("Title rejected")).toHaveAttribute("id", "task-title-error");
    expect(screen.getByText("Date rejected")).toHaveAttribute("id", "task-due-date-error");
    expect(screen.getByLabelText("Title")).toHaveAttribute("aria-describedby", "task-title-error");
    expect(screen.getByLabelText("Due date (optional)")).toHaveAttribute("aria-describedby", "task-due-date-error");
    expect(screen.getByLabelText("Title")).toHaveValue("Buy milk");
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("2026-12-24");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("AC-001.6 shows the load error instead of the list, with the form still shown", () => {
    render(<TaskBoard initialTasks={[]} loadFailed={true} />);
    expect(screen.getByText(/Tasks could not be loaded\. Please try again later\./)).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toBeInTheDocument();
  });

  it("AC-001.7 shows the save error, keeps values and adds nothing when the action reports failure", async () => {
    mockResult({ status: "failed", form: SAVE });
    render(<TaskBoard initialTasks={[existing]} loadFailed={false} />);
    fill("Buy milk", "2026-12-24");
    submit();
    expect(await screen.findByText(SAVE)).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue("Buy milk");
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("2026-12-24");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("AC-001.7 shows the save error when the action throws", async () => {
    createTaskAction.mockRejectedValue(new Error("network"));
    render(<TaskBoard initialTasks={[existing]} loadFailed={false} />);
    fill("Buy milk");
    submit();
    expect(await screen.findByText(SAVE)).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue("Buy milk");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });
});
