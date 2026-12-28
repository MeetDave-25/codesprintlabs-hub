/** Browser side of Web Push: service worker, permission and subscription. */
import { api, dueToday } from "./api-client";

export type PushState =
  | "unsupported" // browser can't do push
  | "ios-install" // iPhone/iPad: works only after "Add to Home Screen"
  | "denied" // the person blocked notifications in browser settings
  | "off" // allowed but not subscribed yet / not asked yet
  | "on"; // this device gets notifications

export function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

function supported() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return Promise.resolve(null);
  return navigator.serviceWorker.register("/sw.js").catch(() => null);
}

async function currentSubscription() {
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

/** This device's push endpoint, if it has one (sent on sign-out so pushes stop). */
export async function currentEndpoint(): Promise<string | null> {
  if (!supported()) return null;
  return (await currentSubscription().catch(() => null))?.endpoint ?? null;
}

export async function getPushState(): Promise<PushState> {
  if (!supported()) return isIos() && !isStandalone() ? "ios-install" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission !== "granted") return "off";
  return (await currentSubscription()) ? "on" : "off";
}

function keyBytes(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function subscribe(vapidKey: string) {
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await registerServiceWorker());
  if (!reg) throw new Error("Couldn't start the notification service in this browser");
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidKey) }));
  await api("/api/notifications/subscribe", { body: sub.toJSON() });
}

/** Ask for permission (must run from a tap/click) and register this device. */
export async function enablePush(vapidKey: string | null): Promise<PushState> {
  if (!supported()) return getPushState();
  if (!vapidKey) throw new Error("Notifications aren't set up on the server yet");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "off";
  await subscribe(vapidKey);
  return "on";
}

export async function disablePush(): Promise<PushState> {
  const sub = await currentSubscription();
  if (sub) {
    await api("/api/notifications/subscribe", { method: "DELETE", body: { endpoint: sub.endpoint } }).catch(() => {});
    await sub.unsubscribe();
  }
  return getPushState();
}

/** On every visit: keep this device linked to whoever is signed in (no prompt). */
export async function syncPush(vapidKey: string | null) {
  if (!vapidKey || !supported() || Notification.permission !== "granted") return;
  // The server already knows this device: telling it once a day is enough.
  const endpoint = await currentEndpoint();
  if (endpoint && !dueToday("push", endpoint)) return;
  await subscribe(vapidKey).catch(() => {});
}
