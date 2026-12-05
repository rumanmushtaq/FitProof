/**
 * Apply SQL migrations in ./drizzle to the database at DATABASE_URL (production / Docker).
 * Local dev with PGlite migrates automatically on first request.
 * Vercel runs this before every build (the "vercel-build" script), so a deploy whose code
 * needs a new table fails instead of going live without it.
 */
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required");
  const pool = new Pool({ connectionString: url });
  await migrate(drizzle(pool), { migrationsFolder: "./drizzle" });
  await pool.end();
  console.log("migrations applied");
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
