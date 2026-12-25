"use client";

import { ChevronDown, CircleCheck, CircleDashed, CircleSlash, Clock, MessageCircle, OctagonAlert, Send, ShieldCheck, Trash2, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { Avatar } from "@/components/ui";
import { api } from "@/lib/api-client";
import type { DailyReport, ReportComment } from "@/lib/types";
import { cn, formatDate, formatTime } from "@/lib/utils";
import { MOODS, moodEmoji } from "@/lib/gamify";
import { fmtHours, type ReportFlag, selfHours, verifiedHours } from "@/lib/hours";

function TaskList({ icon, title, items, strike }: { icon: React.ReactNode; title: string; items: string[]; strike?: boolean }) {
  if (!items.length) return null;
  return (
    <div>
      <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted uppercase">
        {icon} {title} <span className="text-faint">· {items.length}</span>
      </div>
      <ul className="space-y-1 text-[15px]">
        {items.map((t, i) => (
          <li key={i} className={cn("flex gap-2", strike && "text-muted line-through decoration-red-400")}>
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-line-strong" />
            <span>{t}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ReportCard({
  report,
  showAuthor = false,
  onDelete,
  flags = [],
}: {
  report: DailyReport;
  showAuthor?: boolean;
  onDelete?: () => void;
  /** Things a mentor should look at (see lib/hours). */
  flags?: ReportFlag[];
}) {
  const { profileMap, live } = useHub();
  const author = profileMap.get(report.user_id);
  const [comments, setComments] = useState<ReportComment[] | null>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [count, setCount] = useState(report.comment_count ?? 0);

  // Live: new comments from others show up while the thread is open.
  useEffect(() => {
    if (!open || !live.reports) return;
    api<{ comments: ReportComment[] }>(`/api/reports/${report.id}/comments`).then((r) => {
      setComments(r.comments);
      setCount(r.comments.length);
    });
  }, [live.reports, open, report.id]);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && !comments) {
      const res = await api<{ comments: ReportComment[] }>(`/api/reports/${report.id}/comments`);
      setComments(res.comments);
    }
  }

  async function addComment(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    const { comment } = await api<{ comment: ReportComment }>(`/api/reports/${report.id}/comments`, { body: { body: draft } });
    setComments((prev) => [...(prev ?? []), comment]);
    setCount((c) => c + 1);
    setDraft("");
  }

  return (
    <article className="card @container overflow-hidden">
      <header className="flex items-center gap-2 p-4 pb-0 sm:gap-3 sm:p-5 sm:pb-0">
        {showAuthor && <Avatar profile={author} size={40} />}
        <div className="min-w-0 flex-1">
          {showAuthor && <div className="truncate font-semibold">{author?.full_name ?? "Unknown"}</div>}
          <div className={showAuthor ? "text-[13px] text-muted sm:text-sm" : "font-semibold"}>{formatDate(report.report_date)}</div>
        </div>
        {report.mood ? (
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line bg-paper text-xl"
            title={`Mood: ${MOODS[report.mood - 1].label}${report.confidence ? ` · Confidence ${report.confidence}/5` : ""}`}>
            {moodEmoji(report.mood)}
          </span>
        ) : null}
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-ink px-2.5 py-1.5 text-sm font-bold whitespace-nowrap text-lime sm:px-3">
          <Clock size={14} /> {report.hours} h
        </span>
      </header>

      {/* Verified (sprint) hours, and the rest stated plainly: not a warning. */}
      <div className="flex flex-wrap items-center gap-2 px-4 pt-3 sm:px-5 text-xs empty:hidden">
        {verifiedHours(report) > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-lime/40 px-2.5 py-1 font-semibold text-ink">
            <ShieldCheck size={13} /> {fmtHours(verifiedHours(report))} verified
          </span>
        )}
        {selfHours(report) > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full border border-line-strong px-2.5 py-1 font-medium text-muted">
            {fmtHours(selfHours(report))} without a sprint
          </span>
        )}
        {flags.map((f) => (
          <span key={f.id} className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 font-semibold text-red-700">
            <TriangleAlert size={13} /> {f.label}
          </span>
        ))}
      </div>
      {report.extra_reason && (
        <p className="px-4 pt-2 sm:px-5 text-xs text-muted">
          <b className="text-ink">Without a sprint:</b> {report.extra_reason}
        </p>
      )}

      {/* Columns follow the card's own width (container query), not the screen's. */}
      <div className="grid gap-4 p-4 sm:p-5 @lg:grid-cols-2 @3xl:grid-cols-3">
        <TaskList icon={<CircleCheck size={14} className="text-green-600" />} title="Completed" items={report.completed} />
        <TaskList icon={<CircleDashed size={14} className="text-cyan-600" />} title="In progress" items={report.in_progress} />
        <TaskList icon={<CircleSlash size={14} className="text-red-500" />} title="Removed" items={report.removed} strike />
      </div>

      {(report.blockers || report.notes) && (
        <div className="space-y-2 px-4 pb-4 sm:px-5 sm:pb-5">
          {report.blockers && (
            <p className="flex gap-2 rounded-2xl bg-orange-50 px-4 py-3 text-sm text-orange-900">
              <OctagonAlert size={17} className="mt-px shrink-0" /> <span><b>Blocker:</b> {report.blockers}</span>
            </p>
          )}
          {report.notes && <p className="text-sm whitespace-pre-wrap text-muted">{report.notes}</p>}
        </div>
      )}

      <footer className="flex items-center gap-1 border-t border-line px-3 py-2">
        <button className="btn-ghost btn-sm" onClick={toggle} aria-expanded={open}>
          <MessageCircle size={16} />
          {count ? `${count} comment${count > 1 ? "s" : ""}` : "Feedback"}
          <ChevronDown size={15} className={cn("transition", open && "rotate-180")} />
        </button>
        <span className="flex-1" />
        {onDelete && (
          <button className="icon-btn text-red-600" onClick={onDelete} aria-label="Delete report" title="Delete"><Trash2 size={16} /></button>
        )}
      </footer>

      {open && (
        <div className="space-y-3 border-t border-line bg-cream/60 p-4">
          {comments === null && <p className="text-xs text-muted">Loading…</p>}
          {comments?.length === 0 && <p className="text-sm text-muted">No feedback yet.</p>}
          {comments?.map((c) => {
            const p = profileMap.get(c.user_id);
            return (
              <div key={c.id} className="flex gap-2.5">
                <Avatar profile={p} size={30} />
                <div className="min-w-0 rounded-2xl rounded-tl-md bg-paper px-3.5 py-2.5">
                  <div className="text-xs">
                    <b>{p?.full_name ?? "Unknown"}</b> <span className="text-muted">{formatTime(c.created_at)}</span>
                  </div>
                  <p className="text-sm whitespace-pre-wrap">{c.body}</p>
                </div>
              </div>
            );
          })}
          <form onSubmit={addComment} className="flex gap-2">
            <input className="input py-2.5" placeholder="Write feedback…" value={draft} onChange={(e) => setDraft(e.target.value)} />
            <button className="icon-btn h-11 w-11 bg-ink text-lime hover:bg-ink-800" disabled={!draft.trim()} aria-label="Post comment">
              <Send size={17} />
            </button>
          </form>
        </div>
      )}
    </article>
  );
}
