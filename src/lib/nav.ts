import {
  ClipboardList,
  House,
  KanbanSquare,
  LayoutDashboard,
  MessagesSquare,
  Users,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  short: string; // label for the mobile tab bar
  icon: LucideIcon;
  staffOnly?: boolean;
}

/** Main destinations, in sidebar order. */
export const NAV: NavItem[] = [
  { href: "/hub", label: "Home", short: "Home", icon: House },
  { href: "/hub/reports", label: "Daily report", short: "Report", icon: ClipboardList },
  { href: "/hub/chat", label: "Chat", short: "Chat", icon: MessagesSquare },
  { href: "/hub/tasks", label: "Task board", short: "Tasks", icon: KanbanSquare },
  { href: "/hub/dashboard", label: "Mentor dashboard", short: "Dashboard", icon: LayoutDashboard, staffOnly: true },
  { href: "/hub/members", label: "Members", short: "Members", icon: Users, staffOnly: true },
];

export function isActive(pathname: string, href: string): boolean {
  if (href === "/hub") return pathname === "/hub";
  if (href === "/hub/chat") return pathname.startsWith("/hub/chat") || pathname.startsWith("/hub/c/");
  return pathname.startsWith(href);
}
