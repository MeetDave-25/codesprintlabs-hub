"use client";

import { Clock, ShieldX } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { SITE } from "@/lib/site";
import type { Profile } from "@/lib/types";
import { logout } from "./actions";

export function PendingScreen({ me }: { me: Profile }) {
  const rejected = me.status === "rejected";
  return (
    <main className="dot-grid flex min-h-dvh flex-col px-5 py-6">
      <Logo />
      <div className="flex flex-1 items-center justify-center">
        <div className="w-full max-w-md text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-lime">
            {rejected ? <ShieldX size={30} /> : <Clock size={30} />}
          </span>
          <h1 className="mt-6 text-3xl font-bold tracking-[-0.03em] [&_em]:highlight">
            {rejected ? "Hub access turned off" : <>Almost <em>there.</em></>}
          </h1>
          <p className="mt-3 text-[15px] text-muted">
            {rejected
              ? "An admin has turned off your Intern Hub access. Please contact the CodeSprint Labs team if you think this is a mistake."
              : `Hi ${me.full_name.split(" ")[0]}! The Intern Hub opens once your internship is approved on codesprintlabs.com. Check your application status on the website.`}
          </p>
          <div className="mt-8 flex flex-col gap-2 sm:flex-row sm:justify-center">
            {!rejected && (
              <>
                <a className="btn-primary" href={SITE.studentDashboard}>Open student dashboard</a>
                <button className="btn-outline" onClick={() => window.location.reload()}>Check again</button>
              </>
            )}
            <button className="btn-outline" onClick={logout}>
              Log out
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
