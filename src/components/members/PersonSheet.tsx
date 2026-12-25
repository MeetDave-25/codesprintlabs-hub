"use client";

import { Ban, BarChart3, GraduationCap, Mail, MessageSquare, Phone, RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { InviteSheet } from "@/components/members/InviteSheet";
import { Alert, Avatar, RoleBadge, Sheet } from "@/components/ui";
import { api } from "@/lib/api-client";
import { INVITE_HINT, invitePerson } from "@/lib/invite";
import { ACCESS_META, ENROLLMENT_STATUS, type Person } from "@/lib/people";
import type { Profile, Role } from "@/lib/types";
import { cn, formatDate, localDate } from "@/lib/utils";

const day = (ts: string | null) => (ts ? formatDate(localDate(new Date(ts))) : null);

/** Everything about one person: contact, internships, hub account and admin actions. */
export function PersonSheet({ person: p, onClose }: { person: Person; onClose: () => void }) {
  const { me, isAdmin, refreshProfiles } = useHub();
  const router = useRouter();
  const prof = p.profile;
  const [title, setTitle] = useState(prof?.title ?? "");
  const [busy, setBusy] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const meta = ACCESS_META[p.access];
  const canManage = isAdmin && prof && prof.id !== me.id;

  async function run(fn: () => Promise<unknown>, done?: string) {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      await refreshProfiles();
      if (done) setMsg({ ok: true, text: done });
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }
  const patch = (body: Partial<Pick<Profile, "role" | "status" | "title">>, done: string) =>
    run(() => api(`/api/users/${prof!.id}`, { method: "PATCH", body }), done);

  async function message() {
    if (!prof) return;
    const { channelId } = await api<{ channelId: string }>("/api/dm", { body: { userId: prof.id } });
    router.push(`/hub/c/${channelId}`);
  }

  if (inviting) return <InviteSheet person={p} onClose={() => setInviting(false)} />;

  return (
    <Sheet open onClose={onClose} title={p.name || p.email} wide>
      <div className="rounded-3xl bg-ink p-4 text-cream">
        <div className="flex items-center gap-3">
          <Avatar profile={prof ?? { full_name: p.name, avatar_color: "#3a3a3a" }} size={56} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-lg font-semibold">{p.name}</div>
            <div className="truncate text-sm text-cream/60">{prof?.title || p.email}</div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <span className={cn("pill", meta.className)}>{meta.label}</span>
              {prof && prof.role !== "intern" && <RoleBadge role={prof.role} className="bg-white/10 text-cream" />}
            </div>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {prof && prof.status === "approved" && prof.role === "intern" && (
            <Link href={`/hub/interns/${prof.id}`} onClick={onClose} className="btn-lime btn-sm"><BarChart3 size={15} /> Reports & activity</Link>
          )}
          {prof && prof.status === "approved" && prof.id !== me.id && (
            <button className="btn-sm btn rounded-full border border-white/20 text-cream hover:bg-white/10" onClick={message}>
              <MessageSquare size={15} /> Message
            </button>
          )}
          {p.access === "not_joined" && (
            <button onClick={() => invitePerson(p, () => setInviting(true))} className="btn-lime btn-sm" title={INVITE_HINT}><Mail size={15} /> Invite to the hub</button>
          )}
        </div>
      </div>

      {msg && <div className="mt-3"><Alert tone={msg.ok ? "ok" : "error"}>{msg.text}</Alert></div>}

      {/* Contact */}
      <p className="eyebrow mt-6 mb-2">Contact</p>
      <div className="divide-y divide-line rounded-3xl border border-line bg-paper text-sm">
        <a href={`mailto:${p.email}`} className="flex items-center gap-3 px-4 py-3 hover:bg-cream-2/60">
          <Mail size={16} className="text-muted" /> <span className="truncate">{p.email}</span>
        </a>
        {p.phone && (
          <a href={`tel:${p.phone}`} className="flex items-center gap-3 px-4 py-3 hover:bg-cream-2/60">
            <Phone size={16} className="text-muted" /> {p.phone}
          </a>
        )}
        {(p.college || p.course) && (
          <div className="flex items-center gap-3 px-4 py-3">
            <GraduationCap size={16} className="shrink-0 text-muted" />
            <span className="min-w-0">{[p.course, p.college].filter(Boolean).join(" · ")}</span>
          </div>
        )}
      </div>

      {/* Internships */}
      {p.enrollments.length > 0 && (
        <>
          <p className="eyebrow mt-6 mb-2">Internships on codesprintlabs.com</p>
          <div className="space-y-2">
            {p.enrollments.map((e) => {
              const status = e.withdrawn ? "withdrawn" : e.status;
              return (
                <div key={e.id} className="rounded-3xl border border-line bg-paper p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-semibold">{e.internship || "Internship"}</p>
                    <span className={cn("pill shrink-0", ENROLLMENT_STATUS[status] ?? "bg-cream-2 text-muted")}>{status}</span>
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    Applied {day(e.applied_at)}
                    {e.approved_at && ` · approved ${day(e.approved_at)}`}
                    {e.start_date && e.end_date && ` · ${day(e.start_date)} → ${day(e.end_date)}`}
                  </p>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Hub account */}
      <p className="eyebrow mt-6 mb-2">Hub account</p>
      {!prof ? (
        <p className="rounded-3xl border border-dashed border-line-strong p-4 text-sm text-muted">
          {p.access === "not_joined"
            ? "Approved, but hasn't signed in to the hub yet. They sign in with their codesprintlabs.com email and password."
            : "No hub access. Their internship needs to be approved on codesprintlabs.com first."}
        </p>
      ) : (
        <div className={cn("space-y-4 rounded-3xl border border-line bg-paper p-4", busy && "pointer-events-none opacity-60")}>
          <p className="text-sm text-muted">
            In the hub since {day(prof.created_at)}{prof.linked ? " · signs in with their website account" : " · hub-only account"}
          </p>
          {canManage ? (
            <>
              {prof.status !== "rejected" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="ps-role">Role</label>
                    <select id="ps-role" className="input" value={prof.role}
                      onChange={(e) => patch({ role: e.target.value as Role }, `Role changed to ${e.target.value}`)}>
                      <option value="intern">Intern</option>
                      <option value="mentor">Mentor</option>
                      <option value="admin">Admin</option>
                    </select>
                  </div>
                  <form onSubmit={(e) => { e.preventDefault(); patch({ title }, "Title saved"); }}>
                    <label className="label" htmlFor="ps-title">Title</label>
                    <div className="flex gap-2">
                      <input id="ps-title" className="input" placeholder="e.g. Web Dev Intern – Batch 3" value={title} onChange={(e) => setTitle(e.target.value)} />
                      <button className="btn-primary btn-sm min-h-11" disabled={title === prof.title}>Save</button>
                    </div>
                  </form>
                </div>
              )}
              <div className="flex flex-wrap gap-2 border-t border-line pt-4">
                {prof.status === "rejected" ? (
                  <button className="btn-outline btn-sm" onClick={() => patch({ status: "approved" }, "Unblocked")}>
                    <RotateCcw size={14} /> Unblock
                  </button>
                ) : (
                  <button className="btn-outline btn-sm" onClick={() => {
                    if (confirm(`Block ${prof.full_name} from the hub? They can't sign in until you unblock them.`)) patch({ status: "rejected" }, "Blocked");
                  }}>
                    <Ban size={14} /> Block from hub
                  </button>
                )}
                <button className="btn-danger btn-sm" onClick={() => {
                  if (!confirm(`Remove ${prof.full_name} from the hub? Their hub reports and messages are deleted. Their codesprintlabs.com account is not touched.`)) return;
                  run(() => api(`/api/users/${prof.id}`, { method: "DELETE" })).then(onClose);
                }}>
                  <Trash2 size={14} /> Remove from hub
                </button>
              </div>
            </>
          ) : (
            prof.id === me.id && <p className="text-xs text-muted">This is you. Another admin can change your role.</p>
          )}
        </div>
      )}
    </Sheet>
  );
}
