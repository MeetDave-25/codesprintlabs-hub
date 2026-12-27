/** A person's internship on codesprintlabs.com, as shown in the hub. Shared by server and browser. */

export type WebsiteTaskStatus = "todo" | "pending" | "approved" | "rejected";

export interface WebsiteTask {
  id: string;
  title: string;
  description: string;
  points: number;
  day: number | null;
  due: string | null;
  internship: string;
  team: string | null;
  status: WebsiteTaskStatus;
  /** Marks given by the reviewer (approved tasks only). */
  marks: number | null;
  feedback: string;
  link: string | null;
  submittedAt: string | null;
  /** The person's answer to "share this with the team?"; null = not asked yet. */
  shared: boolean | null;
}

export interface WebsiteInternship {
  id: string;
  title: string;
  domain: string;
  location: string;
  status: "approved" | "completion_requested" | "completed";
  start: string | null;
  end: string | null;
}

export interface WebsiteTeamMember {
  name: string;
  role: string;
  /** Their hub account, if they have opened the hub. */
  hubId: string | null;
  color: string | null;
}

export interface WebsiteTeam {
  id: string;
  title: string;
  description: string;
  status: string;
  internship: string;
  techStack: string;
  repoUrl: string | null;
  due: string | null;
  members: WebsiteTeamMember[];
}

export interface WebsiteSubmission {
  id: string;
  name: string;
  hubId: string | null;
  color: string | null;
  task: string;
  internship: string;
  status: WebsiteTaskStatus;
  marks: number | null;
  link: string | null;
  submittedAt: string | null;
}

export interface WebsiteWork {
  /** False when this hub account isn't connected to a website account. */
  linked: boolean;
  internships: WebsiteInternship[];
  teams: WebsiteTeam[];
  tasks: WebsiteTask[];
  /** Mentors and admins: the newest submissions from everyone. */
  submissions: WebsiteSubmission[];
}

/** One person on the points leaderboard: marks from approved tasks on codesprintlabs.com. */
export interface PointsRow {
  id: string; // website user id
  hubId: string | null; // null = never opened the hub
  name: string;
  color: string | null;
  me: boolean;
  points: number;
  weekPoints: number;
  tasks: number;
  weekTasks: number;
  /** Equal points share a rank. */
  rank: number;
  weekRank: number;
}

export const EMPTY_WORK: WebsiteWork = { linked: false, internships: [], teams: [], tasks: [], submissions: [] };

/** We ask about a submission for a few days, once. */
const ASK_FOR_MS = 3 * 24 * 60 * 60 * 1000;

export function tasksToAskAbout(tasks: WebsiteTask[], now: number): WebsiteTask[] {
  return tasks.filter(
    (t) => t.shared === null && t.submittedAt && (t.status === "pending" || t.status === "approved") && now - Date.parse(t.submittedAt) < ASK_FOR_MS,
  );
}
