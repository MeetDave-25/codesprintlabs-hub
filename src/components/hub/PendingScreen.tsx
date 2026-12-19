"use client";

import { Clock, ShieldX } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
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
            {rejected ? "Account not approved" : <>Almost <em>there.</em></>}
          </h1>
          <p className="mt-3 text-[15px] text-muted">
            {rejected
              ? "Please contact the CodeSprint Labs team if you think this is a mistake."
              : `Thanks for joining, ${me.full_name.split(" ")[0]}! A mentor needs to approve your account before you can start submitting daily reports.`}
          </p>
          <div className="mt-8 flex flex-col gap-2 sm:flex-row sm:justify-center">
            {!rejected && (
              <button className="btn-primary" onClick={() => window.location.reload()}>
                Check again
              </button>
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
