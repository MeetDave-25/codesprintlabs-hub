/**
 * Small fetch wrapper for the browser: JSON in, JSON out, throws on error.
 *
 * GET responses are also kept in a cache (memory + localStorage), so a screen can paint
 * instantly from what it showed last time (`cached(path)`) while the fresh copy loads.
 * The cache belongs to one account: it's wiped on sign-out, on 401 and when someone
 * else signs in on this device.
 */

const PREFIX = "hub-cache:v1:";
const OWNER = "hub-cache:owner";
const MAX_BYTES = 400_000; // don't store huge responses
const NO_CACHE = ["/api/sync", "/api/live", "/api/auth"];
const memory = new Map<string, unknown>();
const fetchedAt = new Map<string, number>(); // when each path last arrived fresh (this page load)

const storage = () => (typeof window === "undefined" ? null : window.localStorage);

const inFlight = new Map<string, Promise<unknown>>();

export function api<T = unknown>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const method = init?.method ?? (init?.body !== undefined ? "POST" : "GET");
  if (method !== "GET") return request<T>(path, method, init);
  // Two screens asking for the same thing at the same moment share one request.
  const pending = inFlight.get(path);
  if (pending) return pending as Promise<T>;
  const p = request<T>(path, method, init).finally(() => inFlight.delete(path));
  inFlight.set(path, p);
  return p;
}

async function request<T>(path: string, method: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: init?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    clearApiCache();
    if (typeof window !== "undefined" && window.location.pathname.startsWith("/hub")) window.location.href = "/login";
  }
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`);
  if (method === "GET") remember(path, data);
  return data as T;
}

/** What `path` returned last time, if we still have it. */
export function cached<T>(path: string): T | undefined {
  if (memory.has(path)) return memory.get(path) as T;
  try {
    const raw = storage()?.getItem(PREFIX + path);
    if (!raw) return undefined;
    const data = JSON.parse(raw) as T;
    memory.set(path, data);
    return data;
  } catch {
    return undefined;
  }
}

function remember(path: string, data: unknown) {
  if (NO_CACHE.some((p) => path.startsWith(p))) return;
  memory.set(path, data);
  fetchedAt.set(path, Date.now());
  try {
    const raw = JSON.stringify(data);
    if (raw.length <= MAX_BYTES) storage()?.setItem(PREFIX + path, raw);
  } catch {
    // storage full or blocked (private mode): memory cache still works
  }
}

/** Warm the cache for screens the user is likely to open next (errors ignored). */
export function prefetch(paths: string[]) {
  for (const p of paths) {
    if (Date.now() - (fetchedAt.get(p) ?? 0) < 30_000) continue; // a screen just loaded it
    api(p).catch(() => {});
  }
}

/** Make sure the cache belongs to this account; wipe it if someone else signed in. */
export function claimApiCache(userId: string) {
  const s = storage();
  if (!s) return;
  if (s.getItem(OWNER) !== userId) {
    clearApiCache();
    s.setItem(OWNER, userId);
  }
}

export function clearApiCache() {
  memory.clear();
  fetchedAt.clear();
  const s = storage();
  if (!s) return;
  try {
    for (const key of Object.keys(s)) if (key.startsWith(PREFIX) || key === OWNER) s.removeItem(key);
  } catch {
    // ignore
  }
}
