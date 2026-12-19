"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/client-api";
import type { Channel, Message, Profile } from "@/lib/types";

type Listener = (m: Message) => void;

interface HubState {
  me: Profile;
  isStaff: boolean;
  isAdmin: boolean;
  profiles: Profile[];
  profileMap: Map<string, Profile>;
  channels: Channel[];
  unread: Set<string>;
  setActiveChannel: (id: string | null) => void;
  refreshChannels: () => Promise<void>;
  refreshProfiles: () => Promise<void>;
  setMe: (p: Profile) => void;
  /** Subscribe to new / edited / deleted messages from the poller. */
  onMessage: (fn: Listener) => () => void;
  channelLabel: (c: Channel) => string;
  dmPartner: (c: Channel) => Profile | undefined;
}

const HubContext = createContext<HubState | null>(null);
const POLL_MS = 3000;

export function useHub(): HubState {
  const ctx = useContext(HubContext);
  if (!ctx) throw new Error("useHub must be used inside <HubProvider>");
  return ctx;
}

export function HubProvider({ me: initialMe, children }: { me: Profile; children: React.ReactNode }) {
  const [me, setMe] = useState(initialMe);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [unread, setUnread] = useState<Set<string>>(new Set());
  const activeRef = useRef<string | null>(null);
  const listeners = useRef(new Set<Listener>());
  const channelIds = useRef(new Set<string>());
  const seen = useRef(new Map<string, string>()); // message id → updated_at already dispatched

  const refreshProfiles = useCallback(async () => {
    const { users } = await api<{ users: Profile[] }>("/api/users");
    setProfiles(users);
  }, []);

  const refreshChannels = useCallback(async () => {
    const { channels } = await api<{ channels: Channel[] }>("/api/channels");
    setChannels(channels);
    channelIds.current = new Set(channels.map((c) => c.id));
  }, []);

  useEffect(() => {
    api<{ users: Profile[] }>("/api/users").then(({ users }) => setProfiles(users)).catch(() => {});
    api<{ channels: Channel[] }>("/api/channels")
      .then(({ channels }) => {
        setChannels(channels);
        channelIds.current = new Set(channels.map((c) => c.id));
      })
      .catch(() => {});
  }, []);

  // Poll for chat changes (new / edited / deleted messages) in every channel I can see.
  useEffect(() => {
    let since: string | null = null;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;

    async function tick() {
      if (stopped) return;
      if (document.visibilityState === "visible" || since === null) {
        try {
          const qs: string = since ? `?since=${encodeURIComponent(since)}` : "";
          const res = await api<{ messages: Message[]; now: string }>(`/api/sync${qs}`);
          since = res.now;
          let newChannel = false;
          for (const m of res.messages) {
            if (seen.current.get(m.id) === m.updated_at) continue; // overlap window duplicate
            const isNew = !seen.current.has(m.id) && !m.edited_at && !m.deleted;
            seen.current.set(m.id, m.updated_at);
            listeners.current.forEach((fn) => fn(m));
            if (!channelIds.current.has(m.channel_id)) newChannel = true;
            if (isNew && m.channel_id !== activeRef.current && m.user_id !== me.id) {
              setUnread((prev) => (prev.has(m.channel_id) ? prev : new Set(prev).add(m.channel_id)));
            }
          }
          if (seen.current.size > 2000) seen.current.clear();
          if (newChannel) refreshChannels().catch(() => {}); // someone opened a DM with me
        } catch {
          // network hiccup — try again next tick
        }
      }
      timer = setTimeout(tick, POLL_MS);
    }
    tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [me.id, refreshChannels]);

  const setActiveChannel = useCallback((id: string | null) => {
    activeRef.current = id;
    if (id) {
      setUnread((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }, []);

  const onMessage = useCallback((fn: Listener) => {
    listeners.current.add(fn);
    return () => {
      listeners.current.delete(fn);
    };
  }, []);

  const profileMap = useMemo(() => {
    const map = new Map(profiles.map((p) => [p.id, p]));
    map.set(me.id, me);
    return map;
  }, [profiles, me]);

  const dmPartner = useCallback(
    (c: Channel) => {
      const others = (c.channel_members ?? []).map((m) => m.user_id).filter((id) => id !== me.id);
      return profileMap.get(others[0] ?? me.id);
    },
    [profileMap, me.id],
  );

  const channelLabel = useCallback(
    (c: Channel) => {
      if (!c.is_dm) return `# ${c.name}`;
      const p = dmPartner(c);
      if (!p) return "Direct message";
      return p.id === me.id ? `${p.full_name} (you)` : p.full_name;
    },
    [dmPartner, me.id],
  );

  const value: HubState = {
    me,
    isStaff: me.role === "admin" || me.role === "mentor",
    isAdmin: me.role === "admin",
    profiles,
    profileMap,
    channels,
    unread,
    setActiveChannel,
    refreshChannels,
    refreshProfiles,
    setMe,
    onMessage,
    channelLabel,
    dmPartner,
  };

  return <HubContext.Provider value={value}>{children}</HubContext.Provider>;
}
