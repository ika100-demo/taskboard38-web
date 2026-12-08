export interface Task {
  id: string;
  title: string;
  due_date: string | null;
  created_at: string;
}

export type TaskField = "title" | "due_date";
export type TaskFieldErrors = Partial<Record<TaskField, string>>;
