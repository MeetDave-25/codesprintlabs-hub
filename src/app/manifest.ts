import type { MetadataRoute } from "next";

/** Lets people install the hub on their phone's home screen (needed for push on iPhone). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CodeSprint Labs Intern Hub",
    short_name: "Intern Hub",
    description: "Daily reports, tasks and team chat for CodeSprint Labs interns and mentors.",
    start_url: "/hub",
    scope: "/",
    display: "standalone",
    background_color: "#f4f2eb",
    theme_color: "#050505",
    icons: [
      { src: "/icons/192", sizes: "192x192", type: "image/png" },
      { src: "/icons/512", sizes: "512x512", type: "image/png" },
      { src: "/icons/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
