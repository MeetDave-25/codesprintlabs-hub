"use client";

import { useCallback, useEffect, useState } from "react";
import { api, cached, updateCached } from "@/lib/api-client";
import type { WebsiteWork } from "@/lib/work";

const URL = "/api/website/work";
const EVERY = 60_000;

/** Internship, team and tasks from codesprintlabs.com. Refreshed every minute and on coming back to the app. */
export function useWork() {
  const [work, setWork] = useState<WebsiteWork | null>(() => cached<WebsiteWork>(URL) ?? null);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState("");

  const load = useCallback(
    () =>
      api<WebsiteWork>(URL).then(
        (w) => {
          setWork(w);
          setNow(Date.now());
          setError("");
        },
        (err: Error) => setError(err.message),
      ),
    [],
  );

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") void load();
    };
    refresh();
    const timer = setInterval(refresh, EVERY);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load]);

  /** Answer "share this with the team?" for a submitted task. */
  const answer = useCallback(async (taskId: string, share: boolean, note = "") => {
    const res = await api<{ shared: boolean; inReport: boolean }>(URL, { body: { taskId, share, note } });
    const change = (w: WebsiteWork): WebsiteWork => ({ ...w, tasks: w.tasks.map((t) => (t.id === taskId ? { ...t, shared: share } : t)) });
    updateCached<WebsiteWork>(URL, change);
    setWork((w) => w && change(w));
    return res;
  }, []);

  return { work, now, error, answer };
}
