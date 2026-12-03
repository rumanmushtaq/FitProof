import path from "node:path";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import * as schema from "./schema";

export type Db = ReturnType<typeof drizzlePglite<typeof schema>>;

const MIGRATIONS = path.join(process.cwd(), "drizzle");

/**
 * DATABASE_URL set  -> node-postgres pool (migrations run via `npm run db:migrate`).
 * DATABASE_URL unset -> embedded PGlite (real Postgres + pgvector), migrated on boot.
 * pgliteDir "memory://" gives an in-memory database (tests).
 */
export async function createDb(opts: { databaseUrl?: string; pgliteDir: string }): Promise<Db> {
  if (opts.databaseUrl) {
    const { Pool } = await import("pg");
    const pool = new Pool({ connectionString: opts.databaseUrl, max: 10 });
    return drizzlePg(pool, { schema }) as unknown as Db;
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { vector } = await import("@electric-sql/pglite-pgvector");
  const dataDir = opts.pgliteDir === "memory://" ? undefined : path.resolve(opts.pgliteDir);
  if (dataDir) (await import("node:fs")).mkdirSync(dataDir, { recursive: true });
  const pgOpts = { extensions: { vector } };
  // note: PGlite(undefined, opts) ignores opts, so branch explicitly
  const client = dataDir ? new PGlite(dataDir, pgOpts) : new PGlite(pgOpts);
  const db = drizzlePglite(client, { schema });
  await migratePglite(db, { migrationsFolder: MIGRATIONS });
  return db;
}
