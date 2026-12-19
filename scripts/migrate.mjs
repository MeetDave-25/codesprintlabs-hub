// Applies db/schema.sql to DATABASE_URL (reads .env.local if present).
import { Pool } from "@neondatabase/serverless";
import { existsSync, readFileSync } from "node:fs";

if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split("\n")) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
try {
  await pool.query(readFileSync("db/schema.sql", "utf8"));
  const { rows } = await pool.query(
    "select table_name from information_schema.tables where table_schema = 'public' order by 1",
  );
  console.log("✔ Schema applied. Tables:", rows.map((r) => r.table_name).join(", "));
} catch (err) {
  console.error("✖ Migration failed:", err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
