"use client";

import { useCallback } from "react";
import { api } from "@/lib/api-client";
import type { Message } from "@/lib/types";

let tempSeq = 0; // ids for not-yet-saved messages

export const byCreated = (a: Message, b: Message) => a.created_at.localeCompare(b.created_at);

/** Drop the first still-sending placeholder with this text (its saved copy just arrived). */
export function withoutPlaceholder(list: Message[], body: string) {
  const i = list.findIndex((x) => x.pending && x.body === body);
  return i < 0 ? list : [...list.slice(0, i), ...list.slice(i + 1)];
}

/** Merge a live message into a list (insert, update, or drop if deleted). */
export function mergeLive(prev: Message[], m: Message, meId: string) {
  if (m.deleted) return prev.filter((x) => x.id !== m.id);
  const i = prev.findIndex((x) => x.id === m.id);
  if (i >= 0) {
    const next = prev.slice();
    next[i] = m;
    return next;
  }
  // My own message can arrive live before the send request returns: swap out its placeholder.
  const rest = m.user_id === meId ? withoutPlaceholder(prev, m.body) : prev;
  return [...rest, m].sort(byCreated);
}

type SetMessages = (fn: (prev: Message[] | null) => Message[] | null) => void;

/**
 * Optimistic sending: the message shows instantly (faded), turns solid when saved,
 * and offers "Try again" if saving fails.
 */
export function useSend(channelId: string, parentId: string | null, meId: string, setMessages: SetMessages) {
  const deliver = useCallback(
    async (temp: Message) => {
      try {
        const { message } = await api<{ message: Message }>(`/api/channels/${channelId}/messages`, {
          body: { body: temp.body, parent_id: parentId },
        });
        setMessages((prev) => {
          if (!prev) return prev;
          const rest = prev.filter((x) => x.id !== temp.id);
          return rest.some((x) => x.id === message.id) ? rest : [...rest, message].sort(byCreated);
        });
      } catch {
        setMessages((prev) => prev?.map((x) => (x.id === temp.id ? { ...x, pending: false, failed: true } : x)) ?? prev);
      }
    },
    [channelId, parentId, setMessages],
  );

  const send = useCallback(
    (body: string) => {
      const now = new Date().toISOString();
      const temp: Message = {
        id: `tmp-${++tempSeq}`,
        channel_id: channelId,
        user_id: meId,
        parent_id: parentId,
        body,
        created_at: now,
        edited_at: null,
        updated_at: now,
        pending: true,
      };
      setMessages((prev) => (prev ? [...prev, temp] : prev));
      deliver(temp);
    },
    [channelId, parentId, meId, setMessages, deliver],
  );

  const retry = useCallback(
    (m: Message) => {
      const again = { ...m, pending: true, failed: false };
      setMessages((prev) => prev?.map((x) => (x.id === m.id ? again : x)) ?? prev);
      deliver(again);
    },
    [setMessages, deliver],
  );

  return { send, retry };
}
