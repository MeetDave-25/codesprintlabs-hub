import { Bot } from "lucide-react";
import type { Profile } from "@/lib/types";
import { cn, initials } from "@/lib/utils";

type AvatarProfile = Pick<Profile, "full_name" | "avatar_color"> | null | undefined;

/**
 * Rounded-square initials avatar. Pass `profile={null}` for the report bot.
 * `online` adds a presence dot (true = here now, false = away, undefined = no dot).
 */
export function Avatar({
  profile,
  size = 36,
  className,
  online,
}: {
  profile: AvatarProfile;
  size?: number;
  className?: string;
  online?: boolean;
}) {
  const bot = profile === null;
  const face = (
    <span
      aria-hidden
      className={cn("inline-grid shrink-0 place-items-center rounded-[30%] font-semibold", online === undefined && className)}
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
  if (online === undefined) return face;
  const dot = Math.max(8, Math.round(size * 0.3));
  return (
    <span className={cn("relative inline-flex shrink-0", className)}>
      {face}
      <span
        className={cn("absolute rounded-full ring-2 ring-paper", online ? "bg-emerald-500" : "border-2 border-faint bg-paper")}
        style={{ width: dot, height: dot, right: -2, bottom: -2 }}
        title={online ? "Active now" : "Away"}
      />
    </span>
  );
}
