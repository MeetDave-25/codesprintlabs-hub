import { Fragment } from "react";
import type { Profile } from "@/lib/types";

const TOKEN_RE = /(https?:\/\/[^\s]+|<@[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}>)/gi;

/** Plain text with clickable links and @mention chips (mine highlighted). */
export function RichText({
  text,
  profileMap,
  meId,
}: {
  text: string;
  profileMap?: Map<string, Profile>;
  meId?: string;
}) {
  return (
    <>
      {text.split(TOKEN_RE).map((part, i) => {
        if (i % 2 === 0) return <Fragment key={i}>{part}</Fragment>;
        if (part.startsWith("<@")) {
          const id = part.slice(2, -1).toLowerCase();
          const name = profileMap?.get(id)?.full_name ?? "someone";
          return (
            <span
              key={i}
              className={
                id === meId
                  ? "rounded-md bg-lime px-1 font-semibold whitespace-nowrap text-ink"
                  : "rounded-md bg-cyan/25 px-1 font-semibold whitespace-nowrap text-ink"
              }
            >
              @{name}
            </span>
          );
        }
        return (
          <a key={i} href={part} target="_blank" rel="noreferrer noopener" className="break-all underline decoration-lime decoration-2 underline-offset-2 hover:bg-lime">
            {part}
          </a>
        );
      })}
    </>
  );
}
