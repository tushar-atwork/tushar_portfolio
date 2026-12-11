import type { Collection } from "mongodb";
import { MongoServerError } from "mongodb";
import type { UsageCounterDoc } from "../db/schemas.ts";

/**
 * Counter storage for rate limits and usage budgets.
 *
 * There is intentionally ONE production implementation (MongoDB) and NO
 * in-memory implementation anywhere in this module: per-instance memory is
 * meaningless across Vercel instances, so a silent in-memory fallback would
 * turn a database outage into an unlimited-abuse window. Tests that need a
 * failing/slow store implement this interface themselves.
 */

export type IncrementResult = { allowed: boolean };

export interface CounterStore {
  /**
   * Atomically add `amount` to counter `key` ONLY IF the result would not
   * exceed `limit`. Creates the counter (with `expireAt`) if missing.
   * Returns allowed=false when the limit would be exceeded.
   * Throws CounterStoreError if the backing store cannot be reached or fails.
   */
  incrementIfWithinLimit(args: {
    key: string;
    amount: number;
    limit: number;
    expireAt: Date;
  }): Promise<IncrementResult>;
}

export class CounterStoreError extends Error {
  override readonly cause: unknown;
  constructor(message: string, cause?: unknown) {
    super(message);
    this.name = "CounterStoreError";
    this.cause = cause;
  }
}

const DUPLICATE_KEY = 11000;
const OPERATION_TIMEOUT_MS = 2_000;

function isDuplicateKey(error: unknown): boolean {
  return error instanceof MongoServerError && error.code === DUPLICATE_KEY;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`counter operation timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export class MongoCounterStore implements CounterStore {
  private readonly collection: Collection<UsageCounterDoc>;
  private readonly timeoutMs: number;

  constructor(collection: Collection<UsageCounterDoc>, timeoutMs = OPERATION_TIMEOUT_MS) {
    this.collection = collection;
    this.timeoutMs = timeoutMs;
  }

  /**
   * One round trip, no read-then-write race:
   *
   *   updateOne({_id, count: {$lte: limit - amount}},
   *             {$inc: {count: amount}, $setOnInsert: {expireAt}},
   *             {upsert: true})
   *
   *  - counter exists and has room  -> filter matches, count is incremented;
   *  - counter missing              -> upsert inserts it with count=amount;
   *  - counter exists, no room      -> filter does not match, the upsert tries
   *    to insert the same _id and fails with E11000: the request is DENIED;
   *  - two first-ever requests race -> the loser gets E11000 although there is
   *    room, so we retry once; a second E11000 means genuinely exhausted.
   */
  async incrementIfWithinLimit(args: {
    key: string;
    amount: number;
    limit: number;
    expireAt: Date;
  }): Promise<IncrementResult> {
    const { key, amount, limit, expireAt } = args;
    if (!Number.isInteger(amount) || amount < 1 || !Number.isInteger(limit) || limit < 1) {
      throw new CounterStoreError("invalid counter arguments");
    }
    // An amount larger than the whole limit can never be allowed. Check up
    // front: the upsert-insert path would otherwise create count=amount > limit.
    if (amount > limit) return { allowed: false };

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        await withTimeout(
          this.collection.updateOne(
            { _id: key, count: { $lte: limit - amount } },
            { $inc: { count: amount }, $setOnInsert: { expireAt } },
            { upsert: true },
          ),
          this.timeoutMs,
        );
        return { allowed: true };
      } catch (error) {
        if (isDuplicateKey(error)) continue; // retry once, then treat as exhausted
        throw new CounterStoreError("counter store unavailable", error);
      }
    }
    return { allowed: false };
  }
}
