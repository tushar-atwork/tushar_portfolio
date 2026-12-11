import "server-only";
import { MongoClient, type Db } from "mongodb";
import { attachDatabasePool } from "@vercel/functions";
import { parseEnvSubset } from "../env.ts";

/**
 * One MongoClient per runtime instance, reused across invocations (and across
 * HMR reloads in dev) via globalThis. On Vercel, attachDatabasePool lets the
 * platform close idle pooled connections before a Fluid instance is suspended.
 * A failed connection attempt is NOT cached, so the next call retries.
 */

type Cache = { client?: MongoClient; promise?: Promise<MongoClient> };
const globalCache = globalThis as typeof globalThis & { __mongoCache?: Cache };
const cache: Cache = (globalCache.__mongoCache ??= {});

export const CLIENT_OPTIONS = {
  maxPoolSize: 5,
  minPoolSize: 0,
  maxIdleTimeMS: 60_000,
  serverSelectionTimeoutMS: 5_000,
  connectTimeoutMS: 5_000,
  socketTimeoutMS: 20_000,
} as const;

export function getMongoClient(): Promise<MongoClient> {
  if (cache.promise) return cache.promise;
  const { MONGODB_URI } = parseEnvSubset(["MONGODB_URI"], process.env);
  const client = new MongoClient(MONGODB_URI, { ...CLIENT_OPTIONS });
  if (process.env.VERCEL === "1") attachDatabasePool(client);
  const promise = client.connect().then(
    () => {
      cache.client = client;
      return client;
    },
    (error: unknown) => {
      cache.promise = undefined;
      void client.close().catch(() => undefined);
      throw error;
    },
  );
  cache.promise = promise;
  return promise;
}

export async function getDb(): Promise<Db> {
  const { MONGODB_DB } = parseEnvSubset(["MONGODB_DB"], process.env);
  return (await getMongoClient()).db(MONGODB_DB);
}

/** Test/script helper. Not used by request handlers. */
export async function closeMongoClient(): Promise<void> {
  const client = cache.client;
  cache.client = undefined;
  cache.promise = undefined;
  await client?.close();
}
