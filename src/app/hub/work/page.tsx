"use client";

import { Briefcase, ChevronDown, ExternalLink, GitBranch, MessageCircle, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { Alert, Avatar, EmptyState, PageHeader, Segmented, Spinner } from "@/components/ui";
import { SharePrompt } from "@/components/work/SharePrompt";
import { useWork } from "@/components/work/useWork";
import { api } from "@/lib/api-client";
import { SITE } from "@/lib/site";
import { cn, formatDate } from "@/lib/utils";
import type { WebsiteSubmission, WebsiteTask, WebsiteTaskStatus, WebsiteTeam } from "@/lib/work";

const STATUS: Record<WebsiteTaskStatus, { label: string; className: string }> = {
  todo: { label: "To do", className: "bg-cream-2 text-ink" },
  pending: { label: "Under review", className: "bg-sky-100 text-sky-900" },
  approved: { label: "Completed", className: "bg-lime text-ink" },
  rejected: { label: "Needs changes", className: "bg-orange-100 text-orange-900" },
};

const PROJECT_STATUS: Record<string, string> = { planning: "Planning", active: "Active", review: "In review", completed: "Completed" };

const when = (ts: string) => new Date(ts).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default function WorkPage() {
  const { isStaff } = useHub();
  const { work, now, error, answer } = useWork();
  if (!work) {
    if (!error) return <Spinner />;
    return <div className="mx-auto max-w-6xl p-4 sm:p-8"><Alert tone="error">{error}</Alert></div>;
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        eyebrow="codesprintlabs.com"
        title={isStaff ? <>Internship <em>teams.</em></> : <>My <em>internship.</em></>}
        subtitle={isStaff ? "Project teams and the newest task submissions from the website." : "Your internship, your team and your tasks, straight from the website."}
      />
      <div className="space-y-6 px-4 pb-8 sm:px-8">
        {error && <Alert tone="warn">Couldn&apos;t refresh just now. Showing what we had last.</Alert>}
        {isStaff ? (
          <>
            <Submissions list={work.submissions} />
            <Teams teams={work.teams} title={`Teams (${work.teams.length})`} />
          </>
        ) : work.internships.length === 0 ? (
          <EmptyState
            icon={<Briefcase size={22} />}
            title={work.linked ? "No internship yet" : "Not connected to the website yet"}
            text={work.linked ? "Once your application is approved on codesprintlabs.com, it shows up here." : "Open Team Hub from your student dashboard on codesprintlabs.com to connect your account."}
            action={<a href={work.linked ? SITE.internships : SITE.studentDashboard} target="_blank" rel="noreferrer" className="btn-primary btn-sm">Open the website</a>}
          />
        ) : (
          <>
            <SharePrompt tasks={work.tasks} now={now} answer={answer} />
            <div className="grid gap-3 sm:grid-cols-2">
              {work.internships.map((i) => (
                <section key={i.id} className="card-dark p-5">
                  <p className="text-xs font-semibold tracking-wide text-cream/50 uppercase">
                    {i.status === "completed" ? "Finished internship" : i.status === "completion_requested" ? "Completion requested" : "Internship"}
                  </p>
                  <p className="mt-2 text-xl leading-tight font-bold tracking-tight">{i.title}</p>
                  <p className="mt-1 text-sm text-cream/60">{[i.domain, i.location].filter(Boolean).join(" · ")}</p>
                  {i.start && <p className="mt-3 text-sm text-cream/80">{formatDate(i.start)}{i.end ? ` to ${formatDate(i.end)}` : ""}</p>}
                </section>
              ))}
            </div>
            <Teams teams={work.teams} title={work.teams.length > 1 ? "My teams" : "My team"} />
            <Tasks tasks={work.tasks} many={work.internships.length > 1} onShare={(id) => answer(id, true)} />
          </>
        )}
      </div>
    </div>
  );
}

function Teams({ teams, title }: { teams: WebsiteTeam[]; title: string }) {
  const { me } = useHub();
  const router = useRouter();
  const [error, setError] = useState("");

  async function chat(hubId: string) {
    setError("");
    try {
      const { channelId } = await api<{ channelId: string }>("/api/dm", { body: { userId: hubId } });
      router.push(`/hub/c/${channelId}`);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <section>
      <h2 className="mb-3 text-lg font-bold tracking-tight">{title}</h2>
      {error && <Alert tone="error" className="mb-3">{error}</Alert>}
      {teams.length === 0 && <p className="card p-5 text-sm text-muted">No project team yet. It shows up here once an admin adds one.</p>}
      <div className="grid gap-3 lg:grid-cols-2">
        {teams.map((t) => (
          <article key={t.id} className="card min-w-0 p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-bold tracking-tight [overflow-wrap:anywhere]">{t.title}</h3>
                <p className="text-sm text-muted">{t.internship}</p>
              </div>
              {t.status && <span className="pill shrink-0 bg-cream-2">{PROJECT_STATUS[t.status] ?? t.status}</span>}
            </div>
            {t.description && <p className="mt-2 text-sm whitespace-pre-line [overflow-wrap:anywhere]">{t.description}</p>}
            <p className="mt-2 text-[13px] text-muted">{[t.techStack, t.due && `Due ${formatDate(t.due)}`].filter(Boolean).join(" · ")}</p>
            {t.repoUrl && (
              <a href={t.repoUrl} target="_blank" rel="noreferrer noopener" className="mt-2 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold underline decoration-lime decoration-2 underline-offset-4">
                <GitBranch size={14} /> Repository
              </a>
            )}
            <ul className="mt-3 divide-y divide-line border-t border-line">
              {t.members.map((m, n) => (
                <li key={n} className="flex min-h-13 items-center gap-3 py-2">
                  <Avatar profile={{ full_name: m.name, avatar_color: m.color ?? "#6b6b6b" }} size={32} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium">{m.name}{m.hubId === me.id ? " (you)" : ""}</span>
                    {m.role && <span className="block truncate text-xs text-muted">{m.role}</span>}
                  </span>
                  {m.hubId === me.id ? null : m.hubId ? (
                    <button className="btn-outline btn-sm" onClick={() => chat(m.hubId!)} aria-label={`Chat with ${m.name}`}><MessageCircle size={14} /> Chat</button>
                  ) : (
                    <span className="text-xs text-muted">Not in the hub yet</span>
                  )}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </section>
  );
}

type Filter = "all" | WebsiteTaskStatus;

function Tasks({ tasks, many, onShare }: { tasks: WebsiteTask[]; many: boolean; onShare: (id: string) => Promise<unknown> }) {
  const [filter, setFilter] = useState<Filter>("all");
  const count = (s: WebsiteTaskStatus) => tasks.filter((t) => t.status === s).length;
  const options: { value: Filter; label: string }[] = [
    { value: "all", label: `All ${tasks.length}` },
    ...(["todo", "pending", "rejected", "approved"] as const).map((s) => ({ value: s, label: `${STATUS[s].label} ${count(s)}` })),
  ];
  const shown = filter === "all" ? tasks : tasks.filter((t) => t.status === filter);

  return (
    <section>
      <h2 className="mb-3 text-lg font-bold tracking-tight">My tasks</h2>
      <Segmented options={options} value={filter} onChange={setFilter} className="mb-3 w-fit" />
      {shown.length === 0 && <p className="card p-5 text-sm text-muted">{tasks.length ? "Nothing here." : "No tasks have been added to your internship yet."}</p>}
      <ul className="space-y-2.5">
        {shown.map((t) => <TaskRow key={t.id} task={t} many={many} onShare={onShare} />)}
      </ul>
    </section>
  );
}

function TaskRow({ task: t, many, onShare }: { task: WebsiteTask; many: boolean; onShare: (id: string) => Promise<unknown> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canSubmit = t.status === "todo" || t.status === "rejected";

  async function share() {
    setBusy(true);
    setError("");
    try {
      await onShare(t.id);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="card min-w-0">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-3 p-4 text-left">
        <span className="min-w-0 flex-1">
          <span className="block font-semibold [overflow-wrap:anywhere]">{t.title}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
            <span className={cn("pill", STATUS[t.status].className)}>{STATUS[t.status].label}</span>
            {t.marks !== null ? <span className="font-semibold text-ink">{t.marks} / {t.points} marks</span> : <span>{t.points} points</span>}
            {t.day !== null && <span>Day {t.day}</span>}
            {t.team && <span>{t.team}</span>}
            {many && <span>{t.internship}</span>}
          </span>
        </span>
        <ChevronDown size={18} className={cn("shrink-0 text-muted transition", open && "rotate-180")} />
      </button>
      {t.feedback && (
        <p className="mx-4 mb-4 rounded-2xl bg-cream-2 px-4 py-3 text-sm whitespace-pre-line [overflow-wrap:anywhere]">
          <span className="font-semibold">Reviewer: </span>{t.feedback}
        </p>
      )}
      {open && (
        <div className="space-y-3 border-t border-line p-4 text-sm">
          <p className="whitespace-pre-line [overflow-wrap:anywhere]">{t.description || "No description."}</p>
          {(t.due || t.submittedAt) && (
            <p className="text-muted">{[t.due && `Due ${formatDate(t.due)}`, t.submittedAt && `Submitted ${when(t.submittedAt)}`].filter(Boolean).join(" · ")}</p>
          )}
          {error && <Alert tone="error">{error}</Alert>}
          <div className="flex flex-wrap items-center gap-2">
            {canSubmit && (
              <a href={`${SITE.home}/student/tasks`} target="_blank" rel="noreferrer" className="btn-primary btn-sm">
                <ExternalLink size={14} /> {t.status === "rejected" ? "Fix and resubmit" : "Submit on the website"}
              </a>
            )}
            {t.link && <a href={t.link} target="_blank" rel="noreferrer noopener" className="btn-outline btn-sm"><GitBranch size={14} /> My work</a>}
            {(t.status === "pending" || t.status === "approved") &&
              (t.shared ? <span className="text-muted">Shared with the team</span> : <button className="btn-outline btn-sm" disabled={busy} onClick={share}><Send size={14} /> Share update</button>)}
          </div>
        </div>
      )}
    </li>
  );
}

function Submissions({ list }: { list: WebsiteSubmission[] }) {
  return (
    <section>
      <h2 className="mb-3 text-lg font-bold tracking-tight">Newest submissions</h2>
      {list.length === 0 ? (
        <p className="card p-5 text-sm text-muted">No tasks submitted yet.</p>
      ) : (
        <ul className="card divide-y divide-line px-4">
          {list.map((s) => (
            <li key={s.id} className="flex items-center gap-3 py-3">
              <Avatar profile={{ full_name: s.name, avatar_color: s.color ?? "#6b6b6b" }} size={34} />
              <div className="min-w-0 flex-1">
                <p className="font-medium [overflow-wrap:anywhere]">{s.task}</p>
                <p className="text-[13px] text-muted">{[s.name, s.internship, s.submittedAt && when(s.submittedAt)].filter(Boolean).join(" · ")}</p>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-[13px]">
                  <span className={cn("pill", STATUS[s.status].className)}>{STATUS[s.status].label}</span>
                  {s.marks !== null && <span className="font-semibold">{s.marks} marks</span>}
                  {s.link && <a href={s.link} target="_blank" rel="noreferrer noopener" className="font-semibold underline decoration-lime decoration-2 underline-offset-4">Open work</a>}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <a href={`${SITE.home}/admin/submissions`} target="_blank" rel="noreferrer" className="btn-outline btn-sm mt-3"><ExternalLink size={14} /> Review on the website</a>
    </section>
  );
}
