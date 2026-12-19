"use client";

import { ArrowUpRight, Ban, Globe, RotateCcw, Search, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { Avatar, PageHeader, RoleBadge, Segmented, Spinner } from "@/components/ui";
import { api } from "@/lib/api-client";
import { SITE } from "@/lib/site";
import type { Profile, Role } from "@/lib/types";
import { cn, formatDate, localDate } from "@/lib/utils";

type Tab = "website" | "approved" | "pending" | "rejected";

interface Enrollment {
  id: string;
  user_id: string;
  name: string;
  email: string;
  internship: string;
  status: string; // pending | approved | rejected (on the website)
  withdrawn: boolean;
  applied_at: string;
  approved_at: string | null;
  hub_status: string | null; // null = never signed in to the hub
}

const WEBSITE_STATUS: Record<string, string> = {
  approved: "bg-lime text-ink",
  pending: "bg-amber-100 text-amber-900",
  rejected: "bg-red-100 text-red-700",
};

export default function MembersPage() {
  const { me, isStaff, isAdmin, profiles, refreshProfiles, live } = useHub();
  const [tab, setTab] = useState<Tab>("website");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [enrollments, setEnrollments] = useState<Enrollment[] | null>(null);
  const [configured, setConfigured] = useState(true);

  useEffect(() => {
    if (!isStaff) return;
    api<{ configured: boolean; enrollments: Enrollment[] }>("/api/website/enrollments")
      .then((r) => {
        setConfigured(r.configured);
        setEnrollments(r.enrollments);
      })
      .catch(() => setEnrollments([]));
  }, [isStaff, live.users]);

  if (!isStaff) return <div className="p-8 text-sm text-muted">This page is for mentors and admins.</div>;

  const match = (s: string) => s.toLowerCase().includes(q.toLowerCase());
  const n = (s: Profile["status"]) => profiles.filter((p) => p.status === s).length;

  async function run(p: Profile, fn: () => Promise<unknown>) {
    setBusy(p.id);
    try {
      await fn();
      await refreshProfiles();
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setBusy(null);
    }
  }
  const update = (p: Profile, patch: Partial<Pick<Profile, "role" | "status" | "title">>) =>
    run(p, () => api(`/api/users/${p.id}`, { method: "PATCH", body: patch }));
  const remove = (p: Profile) => {
    if (!confirm(`Remove ${p.full_name} from the hub? Their hub reports and messages are deleted. Their codesprintlabs.com account is not touched.`)) return;
    run(p, () => api(`/api/users/${p.id}`, { method: "DELETE" }));
  };

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        eyebrow="Members"
        title={<>Your <em>team.</em></>}
        subtitle="Internships are approved on codesprintlabs.com. Approved interns sign in here with the same account."
        actions={
          isAdmin && (
            <a href={SITE.home} target="_blank" rel="noreferrer" className="btn-outline btn-sm min-h-10">
              <Globe size={15} /> Manage on website <ArrowUpRight size={14} />
            </a>
          )
        }
      />

      <div className="space-y-4 px-4 pb-8 sm:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: "website" as Tab, label: `Website enrollments${enrollments ? ` · ${enrollments.length}` : ""}` },
              { value: "approved" as Tab, label: `Active in hub · ${n("approved")}` },
              { value: "pending" as Tab, label: `Not approved · ${n("pending")}` },
              { value: "rejected" as Tab, label: `Blocked · ${n("rejected")}` },
            ]}
          />
          <div className="relative sm:w-60">
            <Search size={17} className="absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
            <input className="input rounded-full py-2.5 pl-11" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>

        {tab === "website" ? (
          <WebsiteList enrollments={enrollments} configured={configured} match={match} />
        ) : (
          <div className="card divide-y divide-line overflow-hidden">
            {profiles
              .filter((p) => p.status === tab)
              .filter((p) => match(`${p.full_name} ${p.email} ${p.title}`))
              .map((p) => (
                <div key={p.id} className={cn("flex flex-col gap-3 p-4 sm:flex-row sm:items-center", busy === p.id && "pointer-events-none opacity-50")}>
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar profile={p} size={44} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 font-semibold">
                        <span className="truncate">{p.full_name}</span>
                        <RoleBadge role={p.role} />
                        {p.linked && <span className="pill bg-cream-2 px-2 py-px text-[10px] text-muted"><Globe size={10} /> website</span>}
                        {p.id === me.id && <span className="text-xs font-normal text-muted">(you)</span>}
                      </div>
                      <div className="truncate text-sm text-muted">{p.email}</div>
                      <div className="text-xs text-faint">
                        In hub since {formatDate(localDate(new Date(p.created_at)))}
                        {p.title && ` · ${p.title}`}
                      </div>
                    </div>
                  </div>

                  {isAdmin && p.id !== me.id && (
                    <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                      {p.status !== "rejected" && (
                        <select className="input min-h-9 w-auto rounded-full py-1.5 text-sm" value={p.role} aria-label="Role"
                          onChange={(e) => update(p, { role: e.target.value as Role })}>
                          <option value="intern">Intern</option>
                          <option value="mentor">Mentor</option>
                          <option value="admin">Admin</option>
                        </select>
                      )}
                      {p.status === "approved" && (
                        <button className="btn-outline btn-sm" onClick={() => {
                          const title = prompt("Title (e.g. Web Dev Intern – Batch 3)", p.title);
                          if (title !== null) update(p, { title });
                        }}>Title</button>
                      )}
                      {p.status === "rejected" ? (
                        <button className="btn-outline btn-sm" onClick={() => update(p, { status: "approved" })}>
                          <RotateCcw size={14} /> Unblock
                        </button>
                      ) : (
                        <button className="btn-outline btn-sm" onClick={() => update(p, { status: "rejected" })} title="Turn off hub access">
                          <Ban size={14} /> Block
                        </button>
                      )}
                      <button className="icon-btn h-9 w-9 text-red-600" onClick={() => remove(p)} title="Remove from hub" aria-label={`Remove ${p.full_name}`}>
                        <Trash2 size={16} />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            {profiles.filter((p) => p.status === tab).length === 0 && (
              <p className="px-4 py-12 text-center text-sm text-muted">
                {tab === "pending" ? "Everyone who signed in is approved on the website." : "Nobody here."}
              </p>
            )}
          </div>
        )}

        {tab === "pending" && (
          <p className="text-xs text-muted">
            These people have a codesprintlabs.com account but no approved internship, so they can&apos;t use the hub. Approve their
            internship on the website and they get access automatically.
          </p>
        )}
      </div>
    </div>
  );
}

function WebsiteList({ enrollments, configured, match }: { enrollments: Enrollment[] | null; configured: boolean; match: (s: string) => boolean }) {
  if (!configured) {
    return <p className="card p-6 text-sm text-muted">The website database isn&apos;t connected (MAIN_DATABASE_URL is not set).</p>;
  }
  if (!enrollments) return <Spinner />;
  const list = enrollments.filter((e) => match(`${e.name} ${e.email} ${e.internship}`));

  return (
    <div className="card divide-y divide-line overflow-hidden">
      {list.map((e) => {
        const canUse = e.status === "approved" && !e.withdrawn;
        return (
          <div key={e.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <Avatar profile={{ full_name: e.name, avatar_color: "#2a2a2a" }} size={40} />
              <div className="min-w-0">
                <div className="truncate font-semibold">{e.name || e.email}</div>
                <div className="truncate text-sm text-muted">{e.email}</div>
                <div className="truncate text-xs text-faint">
                  {e.internship || "Internship"} · applied {formatDate(localDate(new Date(e.applied_at)))}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pl-[52px] sm:pl-0">
              <span className={cn("pill", e.withdrawn ? "bg-cream-2 text-muted" : WEBSITE_STATUS[e.status] ?? "bg-cream-2 text-muted")}>
                {e.withdrawn ? "withdrawn" : e.status}
              </span>
              {canUse ? (
                e.hub_status === "approved" ? (
                  <span className="pill bg-ink text-lime">Using hub</span>
                ) : e.hub_status === "rejected" ? (
                  <span className="pill bg-red-100 text-red-700">Blocked in hub</span>
                ) : (
                  <span className="pill border border-line-strong text-muted">Not signed in yet</span>
                )
              ) : (
                <span className="pill border border-line-strong text-muted">No hub access</span>
              )}
            </div>
          </div>
        );
      })}
      {list.length === 0 && <p className="px-4 py-12 text-center text-sm text-muted">No enrollments found.</p>}
    </div>
  );
}
