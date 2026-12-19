import { Bot } from "lucide-react";
import type { Profile } from "@/lib/types";
import { cn, initials } from "@/lib/utils";

type AvatarProfile = Pick<Profile, "full_name" | "avatar_color"> | null | undefined;

/** Rounded-square initials avatar. Pass `profile={null}` for the report bot. */
export function Avatar({ profile, size = 36, className }: { profile: AvatarProfile; size?: number; className?: string }) {
  const bot = profile === null;
  return (
    <span
      aria-hidden
      className={cn("inline-grid shrink-0 place-items-center rounded-[30%] font-semibold", className)}
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.38),
        background: bot ? "#c6ff2e" : profile?.avatar_color ?? "#d6d3c8",
        color: bot ? "#050505" : "#fff",
      }}
    >
      {bot ? <Bot size={size * 0.55} strokeWidth={2.2} /> : initials(profile?.full_name ?? "")}
    </span>
  );
}
