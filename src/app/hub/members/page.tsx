"use client";

import { ArrowUpRight, ChevronRight, Globe, Mail, Search, Send } from "lucide-react";
import { useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { InviteSheet } from "@/components/members/InviteSheet";
import { PersonSheet } from "@/components/members/PersonSheet";
import { usePeople } from "@/components/hub/usePeople";
import { Avatar, PageHeader, Segmented, Spinner } from "@/components/ui";
import { ACCESS_META, ENROLLMENT_STATUS, isLive, type Access, type Person } from "@/lib/people";
import { INVITE_HINT, invitePerson } from "@/lib/invite";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

type Filter = "all" | Access | "left";

export default function MembersPage() {
  const { me, isStaff, isAdmin } = useHub();
  const { people, configured } = usePeople();
  const [filter, setFilter] = useState<Filter>("all");
  const [internship, setInternship] = useState("");
  const [q, setQ] = useState("");
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [inviting, setInviting] = useState<Person | "all" | null>(null);

  if (!isStaff) return <div className="p-8 text-sm text-muted">This page is for mentors and admins.</div>;

  const header = (
    <PageHeader
      eyebrow="Members"
      title={<>Your <em>team.</em></>}
      subtitle="Everyone who applied on codesprintlabs.com, and who is using the hub. Internships are approved on the website."
      actions={
        isAdmin && (
          <div className="flex flex-wrap gap-2">
            {configured && (
              <button className="btn-primary btn-sm min-h-10" onClick={() => setInviting("all")} disabled={!people}>
                <Send size={15} /> Invite interns
              </button>
            )}
            <a href={SITE.home} target="_blank" rel="noreferrer" className="btn-outline btn-sm min-h-10">
              <Globe size={15} /> Manage on website <ArrowUpRight size={14} />
            </a>
          </div>
        )
      }
    />
  );
  if (!people) return <>{header}<Spinner /></>;

  const count = (a: Access) => people.filter((p) => p.access === a).length;
  const interns = people.filter((p) => p.access === "using" || p.access === "not_joined");
  const internships = [...new Set(people.flatMap((p) => p.enrollments.map((e) => e.internship)).filter(Boolean))].sort();
  const needle = q.trim().toLowerCase();
  const list = people.filter((p) => {
    if (filter === "left" ? p.access !== "withdrawn" && p.access !== "rejected" : filter !== "all" && p.access !== filter) return false;
    if (internship && !p.enrollments.some((e) => e.internship === internship)) return false;
    if (!needle) return true;
    return `${p.name} ${p.email} ${p.college} ${p.phone} ${p.enrollments.map((e) => e.internship).join(" ")}`.toLowerCase().includes(needle);
  });
  const open = openKey ? people.find((p) => p.key === openKey) : undefined;

  return (
    <div className="mx-auto max-w-6xl">
      {header}
      <div className="space-y-4 px-4 pb-8 sm:px-8">
        {!configured && (
          <p className="card p-4 text-sm text-muted">The website database isn&apos;t connected (MAIN_DATABASE_URL is not set), so only hub accounts are shown.</p>
        )}

        {/* Summary */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3 lg:grid-cols-4">
          <div className="card-dark col-span-3 p-5 lg:col-span-1">
            <p className="text-xs font-semibold text-cream/50 uppercase">Interns using the hub</p>
            <p className="mt-2 text-4xl font-bold tracking-tight">
              <span className="text-lime">{count("using")}</span>
              <span className="text-cream/40"> / {interns.length}</span>
            </p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-lime" style={{ width: `${interns.length ? (count("using") / interns.length) * 100 : 0}%` }} />
            </div>
          </div>
          <SummaryTile label="Not joined yet" value={count("not_joined")} hint="Approved, never signed in" tone="amber" onClick={() => setFilter("not_joined")} />
          <SummaryTile label="Pending approval" value={count("pending")} hint="Waiting on the website" tone="cyan" onClick={() => setFilter("pending")} />
          <SummaryTile label="Mentors & admins" value={count("staff")} hint={`${count("blocked")} blocked`} onClick={() => setFilter("staff")} />
        </div>

        {/* Filters */}
        <div className="flex flex-col gap-3">
          <Segmented<Filter>
            className="self-start"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: `All · ${people.length}` },
              { value: "using", label: `Using hub · ${count("using")}` },
              { value: "not_joined", label: `Not joined · ${count("not_joined")}` },
              { value: "pending", label: `Pending · ${count("pending")}` },
              { value: "staff", label: `Staff · ${count("staff")}` },
              { value: "blocked", label: `Blocked · ${count("blocked")}` },
              { value: "left", label: `Withdrawn/rejected · ${count("withdrawn") + count("rejected")}` },
            ]}
          />
          <div className="flex gap-2">
            {internships.length > 1 && (
              <select className="input min-h-11 w-auto max-w-[45%] rounded-full py-2 text-sm sm:max-w-72" value={internship}
                onChange={(e) => setInternship(e.target.value)} aria-label="Filter by internship">
                <option value="">All internships</option>
                {internships.map((i) => <option key={i} value={i}>{i}</option>)}
              </select>
            )}
            <div className="relative min-w-0 flex-1">
              <Search size={17} className="absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
              <input className="input rounded-full py-2.5 pl-11" placeholder="Name, email, college…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          </div>
        </div>

        {/* People */}
        <div className="card divide-y divide-line overflow-hidden">
          {list.map((p) => (
            <PersonRow key={p.key} person={p} isMe={p.profile?.id === me.id} onInvite={() => invitePerson(p, () => setInviting(p))} onOpen={() => setOpenKey(p.key)} />
          ))}
          {list.length === 0 && <p className="px-4 py-12 text-center text-sm text-muted">Nobody matches these filters.</p>}
        </div>
        <p className="text-xs text-muted">
          Approving an internship on codesprintlabs.com gives that person hub access automatically, within about 10 minutes.
        </p>
      </div>

      {inviting && <InviteSheet person={inviting === "all" ? undefined : inviting} people={people} onClose={() => setInviting(null)} />}
      {open && <PersonSheet person={open} onClose={() => setOpenKey(null)} />}
    </div>
  );
}

function SummaryTile({ label, value, hint, tone, onClick }: { label: string; value: number; hint: string; tone?: "amber" | "cyan"; onClick: () => void }) {
  return (
    <button onClick={onClick} className="card p-3.5 text-left transition hover:border-ink sm:p-5">
      <p className="eyebrow text-[10px] leading-tight sm:text-xs">{label}</p>
      <p className={cn("mt-2 text-2xl font-bold tracking-tight sm:text-3xl", tone === "amber" && value > 0 && "text-amber-600", tone === "cyan" && value > 0 && "text-cyan-700")}>
        {value}
      </p>
      <p className="mt-0.5 hidden text-xs text-muted sm:block">{hint}</p>
    </button>
  );
}

function PersonRow({ person: p, isMe, onInvite, onOpen }: { person: Person; isMe: boolean; onInvite: () => void; onOpen: () => void }) {
  const meta = ACCESS_META[p.access];
  // Show live internships first; withdrawn/rejected ones after.
  const { online } = useHub();
  const enrollments = [...p.enrollments].sort((a, b) => Number(isLive(b)) - Number(isLive(a)));
  return (
    <div role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => e.key === "Enter" && onOpen()}
      className="flex cursor-pointer items-center gap-3 p-4 transition hover:bg-cream-2/60">
      <Avatar profile={p.profile ?? { full_name: p.name, avatar_color: "#2a2a2a" }} size={44}
        online={p.profile ? online.has(p.profile.id) : undefined} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="truncate font-semibold">{p.name || p.email}</span>
          {isMe && <span className="text-xs text-muted">(you)</span>}
          <span className={cn("pill sm:hidden", meta.className)}>{meta.label}</span>
        </div>
        <div className="truncate text-sm text-muted">{p.email}{p.college && ` · ${p.college}`}</div>
        {enrollments.length > 0 ? (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {enrollments.slice(0, 3).map((e) => (
              <span key={e.id} className={cn("inline-flex max-w-full items-center gap-1.5 rounded-full border border-line px-2 py-0.5 text-[11px]", !isLive(e) && "opacity-60")}>
                <span className={cn("h-2 w-2 shrink-0 rounded-full", ENROLLMENT_STATUS[e.withdrawn ? "withdrawn" : e.status]?.split(" ")[0] ?? "bg-cream-2")} />
                <span className="truncate">{e.internship || "Internship"}</span>
              </span>
            ))}
            {enrollments.length > 3 && <span className="text-[11px] text-muted">+{enrollments.length - 3} more</span>}
          </div>
        ) : (
          p.profile?.title && <div className="mt-0.5 truncate text-xs text-faint">{p.profile.title}</div>
        )}
      </div>
      <div className="hidden shrink-0 items-center gap-2 sm:flex">
        {p.access === "not_joined" && (
          <button onClick={(e) => { e.stopPropagation(); onInvite(); }} onKeyDown={(e) => e.stopPropagation()} className="btn-outline btn-sm" title={INVITE_HINT}>
            <Mail size={14} /> Invite
          </button>
        )}
        <span className={cn("pill", meta.className)}>{meta.label}</span>
      </div>
      <ChevronRight size={18} className="shrink-0 text-faint" />
    </div>
  );
}
