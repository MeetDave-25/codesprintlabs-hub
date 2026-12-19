"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AuthCard } from "@/components/auth/AuthCard";
import { Alert } from "@/components/ui";
import { api } from "@/lib/api-client";

export default function SignupPage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await api("/api/auth/signup", { body: { fullName, email, password } });
      window.location.href = "/hub";
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  }

  return (
    <AuthCard title={<>Start your <em>internship.</em></>} subtitle="Create your account — a mentor will approve it shortly.">
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="label" htmlFor="name">Full name</label>
          <input id="name" required className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" />
        </div>
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" type="email" inputMode="email" required className="input" value={email}
            onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input id="password" type="password" required minLength={8} className="input" value={password}
            onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
          <p className="hint">At least 8 characters</p>
        </div>
        {error && <Alert tone="error">{error}</Alert>}
        <button className="btn-primary w-full" disabled={loading}>
          {loading ? "Creating account…" : <>Create account <ArrowRight size={17} /></>}
        </button>
      </form>
      <p className="mt-8 text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-ink underline decoration-lime decoration-2 underline-offset-4">Sign in</Link>
      </p>
    </AuthCard>
  );
}
