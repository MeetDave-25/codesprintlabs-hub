"use client";

import { Check, Send } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Alert } from "@/components/ui";
import { tasksToAskAbout, type WebsiteTask } from "@/lib/work";

type Answer = (taskId: string, share: boolean, note?: string) => Promise<{ inReport: boolean }>;

/** "You submitted X. Share it with the team?" One task at a time, asked once per submission. */
export function SharePrompt({ tasks, now, answer }: { tasks: WebsiteTask[]; now: number; answer: Answer }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ title: string; inReport: boolean } | null>(null);
  const waiting = tasksToAskAbout(tasks, now);
  const task = waiting[0];

  async function choose(share: boolean) {
    setBusy(true);
    setError("");
    try {
      const res = await answer(task.id, share, note.trim());
      setDone(share ? { title: task.title, inReport: res.inReport } : null);
      setNote("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!task && !done) return null;
  return (
    <div className="space-y-3">
      {done && (
        <div role="status" className="card flex flex-wrap items-center gap-3 p-4">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-lime"><Check size={16} strokeWidth={3} /></span>
          <p className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">
            Shared “{done.title}” in #daily-reports{done.inReport ? " and added it to today's report." : "."}
          </p>
          {!done.inReport && <Link href="/hub/reports" className="btn-outline btn-sm">Write today&apos;s report</Link>}
        </div>
      )}
      {task && (
        <section className="rounded-[28px] bg-lime p-5 sm:p-6" aria-label="Share your submission">
          <p className="eyebrow text-ink/60">
            {task.status === "approved" ? "Task completed" : "Task submitted"}{waiting.length > 1 ? ` · 1 of ${waiting.length}` : ""}
          </p>
          <p className="mt-2 text-xl leading-tight font-bold tracking-tight [overflow-wrap:anywhere]">{task.title}</p>
          <p className="mt-1 text-sm text-ink/70">Share this update with the team in #daily-reports?</p>
          <textarea
            key={task.id}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            rows={2}
            aria-label="Add a note (optional)"
            placeholder="Add a note (optional)"
            className="mt-3 w-full resize-none rounded-2xl border border-ink/15 bg-paper px-4 py-3 text-[15px]"
          />
          {error && <Alert tone="error" className="mt-2">{error}</Alert>}
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn-primary btn-sm" disabled={busy} onClick={() => choose(true)}><Send size={14} /> Share update</button>
            <button className="btn-outline btn-sm border-ink" disabled={busy} onClick={() => choose(false)}>Not now</button>
          </div>
        </section>
      )}
    </div>
  );
}
