// Create (or promote) an approved admin account.
// Usage: ADMIN_EMAIL=... ADMIN_PASSWORD=... ADMIN_NAME="..." node scripts/create-admin.mjs
import { neon } from "@neondatabase/serverless";
import bcrypt from "bcryptjs";
import { existsSync, readFileSync } from "node:fs";

if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split("\n")) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
}
const email = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD ?? "";
const name = process.env.ADMIN_NAME || "Admin";
if (!email || password.length < 8) {
  console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD (8+ chars)");
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL);
const before = await sql`select email, role, status from users order by created_at`;
console.log("Existing users:", before.length ? before : "none");

const hash = await bcrypt.hash(password, 10);
const [u] = await sql`
  insert into users (email, password_hash, full_name, role, status, avatar_color)
  values (${email}, ${hash}, ${name}, 'admin', 'approved', '#6a45f5')
  on conflict ((lower(email))) do update
    set password_hash = excluded.password_hash, role = 'admin', status = 'approved'
  returning id, email, full_name, role, status`;
console.log("Admin ready:", u);
console.log("Password check:", await bcrypt.compare(password, hash) ? "OK" : "FAILED");
