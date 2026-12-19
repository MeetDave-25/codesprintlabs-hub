import { api } from "@/lib/api-client";

export async function logout() {
  await api("/api/auth/logout", { method: "POST" }).catch(() => {});
  window.location.href = "/login";
}
