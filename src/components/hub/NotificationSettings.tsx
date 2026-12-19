"use client";

import { Bell, BellOff, BellRing, Share, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Alert, Sheet } from "@/components/ui";
import { api } from "@/lib/api-client";
import { NOTIFY_KEYS, NOTIFY_LABELS } from "@/lib/notify";
import { disablePush, enablePush, getPushState, type PushState } from "@/lib/push-client";
import { cn } from "@/lib/utils";
import { useHub } from "./HubContext";

function usePushState() {
  const [state, setState] = useState<PushState | null>(null);
  useEffect(() => {
    getPushState().then(setState);
  }, []);
  return [state, setState] as const;
}

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors", on ? "bg-ink" : "bg-line-strong")}
    >
      <span className={cn("absolute top-1 h-5 w-5 rounded-full transition-all", on ? "left-6 bg-lime" : "left-1 bg-paper")} />
    </button>
  );
}

function IosSteps() {
  return (
    <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-muted">
      <li>Tap <Share size={14} className="inline -mt-0.5" /> <b>Share</b> in Safari</li>
      <li>Choose <b>Add to Home Screen</b></li>
      <li>Open <b>Intern Hub</b> from your home screen and turn notifications on there</li>
    </ol>
  );
}

/** Settings sheet: this device's push on/off, test, and which kinds to get. */
export function NotificationsSheet({ onClose }: { onClose: () => void }) {
  const { prefs, updatePrefs, vapidKey, isStaff } = useHub();
  const [state, setState] = usePushState();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open onClose={onClose} title="Notifications">
      <div className="rounded-3xl bg-ink p-4 text-cream">
        {state === "on" ? (
          <>
            <p className="flex items-center gap-2 font-semibold"><BellRing size={18} className="text-lime" /> On for this device</p>
            <p className="mt-1 text-sm text-cream/60">You&apos;ll get notifications even when the hub is closed.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="btn-lime btn-sm" disabled={busy}
                onClick={() => run(async () => {
                  await api("/api/notifications/test", { body: {} });
                  setMsg({ ok: true, text: "Test sent. Switch to another app or tab to see it pop up." });
                })}>
                Send a test
              </button>
              <button className="btn-sm btn rounded-full border border-white/20 text-cream hover:bg-white/10" disabled={busy}
                onClick={() => run(async () => setState(await disablePush()))}>
                <BellOff size={15} /> Turn off here
              </button>
            </div>
          </>
        ) : state === "denied" ? (
          <>
            <p className="flex items-center gap-2 font-semibold"><BellOff size={18} /> Blocked in your browser</p>
            <p className="mt-1 text-sm text-cream/60">
              Tap the lock icon next to the website address → Notifications → <b>Allow</b>, then reload the page.
            </p>
          </>
        ) : state === "ios-install" ? (
          <>
            <p className="flex items-center gap-2 font-semibold"><Bell size={18} className="text-lime" /> Get notifications on iPhone</p>
            <div className="[&_*]:text-cream/70"><IosSteps /></div>
          </>
        ) : state === "unsupported" ? (
          <p className="text-sm text-cream/70">This browser can&apos;t show notifications. Pop-ups still appear while the hub is open. Try Chrome, Edge or Safari for full notifications.</p>
        ) : (
          <>
            <p className="flex items-center gap-2 font-semibold"><Bell size={18} className="text-lime" /> Get notified like Slack</p>
            <p className="mt-1 text-sm text-cream/60">New messages, daily reports and tasks pop up on this device, even when the hub is closed.</p>
            <button className="btn-lime btn-sm mt-3" disabled={busy || state === null}
              onClick={() => run(async () => setState(await enablePush(vapidKey)))}>
              <BellRing size={15} /> Turn on notifications
            </button>
          </>
        )}
      </div>

      {msg && <div className="mt-3"><Alert tone={msg.ok ? "ok" : "error"}>{msg.text}</Alert></div>}

      <p className="eyebrow mt-6 mb-2">Notify me about</p>
      <div className="divide-y divide-line rounded-3xl border border-line bg-paper">
        {NOTIFY_KEYS.filter((k) => !NOTIFY_LABELS[k].staffOnly || isStaff).map((k) => (
          <div key={k} className="flex items-center gap-3 px-4 py-3.5">
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold">{NOTIFY_LABELS[k].label}</p>
              <p className="text-xs text-muted">{NOTIFY_LABELS[k].hint}</p>
            </div>
            <Switch on={prefs[k]} label={NOTIFY_LABELS[k].label}
              onChange={(v) => updatePrefs({ [k]: v }).catch((err) => setMsg({ ok: false, text: (err as Error).message }))} />
          </div>
        ))}
      </div>
      <p className="hint mt-3">These apply to all your devices.</p>
    </Sheet>
  );
}

/** Home-page card that invites people to turn notifications on (hidden once on or dismissed). */
export function EnableNotificationsCard() {
  const { vapidKey } = useHub();
  const [state, setState] = usePushState();
  const [hidden, setHidden] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    queueMicrotask(() => setHidden(localStorage.getItem("csl-notify-card") === "hidden"));
  }, []);

  if (hidden || !vapidKey || (state !== "off" && state !== "ios-install")) return null;
  const hide = () => {
    localStorage.setItem("csl-notify-card", "hidden");
    setHidden(true);
  };

  return (
    <div className="relative flex items-start gap-3 rounded-3xl border border-line bg-lime p-4">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-ink text-lime"><BellRing size={19} /></span>
      <div className="min-w-0 flex-1 pr-6">
        <p className="font-semibold">Don&apos;t miss a message</p>
        {state === "ios-install" ? (
          <IosSteps />
        ) : (
          <>
            <p className="text-sm text-ink/70">Get Slack-style notifications for chats, reports and tasks, even when the hub is closed.</p>
            <button className="btn-primary btn-sm mt-3"
              onClick={() => enablePush(vapidKey).then(setState).catch((err) => setError((err as Error).message))}>
              Turn on notifications
            </button>
            {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
          </>
        )}
      </div>
      <button className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full hover:bg-ink/10" aria-label="Hide" onClick={hide}>
        <X size={16} />
      </button>
    </div>
  );
}
