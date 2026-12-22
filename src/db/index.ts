import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite, type PgliteDatabase } from "drizzle-orm/pglite";
import { drizzle as drizzleNodePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { attachDatabasePool } from "@vercel/functions";
import { parseEnv } from "@neon/env";
import path from "node:path";
import fs from "node:fs";
import neonConfig from "../../neon";
import * as schema from "./schema";
import { ensureSchemaSQL } from "./bootstrap";

export type AppDatabase =
  | NodePgDatabase<typeof schema>
  | PgliteDatabase<typeof schema>;

type GlobalDbState = {
  db?: AppDatabase;
  pool?: Pool;
  initPromise?: Promise<AppDatabase>;
};

const globalForDb = globalThis as unknown as { __actionhubDb?: GlobalDbState };
if (!globalForDb.__actionhubDb) {
  globalForDb.__actionhubDb = {};
}

async function createDbInstance(): Promise<AppDatabase> {
  const rawDatabaseUrl = process.env.DATABASE_URL?.trim();

  if (rawDatabaseUrl && !rawDatabaseUrl.startsWith("pglite://")) {
    // Validate & resolve Neon's pooled DATABASE_URL via @neon/env against neon.ts
    const { postgres: neonPg } = parseEnv(neonConfig, ["DATABASE_URL"]);
    const connectionString = neonPg.databaseUrl;

    const pool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 10_000,
    });
    attachDatabasePool(pool);
    globalForDb.__actionhubDb!.pool = pool;

    return drizzleNodePg(pool, { schema });
  }

  const configuredDir =
    rawDatabaseUrl?.startsWith("pglite://")
      ? rawDatabaseUrl.replace("pglite://", "")
      : process.env.PGLITE_DATA_DIR || "./.data/actionhub-pg";

  const resolvedDir = path.isAbsolute(configuredDir)
    ? configuredDir
    : path.resolve(/*turbopackIgnore: true*/ process.cwd(), configuredDir);

  fs.mkdirSync(resolvedDir, { recursive: true });

  const pglite = new PGlite(resolvedDir);
  await pglite.waitReady;
  await pglite.exec(ensureSchemaSQL);

  return drizzlePglite(pglite, { schema });
}

export async function getDb(): Promise<AppDatabase> {
  const state = globalForDb.__actionhubDb!;
  if (state.db) return state.db;

  if (!state.initPromise) {
    state.initPromise = createDbInstance()
      .then((instance) => {
        state.db = instance;
        return instance;
      })
      .catch((err) => {
        state.initPromise = undefined;
        throw err;
      });
  }

  return state.initPromise;
}
