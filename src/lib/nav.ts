import {
  Briefcase,
  ClipboardList,
  House,
  KanbanSquare,
  LayoutDashboard,
  MessagesSquare,
  Trophy,
  Users,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  short: string; // label for the mobile tab bar
  icon: LucideIcon;
  staffOnly?: boolean;
  /** Interns only: mentors and admins don't log hours. */
  internOnly?: boolean;
  /** Not in the phone tab bar (it's full): listed in the "More" menu instead. */
  inMenu?: boolean;
}

/** Main destinations, in sidebar order. */
export const NAV: NavItem[] = [
  { href: "/hub", label: "Home", short: "Home", icon: House },
  { href: "/hub/reports", label: "Daily report", short: "Report", icon: ClipboardList, internOnly: true },
  { href: "/hub/chat", label: "Chat", short: "Chat", icon: MessagesSquare },
  { href: "/hub/tasks", label: "Task board", short: "Tasks", icon: KanbanSquare },
  { href: "/hub/work", label: "My internship", short: "Internship", icon: Briefcase, internOnly: true, inMenu: true },
  { href: "/hub/work", label: "Internship teams", short: "Teams", icon: Briefcase, staffOnly: true, inMenu: true },
  { href: "/hub/team", label: "Team & kudos", short: "Team", icon: Trophy, inMenu: true },
  { href: "/hub/dashboard", label: "Mentor dashboard", short: "Dashboard", icon: LayoutDashboard, staffOnly: true },
  { href: "/hub/members", label: "Members", short: "Members", icon: Users, staffOnly: true },
];

/** Sidebar / menu items for this person. */
export function navFor(isStaff: boolean) {
  return NAV.filter((n) => (isStaff ? !n.internOnly : !n.staffOnly));
}

/** The 4 phone tabs (the rest go in "More"). Staff get the dashboard instead of the report form. */
export function mobileTabs(isStaff: boolean) {
  const order = isStaff
    ? ["/hub", "/hub/dashboard", "/hub/chat", "/hub/tasks"]
    : ["/hub", "/hub/reports", "/hub/chat", "/hub/tasks"];
  return order.map((href) => NAV.find((n) => n.href === href)!);
}

export function isActive(pathname: string, href: string): boolean {
  if (href === "/hub") return pathname === "/hub";
  if (href === "/hub/chat") return pathname.startsWith("/hub/chat") || pathname.startsWith("/hub/c/");
  return pathname.startsWith(href);
}
