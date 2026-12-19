import type { Priority, Profile, TaskStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const ROLE_STYLE: Record<Profile["role"], string> = {
  admin: "bg-ink text-lime",
  mentor: "bg-cyan/20 text-cyan-900",
  intern: "bg-cream-2 text-muted",
};

export function RoleBadge({ role, className }: { role: Profile["role"]; className?: string }) {
  return <span className={cn("pill px-2 py-px text-[10px] tracking-wide uppercase", ROLE_STYLE[role], className)}>{role}</span>;
}

const PRIORITY_STYLE: Record<Priority, string> = {
  high: "bg-red-100 text-red-700",
  medium: "bg-amber-100 text-amber-800",
  low: "bg-cream-2 text-muted",
};

export function PriorityBadge({ priority }: { priority: Priority }) {
  return <span className={cn("pill px-2 py-px text-[10px] uppercase", PRIORITY_STYLE[priority])}>{priority}</span>;
}

export const STATUS_META: Record<TaskStatus, { label: string; dot: string }> = {
  todo: { label: "To do", dot: "bg-faint" },
  in_progress: { label: "In progress", dot: "bg-cyan" },
  done: { label: "Done", dot: "bg-lime" },
  removed: { label: "Removed", dot: "bg-red-400" },
};
