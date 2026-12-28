"use client";

import { Copy, Mail, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { Alert, Segmented, Sheet } from "@/components/ui";
import { api } from "@/lib/api-client";
import { buildInvite, copyDesigned, INVITE_BATCH, type InviteResult, openMail, saveLink, savedLink, WHATSAPP, WHATSAPP_RE } from "@/lib/invite";
import { isLive, type Person } from "@/lib/people";
import { cn } from "@/lib/utils";

type Show = "not_joined" | "all";

const INVITES = "/api/website/invites";
const websiteId = (p: Person) => p.enrollments.find((e) => isLive(e) && e.user_id)?.user_id;

/**
 * The onboarding email: preview it and send it from the hub, design included.
 * Until a mailbox is set up, it opens in your own email app instead (plain text only).
 * With `person` it's for them; otherwise you pick a group, and everyone gets their own email.
 */
export function InviteSheet({ person, people = [], onClose }: { person?: Person; people?: Person[]; onClose: () => void }) {
  const [link, setLink] = useState(savedLink);
  const [show, setShow] = useState<Show>("not_joined");
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [ready, setReady] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    api<{ ready: boolean }>(INVITES).then((r) => setReady(r.ready)).catch(() => setReady(false));
  }, []);

  const whatsapp = link.trim();
  const badLink = !!whatsapp && !WHATSAPP_RE.test(whatsapp);
  const mail = buildInvite(person, link);
  const { subject, html } = mail;

  const approved = people.filter((p) => p.email && p.enrollments.some(isLive) && (p.access === "not_joined" || p.access === "using"));
  const waiting = approved.filter((p) => p.access === "not_joined");
  const list = show === "all" ? approved : waiting;
  const chosen = person ? [person] : list.filter((p) => !skipped.has(p.key));
  const emails = chosen.map((p) => p.email);

  function changeLink(v: string) {
    setLink(v);
    saveLink(v);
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

  async function copy(done: string, write: () => Promise<void>) {
    try {
      await write();
      setMsg({ ok: true, text: done });
    } catch {
      setMsg({ ok: false, text: "Your browser blocked copying. Use Open email app instead." });
    }
  }
  const copyText = (done: string, value: string) => copy(done, () => navigator.clipboard.writeText(value));

  async function sendTest() {
    setBusy("Sending test…");
    setMsg(null);
    try {
      const { sentTo } = await api<{ sentTo: string }>(INVITES, { body: { test: true, whatsapp } });
      setMsg({ ok: true, text: `Test sent to ${sentTo}. Check that inbox, and spam too.` });
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(null);
    }
  }

  async function send() {
    const targets = chosen.flatMap((p) => {
      const id = websiteId(p);
      return id ? [{ id, key: p.key }] : [];
    });
    const n = targets.length;
    if (!n) return setMsg({ ok: false, text: "No approved internship found on the website." });
    if (!person && !confirm(`Send the email to ${n} ${n === 1 ? "intern" : "interns"}?`)) return;
    setMsg(null);
    const results: InviteResult[] = [];
    let problem = "";
    for (let i = 0; i < n && !problem; i += INVITE_BATCH) {
      setBusy(n === 1 ? "Sending…" : `Sending ${Math.min(i + INVITE_BATCH, n)} of ${n}…`);
      try {
        const ids = targets.slice(i, i + INVITE_BATCH).map((t) => t.id);
        const r = await api<{ results: InviteResult[]; error?: string }>(INVITES, { body: { ids, whatsapp } });
        results.push(...r.results);
        problem = r.error ?? "";
      } catch (err) {
        problem = (err as Error).message;
      }
    }
    const sent = new Set(results.filter((r) => r.status === "sent").map((r) => r.id));
    const refused = results.filter((r) => r.status === "not_allowed").length;
    // Untick everyone who got it, so pressing Send again only reaches the rest.
    setSkipped((prev) => new Set([...prev, ...targets.filter((t) => sent.has(t.id)).map((t) => t.key)]));
    setBusy(null);
    if (sent.size === n) return setMsg({ ok: true, text: person ? `Sent to ${person.email}.` : `Sent to all ${n}.` });
    setMsg({
      ok: false,
      text: [
        n > 1 && `Sent to ${sent.size} of ${n}.`,
        problem || (refused ? "No approved internship on the website, or blocked in the hub." : "The address was refused."),
        n > 1 && "Anyone who didn't get it is still ticked.",
      ].filter(Boolean).join(" "),
    });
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
              <p className="hint">{ready ? "Everyone gets their own email with their name." : <>Put these in <b>Bcc</b>, so interns can&apos;t see each other&apos;s addresses.</>}</p>
            </div>
          )}
          <button className="btn-outline btn-sm mt-3 min-h-11" disabled={!emails.length}
            onClick={() => copyText(person ? "Address copied." : `${emails.length} addresses copied. Paste them in Bcc.`, emails.join(", "))}>
            <Copy size={15} /> {person ? "Copy address" : `Copy ${emails.length} addresses`}
          </button>
        </div>

        <div>
          <p className={step}>The email</p>
          <div className="overflow-hidden rounded-3xl border border-line">
            <div className="flex items-center gap-2 border-b border-line py-1.5 pr-2 pl-4 text-sm">
              <span className="min-w-0 flex-1"><span className="text-muted">Subject:</span> {subject}</span>
              <button className="icon-btn shrink-0" aria-label="Copy subject" title="Copy subject" onClick={() => copyText("Subject copied.", subject)}>
                <Copy size={16} />
              </button>
            </div>
            {/* No scripts allowed; links open in a new tab, so they can be tried out here. */}
            <iframe title="Email preview" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" className="h-80 w-full"
              srcDoc={html.replace("<head>", `<head><base target="_blank">`)} />
          </div>
        </div>

        <div className="sticky -bottom-5 -mx-1 -mb-5 space-y-2 bg-paper px-1 pt-3 pb-5 sm:-bottom-6 sm:-mb-6 sm:pb-6">
          {msg && <Alert tone={msg.ok ? "ok" : "error"}>{msg.text}</Alert>}
          {ready ? (
            <div className="flex gap-2">
              <button className="btn-outline" onClick={sendTest} disabled={!!busy || badLink}>Test to me</button>
              <button className="btn-primary flex-1" onClick={send} disabled={!!busy || badLink || !emails.length || (!!person && skipped.has(person.key))}>
                <Send size={16} /> {busy ?? (person ? (skipped.has(person.key) ? "Sent" : "Send email") : `Send to ${emails.length}`)}
              </button>
            </div>
          ) : ready === false && (
            <>
              <div className="flex flex-col gap-2 sm:flex-row">
                <button className="btn-primary flex-1" onClick={() => openMail(emails, mail, person ? "to" : "bcc")} disabled={!emails.length}><Mail size={16} /> Open email app</button>
                <button className="btn-outline flex-1" onClick={() => copy("Email copied. Paste it into a new email.", () => copyDesigned(mail))}>
                  <Copy size={16} /> Copy designed email
                </button>
              </div>
              <p className="hint text-center">
                Email apps open with plain text only. To send this design in one tap, add your mailbox or Resend in Vercel (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM).
              </p>
            </>
          )}
        </div>
      </div>
    </Sheet>
  );
}
