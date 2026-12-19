"use client";

import { useState } from "react";
import { api } from "@/lib/client-api";
import type { DailyReport, ReportComment } from "@/lib/types";
import { formatDate, formatTime } from "@/lib/utils";
import { useHub } from "./HubContext";
import { Avatar } from "./ui";

function List({ icon, title, items, tone }: { icon: string; title: string; items: string[]; tone: string }) {
  if (!items.length) return null;
  return (
    <div>
      <div className={`mb-1 text-xs font-bold uppercase tracking-wide ${tone}`}>
        {icon} {title} ({items.length})
      </div>
      <ul className="space-y-0.5 text-sm text-zinc-700">
        {items.map((t, i) => (
          <li key={i} className="flex gap-2">
            <span className="text-zinc-300">•</span>
            <span className={title === "Removed" ? "text-zinc-500 line-through" : ""}>{t}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ReportCard({
  report,
  showAuthor = false,
  onEdit,
  onDelete,
}: {
  report: DailyReport;
  showAuthor?: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const { profileMap } = useHub();
  const author = profileMap.get(report.user_id);
  const [comments, setComments] = useState<ReportComment[] | null>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [count, setCount] = useState(report.comment_count ?? 0);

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
    <article className="card p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          {showAuthor && <Avatar profile={author} />}
          <div>
            {showAuthor && <div className="font-semibold text-zinc-900">{author?.full_name ?? "Unknown"}</div>}
            <div className={showAuthor ? "text-xs text-zinc-500" : "font-semibold text-zinc-900"}>{formatDate(report.report_date)}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-brand-50 px-3 py-1 text-sm font-bold text-brand-700">⏱ {report.hours} h</span>
          {onEdit && <button className="btn-ghost px-2 py-1 text-xs" onClick={onEdit}>Edit</button>}
          {onDelete && <button className="btn-ghost px-2 py-1 text-xs text-red-600" onClick={onDelete}>Delete</button>}
        </div>
      </header>

      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <List icon="✅" title="Completed" items={report.completed} tone="text-emerald-700" />
        <List icon="🔄" title="In progress" items={report.in_progress} tone="text-sky-700" />
        <List icon="🗑️" title="Removed" items={report.removed} tone="text-zinc-500" />
      </div>
      {report.blockers && (
        <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          <b>⛔ Blockers:</b> {report.blockers}
        </p>
      )}
      {report.notes && <p className="mt-3 whitespace-pre-wrap text-sm text-zinc-600"><b>📝 Notes:</b> {report.notes}</p>}

      <div className="mt-4 border-t border-zinc-100 pt-3">
        <button className="text-xs font-semibold text-brand-600 hover:underline" onClick={toggle}>
          💬 {count ? `${count} comment${count > 1 ? "s" : ""}` : "Add feedback"} {open ? "▲" : "▼"}
        </button>
        {open && (
          <div className="mt-3 space-y-3">
            {comments === null && <p className="text-xs text-zinc-400">Loading…</p>}
            {comments?.map((c) => {
              const p = profileMap.get(c.user_id);
              return (
                <div key={c.id} className="flex gap-2">
                  <Avatar profile={p} size={26} />
                  <div className="rounded-lg bg-zinc-50 px-3 py-2">
                    <div className="text-xs">
                      <b>{p?.full_name ?? "Unknown"}</b> <span className="text-zinc-400">{formatTime(c.created_at)}</span>
                    </div>
                    <p className="whitespace-pre-wrap text-sm text-zinc-700">{c.body}</p>
                  </div>
                </div>
              );
            })}
            <form onSubmit={addComment} className="flex gap-2">
              <input className="input" placeholder="Write a comment…" value={draft} onChange={(e) => setDraft(e.target.value)} />
              <button className="btn-primary" disabled={!draft.trim()}>Post</button>
            </form>
          </div>
        )}
      </div>
    </article>
  );
}
