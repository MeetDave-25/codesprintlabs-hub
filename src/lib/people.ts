import type { Profile } from "./types";

/** One internship application on codesprintlabs.com (from /api/website/enrollments). */
export interface Enrollment {
  id: string;
  user_id: string;
  name: string;
  email: string;
  phone: string;
  college: string;
  course: string;
  internship: string;
  domain: string;
  status: string; // pending | approved | rejected | withdrawn
  withdrawn: boolean;
  applied_at: string;
  approved_at: string | null;
  start_date: string | null;
  end_date: string | null;
  hub_status: string | null; // null = never signed in to the hub
  hub_user_id: string | null;
}

/**
 * Where someone stands, in one word:
 * using      approved internship and active in the hub
 * not_joined approved internship but never opened the hub
 * pending    applied, waiting for approval on the website
 * withdrawn  left / withdrew their internship
 * rejected   application rejected on the website
 * blocked    hub access turned off by a hub admin
 * staff      mentor or admin
 */
export type Access = "using" | "not_joined" | "pending" | "withdrawn" | "rejected" | "blocked" | "staff";

export interface Person {
  key: string;
  name: string;
  email: string;
  phone: string;
  college: string;
  course: string;
  enrollments: Enrollment[];
  profile?: Profile;
  access: Access;
}

export const ACCESS_META: Record<Access, { label: string; className: string }> = {
  using: { label: "Using hub", className: "bg-ink text-lime" },
  not_joined: { label: "Not joined yet", className: "bg-amber-100 text-amber-900" },
  pending: { label: "Pending approval", className: "bg-cyan-100 text-cyan-900" },
  withdrawn: { label: "Withdrawn", className: "bg-cream-2 text-muted" },
  rejected: { label: "Rejected", className: "bg-red-100 text-red-700" },
  blocked: { label: "Blocked in hub", className: "bg-red-600 text-white" },
  staff: { label: "Staff", className: "bg-lime text-ink" },
};

export const ENROLLMENT_STATUS: Record<string, string> = {
  approved: "bg-lime text-ink",
  pending: "bg-cyan-100 text-cyan-900",
  rejected: "bg-red-100 text-red-700",
  withdrawn: "bg-cream-2 text-muted",
};

export const isLive = (e: Enrollment) => e.status === "approved" && !e.withdrawn;

function accessOf(p: Omit<Person, "access">): Access {
  const prof = p.profile;
  if (prof?.status === "rejected") return "blocked";
  if (prof && prof.role !== "intern") return "staff";
  if (p.enrollments.some(isLive)) return prof?.status === "approved" ? "using" : "not_joined";
  if (prof?.status === "approved") return "using"; // hub-only intern (e.g. added before website sign-in)
  if (p.enrollments.some((e) => e.status === "pending" && !e.withdrawn)) return "pending";
  if (p.enrollments.length && p.enrollments.every((e) => e.withdrawn)) return "withdrawn";
  if (p.enrollments.some((e) => e.status === "rejected")) return "rejected";
  return "pending";
}

/** Merge website applications and hub accounts into one entry per person. */
export function buildPeople(enrollments: Enrollment[], profiles: Profile[]): Person[] {
  const byKey = new Map<string, Omit<Person, "access">>();
  const profileById = new Map(profiles.map((p) => [p.id, p]));
  const profileByEmail = new Map(profiles.map((p) => [p.email.toLowerCase(), p]));

  for (const e of enrollments) {
    const prof = (e.hub_user_id && profileById.get(e.hub_user_id)) || profileByEmail.get(e.email.toLowerCase());
    const key = prof?.id ?? (e.user_id ? `web-${e.user_id}` : `email-${e.email.toLowerCase()}`);
    const cur = byKey.get(key) ?? {
      key, name: prof?.full_name || e.name, email: prof?.email || e.email,
      phone: "", college: "", course: "", enrollments: [], profile: prof,
    };
    cur.enrollments.push(e);
    cur.phone ||= e.phone;
    cur.college ||= e.college;
    cur.course ||= e.course;
    byKey.set(key, cur);
  }
  // Hub accounts with no website application (staff, older accounts).
  for (const p of profiles) {
    if (!byKey.has(p.id)) byKey.set(p.id, { key: p.id, name: p.full_name, email: p.email, phone: "", college: "", course: "", enrollments: [], profile: p });
  }

  const order: Access[] = ["not_joined", "using", "pending", "blocked", "staff", "rejected", "withdrawn"];
  return [...byKey.values()]
    .map((p) => ({ ...p, access: accessOf(p) }))
    .sort((a, b) => order.indexOf(a.access) - order.indexOf(b.access) || a.name.localeCompare(b.name));
}

/** Pre-filled email inviting someone who hasn't opened the hub yet. */
export function inviteMailto(p: Pick<Person, "name" | "email">, hubUrl: string) {
  const first = p.name.split(" ")[0] || "there";
  const subject = "Join the CodeSprint Labs Intern Hub";
  const body = `Hi ${first},\n\nYour internship is approved. Please sign in to the Intern Hub with your codesprintlabs.com email and password:\n${hubUrl}/login\n\nThere you'll submit your daily reports, see your tasks and chat with the team.\n\nThanks,\nCodeSprint Labs`;
  return `mailto:${p.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
