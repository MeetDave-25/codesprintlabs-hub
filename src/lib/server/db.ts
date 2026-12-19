import "server-only";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

let _sql: NeonQueryFunction<false, false> | null = null;

/** Neon serverless (HTTP) client. Use as a tagged template: sql`select ... ${value}`. */
export function db(): NeonQueryFunction<false, false> {
  if (!_sql) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    _sql = neon(url);
  }
  return _sql;
}

/** Public columns of a user (never select password_hash into responses). */
export const USER_COLUMNS = "id, email, full_name, role, status, title, avatar_color, created_at";
