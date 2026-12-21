import { api, clearApiCache } from "@/lib/api-client";
import { currentEndpoint } from "@/lib/push-client";

export async function logout() {
  const endpoint = await currentEndpoint();
  await api("/api/auth/logout", { method: "POST", body: { endpoint } }).catch(() => {});
  clearApiCache();
  window.location.href = "/login";
}
