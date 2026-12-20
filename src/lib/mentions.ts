import type { Profile } from "./types";

/** Mentions are stored as <@user-uuid> so they survive renames; people type and see @Full Name. */
export const MENTION_RE = /<@([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})>/gi;

/** Stored text → what you'd type: <@id> → @Full Name. */
export function decodeMentions(text: string, profileMap: Map<string, Profile>) {
  return text.replace(MENTION_RE, (_, id: string) => `@${profileMap.get(id.toLowerCase())?.full_name ?? "someone"}`);
}

/** Typed text → stored text: @Full Name (longest names first) → <@id>. */
export function encodeMentions(text: string, people: Profile[]) {
  if (!text.includes("@")) return text;
  const byLength = [...people].filter((p) => p.full_name).sort((a, b) => b.full_name.length - a.full_name.length);
  let out = text;
  for (const p of byLength) {
    const escaped = p.full_name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`(^|[^\\w<])@${escaped}(?![\\w])`, "g"), `$1<@${p.id}>`);
  }
  return out;
}

export const mentionsUser = (text: string, userId: string) => text.toLowerCase().includes(`<@${userId.toLowerCase()}>`);
