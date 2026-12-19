import { ImageResponse } from "next/og";

/** App icon (CodeSprint Labs mark) as PNG, for the home-screen app and notifications. */
const SIZES = new Set([72, 96, 180, 192, 512]);

export async function GET(_req: Request, ctx: RouteContext<"/icons/[size]">) {
  const size = Number((await ctx.params).size);
  if (!SIZES.has(size)) return new Response("Not found", { status: 404 });
  // Small monochrome "badge" icon for Android's status bar: glyph only, on transparent.
  const badge = size === 72;
  const glyph = Math.round(size * (badge ? 0.8 : 0.56));
  const res = new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center",
          background: badge ? "transparent" : "#050505",
        }}
      >
        <svg width={glyph} height={glyph} viewBox="0 0 24 24" fill="none">
          <path d="M9 7l-5 5 5 5" stroke={badge ? "#ffffff" : "#c6ff2e"} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M13 8h7M13 12h5M13 16h3" stroke={badge ? "#ffffff" : "#c6ff2e"} strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
  res.headers.set("Cache-Control", "public, max-age=604800, immutable");
  return res;
}
