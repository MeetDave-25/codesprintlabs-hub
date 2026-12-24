"use client";

import { useEffect, useRef, useState } from "react";
import { AuthCard } from "@/components/auth/AuthCard";
import { Alert } from "@/components/ui";
import { api, clearApiCache } from "@/lib/api-client";
import { SITE } from "@/lib/site";

/**
 * Landing page for the website's "Team Hub" button: /sso#ticket=…
 * The ticket sits after the # so it never reaches server logs or other sites.
 */
export default function SsoPage() {
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // a ticket works only once
    started.current = true;
    const ticket = new URLSearchParams(window.location.hash.slice(1)).get("ticket") ?? "";
    window.history.replaceState(null, "", "/sso");
    api("/api/auth/sso", { body: { ticket } })
      .then(() => {
        clearApiCache(); // never show the previous person's cached screens
        window.location.replace("/hub");
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  return (
    <AuthCard title={<>Opening <em>the hub.</em></>} subtitle="Signing you in with your codesprintlabs.com account.">
      {error ? (
        <div className="space-y-4">
          <Alert tone="error">{error}</Alert>
          <a href="/login" className="btn-primary w-full">Sign in with password</a>
          <p className="text-center text-sm text-muted">
            <a href={SITE.home} className="font-semibold text-ink underline decoration-lime decoration-2 underline-offset-4">Back to codesprintlabs.com</a>
          </p>
        </div>
      ) : (
        <p className="text-[15px] text-muted" role="status">One moment…</p>
      )}
    </AuthCard>
  );
}
