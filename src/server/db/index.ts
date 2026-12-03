import "server-only";
import { createDb, type Db } from "./client";
import { env } from "../env";

const g = globalThis as unknown as { __clDb?: Promise<Db> };

/** Process-wide database handle. Survives Next.js dev hot reloads. */
export function getDb(): Promise<Db> {
  g.__clDb ??= createDb({ databaseUrl: env.DATABASE_URL, pgliteDir: env.PGLITE_DIR }).catch((e) => {
    g.__clDb = undefined; // don't cache a failed connection; retry on the next request
    throw e;
  });
  return g.__clDb;
}

export * as t from "./schema";
