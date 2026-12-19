import type { TaskStatus } from "@/lib/types";

export const COLUMNS: { status: TaskStatus; title: string }[] = [
  { status: "todo", title: "To do" },
  { status: "in_progress", title: "In progress" },
  { status: "done", title: "Done" },
  { status: "removed", title: "Removed" },
];
