"use client";

import { Heart, Trash2 } from "lucide-react";
import { useState } from "react";
import { useHub } from "@/components/hub/HubContext";
import { Alert, Avatar, Sheet } from "@/components/ui";
import { api } from "@/lib/api-client";
import { KUDOS_EMOJI, KUDOS_MIN_CHARS } from "@/lib/gamify";
import type { Kudos } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";

/** One kudos card: "🙌 Asha → Ravi: thanks for…" */
export function KudosCard({ k, compact }: { k: Kudos; compact?: boolean }) {
  const { profileMap, me, isStaff } = useHub();
  const from = profileMap.get(k.from_user);
  const to = profileMap.get(k.to_user);
  const name = (id: string, p?: { full_name: string }) => (id === me.id ? "You" : p?.full_name ?? "Someone");
  async function remove() {
    if (!confirm("Remove these kudos? The XP they gave goes away too.")) return;
    // The wall refreshes by itself (live update).
    await api(`/api/kudos/${k.id}`, { method: "DELETE" }).catch((err: Error) => alert(err.message));
  }
  return (
    <article className={cn("rounded-3xl border border-line bg-paper", compact ? "p-3.5" : "p-4")}>
      <div className="flex items-start gap-2.5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-lime-soft text-2xl leading-none" aria-hidden>{k.emoji}</span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-1.5 text-sm leading-snug">
            <Avatar profile={from} size={18} />
            <b>{name(k.from_user, from)}</b>
            <span className="text-muted">→</span>
            <Avatar profile={to} size={18} />
            <b>{name(k.to_user, to)}</b>
          </p>
          <p className={cn("mt-1 leading-relaxed break-words", compact ? "line-clamp-2 text-sm" : "text-[15px]")}>{k.message}</p>
          {!compact && <time className="mt-1 block text-xs text-faint">{formatDate(k.created_at.slice(0, 10))}</time>}
        </div>
        {isStaff && !compact && (
          <button type="button" className="icon-btn -mt-1 -mr-1 shrink-0 text-muted" onClick={remove} aria-label="Remove kudos" title="Remove kudos"><Trash2 size={16} /></button>
        )}
      </div>
    </article>
  );
}

/** Give a teammate kudos (emoji + short message). They get a notification, and XP. */
export function GiveKudosSheet({ onClose, to: preset }: { onClose: () => void; to?: string }) {
  const { profiles, me } = useHub();
  const people = profiles.filter((p) => p.status === "approved" && p.id !== me.id);
  const [to, setTo] = useState(preset ?? "");
  const [emoji, setEmoji] = useState<string>(KUDOS_EMOJI[0]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const target = people.find((p) => p.id === to);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await api("/api/kudos", { body: { to, emoji, message } });
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open onClose={onClose} title="Give kudos">
      {sent ? (
        <div className="py-6 text-center">
          <p className="text-5xl">{emoji}</p>
          <p className="mt-3 text-lg font-bold tracking-tight">Kudos sent to {target?.full_name}!</p>
          <p className="mt-1 text-sm text-muted">They&apos;ll get a notification.</p>
          <button className="btn-primary mt-6 w-full" onClick={onClose}>Done</button>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <label className="label" htmlFor="kudos-to">Who helped you with your work?</label>
          <select id="kudos-to" className="input" value={to} onChange={(e) => setTo(e.target.value)} required>
            <option value="" disabled>Pick a teammate</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>{p.full_name}{p.title ? ` · ${p.title}` : ""}</option>
            ))}
          </select>

          <p className="label mt-4">Pick an emoji</p>
          <div className="grid grid-cols-8 gap-1.5">
            {KUDOS_EMOJI.map((e) => (
              <button type="button" key={e} onClick={() => setEmoji(e)} aria-pressed={emoji === e}
                className={cn("grid aspect-square place-items-center rounded-2xl border text-2xl transition active:scale-95",
                  emoji === e ? "border-ink bg-lime" : "border-line bg-paper hover:border-line-strong")}>
                {e}
              </button>
            ))}
          </div>

          <label className="label mt-4" htmlFor="kudos-msg">What did they help you with?</label>
          <textarea id="kudos-msg" className="input min-h-24" maxLength={280} required minLength={KUDOS_MIN_CHARS} value={message}
            onChange={(e) => setMessage(e.target.value)} placeholder="Thanks for helping me debug the login API today!" />
          <p className="hint text-right">{message.length}/280 · one a day, only for work · everyone can see it</p>

          {error && <Alert tone="error" className="mt-3">{error}</Alert>}
          <button className="btn-primary mt-4 w-full" disabled={busy || !to || message.trim().length < KUDOS_MIN_CHARS}>
            <Heart size={16} /> Send kudos
          </button>
        </form>
      )}
    </Sheet>
  );
}
