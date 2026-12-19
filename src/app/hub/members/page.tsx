"use client";

import { useState } from "react";
import { useHub } from "@/components/HubContext";
import { Avatar, PageHeader, RoleBadge } from "@/components/ui";
import { api } from "@/lib/client-api";
import type { Profile, Role, Status } from "@/lib/types";
import { cn, formatDate, localDate } from "@/lib/utils";

const TABS: { status: Status; label: string }[] = [
  { status: "pending", label: "Waiting for approval" },
  { status: "approved", label: "Active" },
  { status: "rejected", label: "Rejected" },
];

export default function MembersPage() {
  const { me, isStaff, isAdmin, profiles, refreshProfiles } = useHub();
  const [tab, setTab] = useState<Status>("pending");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  if (!isStaff) return <div className="p-8 text-sm text-zinc-500">This page is for mentors and admins.</div>;

  const list = profiles
    .filter((p) => p.status === tab)
    .filter((p) => (p.full_name + p.email + p.title).toLowerCase().includes(q.toLowerCase()));

  async function update(p: Profile, patch: Partial<Pick<Profile, "role" | "status" | "title">>) {
    setBusy(p.id);
    try {
      await api(`/api/users/${p.id}`, { method: "PATCH", body: patch });
      await refreshProfiles();
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function remove(p: Profile) {
    if (!confirm(`Permanently delete ${p.full_name}? Their reports and messages are deleted too.`)) return;
    setBusy(p.id);
    try {
      await api(`/api/users/${p.id}`, { method: "DELETE" });
      await refreshProfiles();
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <PageHeader title="Members" subtitle={isAdmin ? "Approve new sign-ups and manage roles." : "Only admins can change members."}>
        <input className="input w-60" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
      </PageHeader>

      <div className="flex gap-1 border-b border-zinc-200 px-6">
        {TABS.map((t) => {
          const n = profiles.filter((p) => p.status === t.status).length;
          return (
            <button key={t.status} onClick={() => setTab(t.status)}
              className={cn("-mb-px border-b-2 px-3 py-2.5 text-sm font-medium",
                tab === t.status ? "border-brand-600 text-brand-700" : "border-transparent text-zinc-500 hover:text-zinc-800")}>
              {t.label} <span className="ml-1 rounded-full bg-zinc-100 px-1.5 text-xs">{n}</span>
            </button>
          );
        })}
      </div>

      <div className="p-6">
        <div className="card divide-y divide-zinc-100">
          {list.map((p) => (
            <div key={p.id} className={cn("flex flex-wrap items-center gap-4 px-4 py-3", busy === p.id && "opacity-50")}>
              <Avatar profile={p} size={40} />
              <div className="min-w-48 flex-1">
                <div className="flex items-center gap-2 font-semibold text-zinc-900">
                  {p.full_name} <RoleBadge role={p.role} />
                  {p.id === me.id && <span className="text-xs font-normal text-zinc-400">(you)</span>}
                </div>
                <div className="text-sm text-zinc-500">{p.email}</div>
                <div className="text-xs text-zinc-400">
                  Joined {formatDate(localDate(new Date(p.created_at)))}{p.title && ` · ${p.title}`}
                </div>
              </div>

              {isAdmin && p.id !== me.id && (
                <div className="flex flex-wrap items-center gap-2">
                  {p.status === "pending" && (
                    <>
                      <button className="btn-primary py-1.5" onClick={() => update(p, { status: "approved" })}>✓ Approve</button>
                      <button className="btn-ghost py-1.5" onClick={() => update(p, { status: "rejected" })}>Reject</button>
                    </>
                  )}
                  {p.status === "approved" && (
                    <>
                      <select className="input w-auto py-1.5" value={p.role} aria-label="Role"
                        onChange={(e) => update(p, { role: e.target.value as Role })}>
                        <option value="intern">Intern</option>
                        <option value="mentor">Mentor</option>
                        <option value="admin">Admin</option>
                      </select>
                      <button className="btn-ghost py-1.5" onClick={() => {
                        const title = prompt("Title (e.g. Web Dev Intern – Batch 3)", p.title);
                        if (title !== null) update(p, { title });
                      }}>Set title</button>
                      <button className="btn-ghost py-1.5" onClick={() => update(p, { status: "rejected" })}>Deactivate</button>
                    </>
                  )}
                  {p.status === "rejected" && (
                    <button className="btn-ghost py-1.5" onClick={() => update(p, { status: "approved" })}>Re-activate</button>
                  )}
                  <button className="btn-ghost py-1.5 text-red-600" onClick={() => remove(p)} title="Delete permanently">🗑️</button>
                </div>
              )}
            </div>
          ))}
          {list.length === 0 && (
            <p className="px-4 py-10 text-center text-sm text-zinc-400">
              {tab === "pending" ? "No one is waiting for approval 🎉" : "Nobody here."}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
