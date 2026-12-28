/** Says the server is up. The host checks this before it sends people to a new version (no database, so it can't fail for other reasons). */
export function GET() {
  return Response.json({ ok: true });
}
