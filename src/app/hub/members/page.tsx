"use client";

import { Check, PartyPopper, Search, Trash2, X } from "lucide-react";
import { useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { Avatar, PageHeader, RoleBadge, Segmented } from "@/components/ui";
import { api } from "@/lib/api-client";
import type { Profile, Role, Status } from "@/lib/types";
import { cn, formatDate, localDate } from "@/lib/utils";

export default function MembersPage() {
  const { me, isStaff, isAdmin, profiles, refreshProfiles } = useHub();
  const pendingCount = profiles.filter((p) => p.status === "pending").length;
  const [tab, setTab] = useState<Status>(pendingCount ? "pending" : "approved");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  if (!isStaff) return <div className="p-8 text-sm text-muted">This page is for mentors and admins.</div>;

  const list = profiles
    .filter((p) => p.status === tab)
    .filter((p) => `${p.full_name} ${p.email} ${p.title}`.toLowerCase().includes(q.toLowerCase()));
  const n = (s: Status) => profiles.filter((p) => p.status === s).length;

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
    if (!confirm(`Permanently delete ${p.full_name}? Their reports and messages are deleted too.`)) return;
    run(p, () => api(`/api/users/${p.id}`, { method: "DELETE" }));
  };

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        eyebrow="Members"
        title={<>Your <em>team.</em></>}
        subtitle={isAdmin ? "Approve new sign-ups and manage roles." : "Only admins can change members."}
      />

      <div className="space-y-4 px-4 pb-8 sm:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: "pending" as Status, label: `Pending · ${n("pending")}` },
              { value: "approved" as Status, label: `Active · ${n("approved")}` },
              { value: "rejected" as Status, label: `Rejected · ${n("rejected")}` },
            ]}
          />
          <div className="relative sm:w-64">
            <Search size={17} className="absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
            <input className="input rounded-full py-2.5 pl-11" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>

        <div className="card divide-y divide-line overflow-hidden">
          {list.map((p) => (
            <div key={p.id} className={cn("flex flex-col gap-3 p-4 sm:flex-row sm:items-center", busy === p.id && "pointer-events-none opacity-50")}>
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar profile={p} size={44} />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 font-semibold">
                    <span className="truncate">{p.full_name}</span>
                    <RoleBadge role={p.role} />
                    {p.id === me.id && <span className="text-xs font-normal text-muted">(you)</span>}
                  </div>
                  <div className="truncate text-sm text-muted">{p.email}</div>
                  <div className="text-xs text-faint">
                    Joined {formatDate(localDate(new Date(p.created_at)))}
                    {p.title && ` · ${p.title}`}
                  </div>
                </div>
              </div>

              {isAdmin && p.id !== me.id && (
                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  {p.status === "pending" && (
                    <>
                      <button className="btn-primary btn-sm flex-1 sm:flex-none" onClick={() => update(p, { status: "approved" })}>
                        <Check size={15} /> Approve
                      </button>
                      <button className="btn-outline btn-sm flex-1 sm:flex-none" onClick={() => update(p, { status: "rejected" })}>
                        <X size={15} /> Reject
                      </button>
                    </>
                  )}
                  {p.status === "approved" && (
                    <>
                      <select className="input min-h-9 w-auto rounded-full py-1.5 text-sm" value={p.role} aria-label="Role"
                        onChange={(e) => update(p, { role: e.target.value as Role })}>
                        <option value="intern">Intern</option>
                        <option value="mentor">Mentor</option>
                        <option value="admin">Admin</option>
                      </select>
                      <button className="btn-outline btn-sm" onClick={() => {
                        const title = prompt("Title (e.g. Web Dev Intern – Batch 3)", p.title);
                        if (title !== null) update(p, { title });
                      }}>Title</button>
                      <button className="btn-outline btn-sm" onClick={() => update(p, { status: "rejected" })}>Deactivate</button>
                    </>
                  )}
                  {p.status === "rejected" && (
                    <button className="btn-outline btn-sm" onClick={() => update(p, { status: "approved" })}>Re-activate</button>
                  )}
                  <button className="icon-btn h-9 w-9 text-red-600" onClick={() => remove(p)} title="Delete permanently" aria-label={`Delete ${p.full_name}`}>
                    <Trash2 size={16} />
                  </button>
                </div>
              )}
            </div>
          ))}
          {list.length === 0 && (
            <div className="flex flex-col items-center px-4 py-12 text-center text-sm text-muted">
              {tab === "pending" && <PartyPopper size={28} className="mb-2 text-ink" />}
              {tab === "pending" ? "No one is waiting for approval." : "Nobody here."}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
