import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { Ratelimit, type Duration } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { logDevError } from "@/lib/errors";

// Rate limiting for login, sign-up, and the weather lookup.
//
// Uses Upstash Redis when UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN
// are set (shared across every server instance). Without them it falls back
// to an in-memory sliding window, which works for local development but is
// per server process, so production should always set the Upstash variables.
//
// Static assets are never rate limited: this is only called from the Server
// Actions and the weather widget, never from proxy.ts.

type Rule = { limit: number; windowSeconds: number };

/** Sliding-window limits. Tune here. */
export const RULES = {
  /** Log-in attempts per IP address, across all accounts. */
  loginByIp: { limit: 20, windowSeconds: 15 * 60 },
  /** Log-in attempts per account (hashed email), from any IP: slows password guessing. */
  loginByAccount: { limit: 5, windowSeconds: 15 * 60 },
  /** Account sign-ups per IP address. */
  signupByIp: { limit: 5, windowSeconds: 60 * 60 },
  /** Weather widget lookups per IP address (each page load does one). */
  weatherByIp: { limit: 60, windowSeconds: 60 },
} satisfies Record<string, Rule>;

export type RuleName = keyof typeof RULES;
export type LimitResult = { success: true } | { success: false; retryAfterSeconds: number };

const upstashUrl = process.env.UPSTASH_REDIS_REST_URL;
const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN;
const redis = upstashUrl && upstashToken ? new Redis({ url: upstashUrl, token: upstashToken }) : null;

if (!redis) {
  console.warn(
    "[rate-limit] UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN not set; using in-memory limits (per server process).",
  );
}

const upstashLimiters = new Map<RuleName, Ratelimit>();
function upstashLimiter(name: RuleName): Ratelimit {
  let limiter = upstashLimiters.get(name);
  if (!limiter) {
    const rule = RULES[name];
    limiter = new Ratelimit({
      redis: redis!,
      limiter: Ratelimit.slidingWindow(rule.limit, `${rule.windowSeconds} s` as Duration),
      prefix: `notes-app:rl:${name}`,
      analytics: false,
    });
    upstashLimiters.set(name, limiter);
  }
  return limiter;
}

// In-memory fallback: timestamps of recent hits per key.
const memory = new Map<string, number[]>();
function memoryLimit(name: RuleName, id: string): LimitResult {
  const { limit, windowSeconds } = RULES[name];
  const now = Date.now();
  const windowStart = now - windowSeconds * 1000;
  const key = `${name}:${id}`;
  const hits = (memory.get(key) ?? []).filter((t) => t > windowStart);
  if (hits.length >= limit) {
    memory.set(key, hits);
    return { success: false, retryAfterSeconds: Math.ceil((hits[0] + windowSeconds * 1000 - now) / 1000) };
  }
  hits.push(now);
  memory.set(key, hits);
  return { success: true };
}

/**
 * Counts one attempt for `id` under `name` and says whether it's allowed.
 * If Upstash is unreachable, the request is allowed (fail open) so an outage
 * never locks everyone out; Supabase Auth's own rate limits still apply.
 */
export async function rateLimit(name: RuleName, id: string): Promise<LimitResult> {
  if (!redis) return memoryLimit(name, id);
  try {
    const { success, reset } = await upstashLimiter(name).limit(id);
    return success
      ? { success: true }
      : { success: false, retryAfterSeconds: Math.max(1, Math.ceil((reset - Date.now()) / 1000)) };
  } catch (error) {
    logDevError(`rate limit (${name})`, error);
    return { success: true };
  }
}

/** Checks several limits; the first one that's exceeded wins. */
export async function rateLimitAll(checks: [RuleName, string][]): Promise<LimitResult> {
  for (const [name, id] of checks) {
    const result = await rateLimit(name, id);
    if (!result.success) return result;
  }
  return { success: true };
}

/**
 * The caller's IP, from the proxy headers set by Vercel and other hosts
 * (falls back to "unknown", which then shares one bucket).
 */
export async function clientIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || h.get("x-real-ip")?.trim() || "unknown";
}

/** Emails are hashed before use as keys, so no addresses are stored in Redis. */
export function accountKey(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 32);
}

/** Friendly "try again in…" text for a rate-limit message. */
export function waitText(seconds: number): string {
  if (seconds < 60) return "a minute";
  const minutes = Math.ceil(seconds / 60);
  return minutes === 1 ? "1 minute" : `${minutes} minutes`;
}

/** True when limits are shared across instances (Upstash configured). */
export const usingUpstash = redis !== null;
