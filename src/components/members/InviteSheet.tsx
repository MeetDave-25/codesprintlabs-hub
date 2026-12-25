"use client";

import { Copy, Mail } from "lucide-react";
import { useState } from "react";
import { Alert, Segmented, Sheet } from "@/components/ui";
import { inviteEmail } from "@/lib/invite-email";
import { isLive, type Person } from "@/lib/people";
import { cn } from "@/lib/utils";

type Show = "not_joined" | "all";
const LINK_KEY = "hub-whatsapp-link";
const WHATSAPP = "https://chat.whatsapp.com/";

function savedLink() {
  try {
    return localStorage.getItem(LINK_KEY) ?? "";
  } catch {
    return "";
  }
}

/**
 * The invite email, ready to copy and send from your own mailbox. The hub sends nothing itself.
 * With `person` it's addressed to them; otherwise you pick a group to put in Bcc.
 * The WhatsApp link is typed in and kept in this browser: the code is public, so it can't live there.
 */
export function InviteSheet({ person, people = [], onClose }: { person?: Person; people?: Person[]; onClose: () => void }) {
  const [link, setLink] = useState(savedLink);
  const [show, setShow] = useState<Show>("not_joined");
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const whatsapp = link.trim();
  const badLink = !!whatsapp && !whatsapp.startsWith(WHATSAPP);
  const { subject, text, html } = inviteEmail(person?.name ?? "", badLink ? "" : whatsapp);

  const approved = people.filter((p) => p.email && p.enrollments.some(isLive) && (p.access === "not_joined" || p.access === "using"));
  const waiting = approved.filter((p) => p.access === "not_joined");
  const list = show === "all" ? approved : waiting;
  const chosen = person ? [person] : list.filter((p) => !skipped.has(p.key));
  const emails = chosen.map((p) => p.email);
  const gmail = `https://mail.google.com/mail/?view=cm&fs=1&${person ? "to" : "bcc"}=${encodeURIComponent(emails.join(","))}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;

  function changeLink(v: string) {
    setLink(v);
    try {
      localStorage.setItem(LINK_KEY, v.trim());
    } catch {
      // private browsing: it just isn't remembered
    }
  }

  function toggle(key: string) {
    const next = new Set(skipped);
    if (!next.delete(key)) next.add(key);
    setSkipped(next);
  }

  /** Tick or untick everyone in the list being shown. */
  function selectAll(on: boolean) {
    const next = new Set(skipped);
    for (const p of list) {
      if (on) next.delete(p.key);
      else next.add(p.key);
    }
    setSkipped(next);
  }

  async function copy(done: string, plain: string, rich?: string) {
    try {
      if (rich) {
        // Rich copy keeps the design and buttons when pasted into an email.
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([rich], { type: "text/html" }),
            "text/plain": new Blob([plain], { type: "text/plain" }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(plain);
      }
      setMsg({ ok: true, text: done });
    } catch {
      setMsg({ ok: false, text: "Your browser blocked copying. Use Open in Gmail instead." });
    }
  }

  const step = "eyebrow mb-2";
  return (
    <Sheet open onClose={onClose} title={person ? `Invite ${person.name || person.email}` : "Invite interns"} wide>
      <div className="space-y-6">
        <div>
          <label className={cn(step, "block")} htmlFor="wa-link">WhatsApp group link</label>
          <input id="wa-link" type="url" inputMode="url" className="input" value={link} onChange={(e) => changeLink(e.target.value)}
            placeholder={`${WHATSAPP}…`} />
          <p className={cn("hint", badLink && "text-red-600")}>
            {badLink ? `The link should start with ${WHATSAPP}` : whatsapp ? "Included in the email and remembered on this device." : "Paste it once to include it in the email. Empty means no WhatsApp step."}
          </p>
        </div>

        <div>
          <p className={step}>{person ? "Send to" : "Who to send it to"}</p>
          {person ? (
            <p className="text-sm font-semibold break-all">{person.email}</p>
          ) : (
            <div className="space-y-3">
              <Segmented<Show>
                className="self-start"
                value={show}
                onChange={setShow}
                options={[
                  { value: "not_joined", label: `Not joined · ${waiting.length}` },
                  { value: "all", label: `All approved · ${approved.length}` },
                ]}
              />
              {list.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mr-auto text-sm text-muted" aria-live="polite">{chosen.length} of {list.length} selected</span>
                  <button className="btn-outline btn-sm min-h-10" onClick={() => selectAll(true)} disabled={chosen.length === list.length}>Select all</button>
                  <button className="btn-outline btn-sm min-h-10" onClick={() => selectAll(false)} disabled={!chosen.length}>Deselect all</button>
                </div>
              )}
              {list.length === 0 ? (
                <p className="text-sm text-muted">Every approved intern has joined the hub.</p>
              ) : (
                <div className="scroll-thin max-h-60 divide-y divide-line overflow-y-auto rounded-3xl border border-line">
                  {list.map((p) => (
                    <label key={p.key} className="flex min-h-13 cursor-pointer items-center gap-3 px-4 py-2">
                      <input type="checkbox" className="h-5 w-5 shrink-0 accent-black" checked={!skipped.has(p.key)} onChange={() => toggle(p.key)} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{p.name || p.email}</span>
                        <span className="block truncate text-xs text-muted">{p.email}</span>
                      </span>
                    </label>
                  ))}
                </div>
              )}
              <p className="hint">Put these in <b>Bcc</b>, so interns can&apos;t see each other&apos;s addresses.</p>
            </div>
          )}
          <button className="btn-outline btn-sm mt-3 min-h-11" disabled={!emails.length}
            onClick={() => copy(person ? "Address copied." : `${emails.length} addresses copied. Paste them in Bcc.`, emails.join(", "))}>
            <Copy size={15} /> {person ? "Copy address" : `Copy ${emails.length} addresses`}
          </button>
        </div>

        <div>
          <p className={step}>The email</p>
          <div className="overflow-hidden rounded-3xl border border-line">
            <div className="flex items-center gap-2 border-b border-line py-1.5 pr-2 pl-4 text-sm">
              <span className="min-w-0 flex-1"><span className="text-muted">Subject:</span> {subject}</span>
              <button className="icon-btn shrink-0" aria-label="Copy subject" title="Copy subject" onClick={() => copy("Subject copied.", subject)}>
                <Copy size={16} />
              </button>
            </div>
            <iframe title="Email preview" sandbox="" srcDoc={html} className="h-80 w-full" />
          </div>
        </div>

        <div className="sticky -bottom-5 -mx-1 -mb-5 space-y-2 bg-paper px-1 pt-3 pb-5 sm:-bottom-6 sm:-mb-6 sm:pb-6">
          {msg && <Alert tone={msg.ok ? "ok" : "error"}>{msg.text}</Alert>}
          <div className="flex flex-col gap-2 sm:flex-row">
            <button className="btn-primary flex-1" onClick={() => copy("Email copied. Paste it into a new email.", text, html)}>
              <Copy size={16} /> Copy email
            </button>
            {emails.length > 0 && (
              <a href={gmail} target="_blank" rel="noreferrer" className="btn-outline flex-1"><Mail size={16} /> Open in Gmail</a>
            )}
          </div>
          <p className="hint text-center">Copy email keeps the design. Open in Gmail fills everything in as plain text.</p>
        </div>
      </div>
    </Sheet>
  );
}
