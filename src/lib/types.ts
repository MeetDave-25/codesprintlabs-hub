export type Role = "intern" | "mentor" | "admin";
export type Status = "pending" | "approved" | "rejected";
export type TaskStatus = "todo" | "in_progress" | "done" | "removed";
export type Priority = "low" | "medium" | "high";

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  role: Role;
  status: Status;
  title: string;
  avatar_color: string;
  created_at: string;
  /** Signed in through a codesprintlabs.com account. */
  linked?: boolean;
}

export interface Channel {
  id: string;
  name: string | null;
  description: string;
  is_dm: boolean;
  created_at: string;
  channel_members?: { user_id: string }[];
  /** Latest top-level message (for the chat inbox). */
  last?: { user_id: string | null; body: string; created_at: string } | null;
}

export interface Message {
  id: string;
  channel_id: string;
  user_id: string | null;
  /** Set on thread replies: the thread's first message. */
  parent_id?: string | null;
  body: string;
  created_at: string;
  edited_at: string | null;
  deleted?: boolean;
  updated_at: string;
  reply_count?: number;
  last_reply_at?: string | null;
  reply_users?: string[];
  reactions?: { emoji: string; users: string[] }[];
  /** Client-only: shown instantly while the server saves it / saving failed. */
  pending?: boolean;
  failed?: boolean;
}

export interface DailyReport {
  id: string;
  user_id: string;
  report_date: string;
  hours: number;
  completed: string[];
  in_progress: string[];
  removed: string[];
  blockers: string;
  notes: string;
  /** Team Pulse, 1–5 (optional). */
  mood?: number | null;
  confidence?: number | null;
  /** Why hours went beyond what focus sprints measured (required when they do). */
  extra_reason?: string;
  /** Focus-sprint minutes measured on that day. */
  tracked_minutes?: number;
  created_at: string;
  updated_at: string;
  comment_count?: number;
}

export interface ReportComment {
  id: string;
  report_id: string;
  user_id: string;
  body: string;
  created_at: string;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: Priority;
  assignee_id: string | null;
  created_by: string | null;
  due_date: string | null;
  created_at: string;
  updated_at: string;
  /** Focus-sprint minutes spent on this task (finished sprints). */
  tracked_minutes?: number;
}

export interface Sprint {
  id: string;
  user_id: string;
  label: string;
  planned_minutes: number;
  started_at: string;
  ended_at: string | null;
  /** Set when it ends, and at each break (work before a break counts at once). */
  minutes: number | null;
  task_id?: string | null;
  /** On a break since then. */
  paused_at: string | null;
  /** Finished breaks, in seconds: the sprint ends that much later. */
  break_seconds: number;
  /** The hub was closed for too long while it ran: no XP (the minutes still count). */
  app_closed?: boolean;
  /** Why they're on a break: only for the person themself, mentors and admins. */
  break_reason?: string | null;
}

export interface SprintBreak {
  id: string;
  user_id: string;
  reason: string;
  started_at: string;
  ended_at: string | null;
  /** False once ended: they ended the sprint instead of continuing it. */
  came_back: boolean;
}

export interface Kudos {
  id: string;
  from_user: string;
  to_user: string;
  emoji: string;
  message: string;
  created_at: string;
}
