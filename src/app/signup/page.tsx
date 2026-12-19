import { ArrowUpRight, Check } from "lucide-react";
import Link from "next/link";
import { AuthCard } from "@/components/auth/AuthCard";
import { SITE } from "@/lib/site";

const steps = [
  "Create your free account on codesprintlabs.com",
  "Apply for an internship",
  "Once it's approved, sign in here with the same email and password",
];

/** Accounts are created on the main website; the hub only signs people in. */
export default function SignupPage() {
  return (
    <AuthCard title={<>Join on <em>codesprintlabs.com.</em></>} subtitle="Your Intern Hub account is your CodeSprint Labs account.">
      <ol className="space-y-3">
        {steps.map((s, i) => (
          <li key={s} className="flex items-start gap-3">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-lime text-sm font-bold">{i + 1}</span>
            <span className="pt-0.5 text-[15px]">{s}</span>
          </li>
        ))}
      </ol>
      <a href={SITE.register} className="btn-primary mt-8 w-full pr-2 pl-6">
        Create account on codesprintlabs.com
        <span className="grid h-8 w-8 place-items-center rounded-full bg-lime text-ink"><ArrowUpRight size={17} /></span>
      </a>
      <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-sm text-muted">
        <Check size={15} /> Already approved?{" "}
        <Link href="/login" className="font-semibold text-ink underline decoration-lime decoration-2 underline-offset-4">Sign in</Link>
      </p>
    </AuthCard>
  );
}
