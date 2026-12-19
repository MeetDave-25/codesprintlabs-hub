import type { MetadataRoute } from "next";

/** Makes the hub an installable app (home screen / desktop), needed for push on iPhone. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/hub",
    name: "CodeSprint Labs Intern Hub",
    short_name: "Intern Hub",
    description: "Daily reports, tasks and team chat for CodeSprint Labs interns and mentors.",
    start_url: "/hub",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f4f2eb",
    theme_color: "#050505",
    categories: ["productivity", "education", "business"],
    icons: [
      { src: "/icons/192", sizes: "192x192", type: "image/png" },
      { src: "/icons/512", sizes: "512x512", type: "image/png" },
      { src: "/icons/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Long-press the app icon for these.
    shortcuts: [
      { name: "Submit daily report", short_name: "Report", url: "/hub/reports", icons: [{ src: "/icons/96", sizes: "96x96", type: "image/png" }] },
      { name: "Chat", short_name: "Chat", url: "/hub/chat", icons: [{ src: "/icons/96", sizes: "96x96", type: "image/png" }] },
      { name: "Task board", short_name: "Tasks", url: "/hub/tasks", icons: [{ src: "/icons/96", sizes: "96x96", type: "image/png" }] },
    ],
  };
}
