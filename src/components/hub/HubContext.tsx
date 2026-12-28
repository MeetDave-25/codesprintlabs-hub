"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api, cached, outdated, prefetch, setLiveUp, updateCached, xpOutdated } from "@/lib/api-client";
import { mergeLive } from "@/components/chat/useSend";
import { type NotifyPrefs, withDefaults } from "@/lib/notify";
import { registerServiceWorker, syncPush } from "@/lib/push-client";
import type { Channel, Message, Profile, Sprint } from "@/lib/types";

type Listener = (m: Message) => void;
/** Everyone sprinting right now, and the server's time. */
type SprintNews = { live: Sprint[]; now: string };

/**
 * Kinds of data the live stream says to re-fetch. Interns only hear about their own reports and tasks.
 * "xp": the leaderboard. "sprints": anyone's sprint. "mySprint": my own (my tracked time changed).
 */
export type LiveKind = "tasks" | "reports" | "channels" | "users" | "sprints" | "mySprint" | "kudos" | "xp";
const LIVE_KINDS: LiveKind[] = ["tasks", "reports", "channels", "users", "sprints", "mySprint", "kudos", "xp"];

/** How long to wait before re-fetching (ms). My own things: at once. Others': spread out, so 40 hubs don't ask in the same second. */
function reloadDelay(kind: LiveKind, mine: boolean) {
  if (mine) return 250;
  return kind === "xp" ? 5000 + Math.random() * 55_000 : 250 + Math.random() * 2500;
}
type LiveVersions = Record<LiveKind, number>;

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
  /** Subscribe to new / edited / deleted messages from the live stream. */
  onMessage: (fn: Listener) => () => void;
  /** Subscribe to who is sprinting, sent along with every sprint change. */
  onSprints: (fn: (news: SprintNews) => void) => () => void;
  /** Bumps whenever that kind of data changes anywhere: add it to an effect's deps to re-fetch. */
  live: LiveVersions;
  /** People with the hub open right now. */
  online: Set<string>;
  /** Notification settings (what to pop up / push) and the server's push key. */
  prefs: NotifyPrefs;
  vapidKey: string | null;
  updatePrefs: (changes: Partial<NotifyPrefs>) => Promise<void>;
  /** Is this conversation open on screen right now? */
  isActiveChannel: (id: string) => boolean;
  /** The thread open on screen (its first message's id), if any. */
  setActiveThread: (id: string | null) => void;
  isActiveThread: (id: string) => boolean;
  channelLabel: (c: Channel) => string;
  dmPartner: (c: Channel) => Profile | undefined;
}

/** What /api/boot returns for an approved account. */
export interface Boot {
  user: Profile;
  users?: Profile[];
  channels?: Channel[];
  notifications?: { prefs: NotifyPrefs; vapidKey: string | null; devices: number };
}

const HubContext = createContext<HubState | null>(null);

export const messagesPath = (channelId: string) => `/api/channels/${channelId}/messages`;
type MessagesRes = { messages: Message[]; hasMore: boolean };
type ThreadRes = { parent: Message; replies: Message[] };

/** Conversations with the latest activity first. */
function recentConversations(channels: Channel[], n: number) {
  return [...channels]
    .filter((c) => c.last)
    .sort((a, b) => (b.last?.created_at ?? "").localeCompare(a.last?.created_at ?? ""))
    .slice(0, n)
    .map((c) => c.id);
}

/** A live message also updates cached conversations/threads, so they open already current. */
function keepCacheCurrent(m: Message, meId: string) {
  if (!m.parent_id) {
    updateCached<MessagesRes>(messagesPath(m.channel_id), (d) => ({ ...d, messages: mergeLive(d.messages, m, meId).slice(-80), hasMore: d.hasMore || d.messages.length >= 80 }));
    updateCached<ThreadRes>(`/api/messages/${m.id}/thread`, (d) => (m.deleted ? d : { ...d, parent: m }));
  } else {
    updateCached<ThreadRes>(`/api/messages/${m.parent_id}/thread`, (d) => ({ ...d, replies: mergeLive(d.replies, m, meId) }));
  }
}

/** Start loading a conversation before it's opened (finger down / hover on its row). */
export function warmConversation(channelId: string) {
  prefetch([messagesPath(channelId)]);
}

export function useHub(): HubState {
  const ctx = useContext(HubContext);
  if (!ctx) throw new Error("useHub must be used inside <HubProvider>");
  return ctx;
}

export function HubProvider({ boot, children }: { boot: Boot; children: React.ReactNode }) {
  const initialMe = boot.user;
  const [me, setMe] = useState(initialMe);
  const [profiles, setProfiles] = useState<Profile[]>(boot.users ?? []);
  const [channels, setChannels] = useState<Channel[]>(boot.channels ?? []);
  const [unread, setUnread] = useState<Set<string>>(new Set());
  const [live, setLive] = useState(() => Object.fromEntries(LIVE_KINDS.map((k) => [k, 0])) as LiveVersions);
  const [online, setOnline] = useState<Set<string>>(() => new Set([initialMe.id]));
  const [prefs, setPrefs] = useState<NotifyPrefs>(() => boot.notifications?.prefs ?? withDefaults({}));
  const [vapidKey, setVapidKey] = useState<string | null>(boot.notifications?.vapidKey ?? null);
  const activeRef = useRef<string | null>(null);
  const threadRef = useRef<string | null>(null);
  const listeners = useRef(new Set<Listener>());
  const sprintListeners = useRef(new Set<(news: SprintNews) => void>());
  const channelIds = useRef(new Set<string>((boot.channels ?? []).map((c) => c.id)));

  // A fresher /api/boot arrived (the first paint may have come from the cache): adopt it.
  const [seenBoot, setSeenBoot] = useState(boot);
  if (boot !== seenBoot) {
    setSeenBoot(boot);
    setMe(boot.user);
    if (boot.users) setProfiles(boot.users);
    if (boot.channels) setChannels(boot.channels);
    if (boot.notifications) {
      setPrefs(boot.notifications.prefs);
      setVapidKey(boot.notifications.vapidKey);
    }
  }
  useEffect(() => {
    channelIds.current = new Set(channels.map((c) => c.id));
  }, [channels]);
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

  // Keep this device's push subscription linked to me (settings came with /api/boot).
  useEffect(() => {
    registerServiceWorker();
  }, []);
  useEffect(() => {
    if (vapidKey) syncPush(vapidKey);
  }, [vapidKey]);

  const updatePrefs = useCallback(async (changes: Partial<NotifyPrefs>) => {
    setPrefs((p) => ({ ...p, ...changes })); // instant toggle, server confirms
    const r = await api<{ prefs: NotifyPrefs }>("/api/notifications", { method: "PATCH", body: { prefs: changes } });
    setPrefs(r.prefs);
  }, []);

  const isActiveChannel = useCallback((id: string) => activeRef.current === id, []);
  const isActiveThread = useCallback((id: string) => threadRef.current === id, []);
  const setActiveThread = useCallback((id: string | null) => {
    threadRef.current = id;
  }, []);

  // First time on this device: warm the cache for the screens people open most, once the hub is idle
  // (tasks, team, and the most recent conversations), so they open instantly. Later there's a copy already.
  const [recentChats] = useState(() => recentConversations(boot.channels ?? [], 3));
  useEffect(() => {
    const t = setTimeout(() => {
      prefetch(["/api/tasks", "/api/gamification", "/api/kudos", ...recentChats.map(messagesPath)].filter((p) => !cached(p)));
    }, 2500);
    return () => clearTimeout(t);
  }, [recentChats]);

  // Real-time: one Server-Sent Events stream per tab (/api/live) pushes every
  // message change and "re-fetch" pings. If it drops, we reconnect with ?since=
  // so nothing is missed, and a slow fallback poll covers networks that block it.
  const staff = me.role === "admin" || me.role === "mentor";
  useEffect(() => {
    let since: string | null = new Date(Date.now() - 15_000).toISOString();
    let es: EventSource | null = null;
    let connected = false;
    let everConnected = false;
    let stopped = false;
    let failures = 0;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const bumpTimers: Partial<Record<LiveKind, ReturnType<typeof setTimeout>>> = {};
    const waiting = new Map<LiveKind, boolean>(); // changed while this tab was in the background

    function dispatch(m: Message) {
      if (seen.current.get(m.id) === m.updated_at) return; // duplicate from catch-up overlap
      const isNew = !seen.current.has(m.id) && !m.edited_at && !m.deleted;
      seen.current.set(m.id, m.updated_at);
      if (seen.current.size > 2000) seen.current.clear();
      listeners.current.forEach((fn) => fn(m));
      keepCacheCurrent(m, me.id);
      if (isNew && !m.parent_id) {
        // Keep the inbox preview current without re-fetching channels.
        setChannels((prev) =>
          prev.map((c) => (c.id === m.channel_id ? { ...c, last: { user_id: m.user_id, body: m.body, created_at: m.created_at } } : c)),
        );
      }
      if (!channelIds.current.has(m.channel_id)) bump("channels", true); // someone opened a DM with me
      // Thread replies don't mark the whole conversation unread (mentions still pop up).
      if (isNew && !m.parent_id && m.channel_id !== activeRef.current && m.user_id !== me.id) {
        setUnread((prev) => (prev.has(m.channel_id) ? prev : new Set(prev).add(m.channel_id)));
      }
    }

    const soon = new Set<LiveKind>(); // waiting for a quick re-fetch already
    function bump(kind: LiveKind, mine: boolean) {
      // Nobody is looking: re-fetch once when the tab is opened again, not on every change.
      if (document.visibilityState !== "visible") {
        waiting.set(kind, mine || !!waiting.get(kind));
        return;
      }
      // Several changes before the re-fetch share it. Mine doesn't wait for a slower one.
      if (bumpTimers[kind] !== undefined && (!mine || soon.has(kind))) return;
      if (mine) soon.add(kind);
      clearTimeout(bumpTimers[kind]);
      bumpTimers[kind] = setTimeout(() => {
        delete bumpTimers[kind];
        soon.delete(kind);
        outdated(kind); // also anything that was asked for while we waited
        if (kind === "channels") refreshChannels().catch(() => {});
        if (kind === "users") refreshProfiles().catch(() => {});
        setLive((prev) => ({ ...prev, [kind]: prev[kind] + 1 }));
      }, reloadDelay(kind, mine));
    }

    function changed(kind: LiveKind, mine: boolean, at?: number) {
      outdated(kind, at);
      bump(kind, mine);
    }

    /** `renewing`: the current stream is about to end. It keeps going until the new one is ready, so nothing is missed. */
    function connect(renewing = false) {
      if (stopped) return;
      clearTimeout(retry);
      const previous = es;
      if (!renewing) previous?.close();
      const source = new EventSource(`/api/live${since ? `?since=${encodeURIComponent(since)}${renewing ? "&renew=1" : ""}` : ""}`);
      es = source;
      source.onmessage = (e) => {
        let ev: {
          t: string; now?: string; m?: Message; online?: string[]; changed?: LiveKind[] | null;
          mine?: boolean; at?: number; live?: Sprint[];
        };
        try {
          ev = JSON.parse(e.data);
        } catch {
          return;
        }
        if (ev.t === "message" && ev.m) dispatch(ev.m);
        else if (ev.t === "ready" || ev.t === "tick") {
          if (ev.t === "ready") {
            if (renewing) previous?.close();
            // Back after an interruption: load what changed meanwhile (everything, if the server can't tell).
            // The very first connect skips this: /api/boot has just loaded it all.
            else if (everConnected) {
              for (const kind of ev.changed ?? LIVE_KINDS) if (LIVE_KINDS.includes(kind)) changed(kind, false, Date.parse(ev.now ?? "") || 0);
              if (ev.changed?.includes("sprints")) changed("mySprint", true);
            } else ev.changed?.forEach((kind) => outdated(kind));
            everConnected = true;
            connected = true;
            failures = 0;
            setLiveUp(true);
          }
          if (ev.now) since = ev.now;
          if (ev.online) {
            const next = ev.online;
            setOnline((prev) => (prev.size === next.length && next.every((x) => prev.has(x)) ? prev : new Set(next)));
          }
        } else if (ev.t === "bye") connect(true);
        else if (ev.t === "blocked") window.location.reload(); // shows why, or the sign-in page
        else if (ev.t === "sprints") {
          const { live, now } = ev;
          if (live && now) sprintListeners.current.forEach((fn) => fn({ live, now }));
          if (ev.mine) changed("mySprint", true, ev.at);
          if (staff || ev.mine) changed("sprints", false, ev.at);
          xpOutdated(ev.at);
        } else if ((LIVE_KINDS as string[]).includes(ev.t)) changed(ev.t as LiveKind, !!ev.mine, ev.at);
      };
      source.onerror = () => {
        // The network dropped, or the server went away (a new version, a problem).
        source.close();
        if (es !== source || stopped) return;
        if (renewing) previous?.close();
        const wasConnected = connected;
        connected = false;
        setLiveUp(false);
        failures = wasConnected ? 0 : failures + 1;
        // Wait longer each time, and not all hubs at the same moment. Always under a minute: a longer
        // pause would count as "hub closed" for a running sprint.
        const wait = wasConnected ? 200 + Math.random() * 1000 : Math.min(1000 * 2 ** failures, 40_000) * (0.75 + Math.random() / 2);
        retry = setTimeout(() => connect(), wait);
      };
    }

    // Fallback: while the stream is down, poll so chat still updates (and 401s redirect to login).
    let pollAfter = 0;
    let pollFailures = 0;
    const fallback = setInterval(async () => {
      if (connected || stopped || document.visibilityState !== "visible" || Date.now() < pollAfter) return;
      try {
        const qs: string = since ? `?since=${encodeURIComponent(since)}` : "";
        const res = await api<{ messages: Message[]; now: string }>(`/api/sync${qs}`);
        since = res.now;
        res.messages.forEach(dispatch);
        pollFailures = 0;
      } catch {
        // offline, or the server has a problem: ask less and less often
        pollFailures++;
        pollAfter = Date.now() + Math.min(10_000 * 2 ** pollFailures, 120_000) - 5000;
      }
    }, 10_000);

    // Phones suspend background tabs: reconnect as soon as the hub is visible again.
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (!connected) connect();
      waiting.forEach((mine, kind) => bump(kind, mine));
      waiting.clear();
    };
    document.addEventListener("visibilitychange", onVisible);
    connect();

    return () => {
      stopped = true;
      clearTimeout(retry);
      clearInterval(fallback);
      Object.values(bumpTimers).forEach(clearTimeout);
      document.removeEventListener("visibilitychange", onVisible);
      es?.close();
      setLiveUp(false);
    };
  }, [me.id, staff, refreshChannels, refreshProfiles]);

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

  const onSprints = useCallback((fn: (news: SprintNews) => void) => {
    sprintListeners.current.add(fn);
    return () => {
      sprintListeners.current.delete(fn);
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
    isStaff: staff,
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
    onSprints,
    live,
    online,
    prefs,
    vapidKey,
    updatePrefs,
    isActiveChannel,
    setActiveThread,
    isActiveThread,
    channelLabel,
    dmPartner,
  };

  return <HubContext.Provider value={value}>{children}</HubContext.Provider>;
}
