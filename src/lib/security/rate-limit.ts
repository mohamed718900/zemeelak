/**
 * Fixed-window rate limiter kept in process memory. Good enough for a single
 * server and for development. On serverless or multi-instance hosting, swap the
 * store for Redis (for example Upstash) by implementing the same `hit` method.
 */
export interface RateStore {
  hit(key: string, windowMs: number): number;
}

class MemoryStore implements RateStore {
  private m = new Map<string, { n: number; reset: number }>();
  hit(key: string, windowMs: number) {
    const now = Date.now();
    const e = this.m.get(key);
    if (!e || e.reset < now) {
      this.m.set(key, { n: 1, reset: now + windowMs });
      if (this.m.size > 50_000) for (const [k, v] of this.m) if (v.reset < now) this.m.delete(k);
      return 1;
    }
    e.n += 1;
    return e.n;
  }
}

const g = globalThis as unknown as { __zmRate?: RateStore };
g.__zmRate ??= new MemoryStore();

export function rateLimit(key: string, limit: number, windowMs: number, store: RateStore = g.__zmRate!) {
  return store.hit(key, windowMs) <= limit;
}

export function clientIp(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
}
