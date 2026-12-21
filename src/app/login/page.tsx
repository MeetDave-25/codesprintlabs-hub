"use client";

import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { AuthCard } from "@/components/auth/AuthCard";
import { Alert } from "@/components/ui";
import { api, clearApiCache } from "@/lib/api-client";
import { SITE } from "@/lib/site";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await api("/api/auth/login", { body: { email, password } });
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
      return;
    }
    clearApiCache(); // a fresh account: never show the previous person's cached screens
    const next = new URLSearchParams(window.location.search).get("next");
    window.location.href = next && next.startsWith("/hub") ? next : "/hub";
  }

  return (
    <AuthCard title={<>Welcome <em>back.</em></>} subtitle="Use your codesprintlabs.com email and password. Only interns with an approved internship can sign in.">
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" type="email" inputMode="email" required className="input" value={email}
            onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input id="password" type="password" required className="input" value={password}
            onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        </div>
        {error && <Alert tone="error">{error}</Alert>}
        <button className="btn-primary w-full" disabled={loading}>
          {loading ? "Signing in…" : <>Sign in <ArrowRight size={17} /></>}
        </button>
      </form>
      <p className="mt-8 text-center text-sm text-muted">
        No account yet?{" "}
        <a href={SITE.register} className="font-semibold text-ink underline decoration-lime decoration-2 underline-offset-4">Register on codesprintlabs.com</a>
      </p>
      <p className="mt-2 text-center text-sm text-muted">
        Forgot your password?{" "}
        <a href={SITE.login} className="font-semibold text-ink underline decoration-lime decoration-2 underline-offset-4">Reset it on the website</a>
      </p>
    </AuthCard>
  );
}
