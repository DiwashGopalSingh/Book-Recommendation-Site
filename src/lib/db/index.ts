import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { drizzle as postgresDrizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import path from "path";

async function openDatabase() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (url) {
    return postgresDrizzle(postgres(url, { max: 1, prepare: false }), { schema });
  }
  if (process.env.VERCEL === "1") {
    throw new Error("Connect a PostgreSQL database and set DATABASE_URL for this Vercel deployment.");
  }
  const client = new PGlite(path.join(process.cwd(), ".pglite_data"));
  await client.waitReady;
  return drizzle(client, { schema });
}

const globalForDb = globalThis as typeof globalThis & {
  padhanteDatabase?: ReturnType<typeof openDatabase>;
};

// Route imports also run in build workers. Open the store on the first query.
export function getDatabaseConnection() {
  return globalForDb.padhanteDatabase ??= openDatabase().catch((error) => {
    delete globalForDb.padhanteDatabase;
    throw error;
  });
}

export function getDatabase(): Promise<PgDatabase<PgQueryResultHKT, typeof schema>> {
  return getDatabaseConnection();
}

export * from "./schema";
