import { getRepo } from "@/lib/data";
import { getCustomerThread } from "@/lib/cs/engine";
import { parse, visitorToken, widgetKey } from "@/lib/cs/validate";
import { handle, json } from "@/lib/http";
import { clientIp, rateLimit } from "@/lib/security/rate-limit";
import { RateLimitError } from "@/lib/errors";
import { getEnv } from "@/lib/env";

export async function GET(req: Request) {
  return handle(async () => {
    if (!rateLimit(`thread:${clientIp(req)}`, 120, 60_000)) throw new RateLimitError();
    const u = new URL(req.url);
    const key = parse(widgetKey, u.searchParams.get("widgetKey"));
    const token = parse(visitorToken, u.searchParams.get("token"));
    const thread = await getCustomerThread(getRepo(), key, token);
    return json({ ...thread, demo: getEnv().mode === "demo" });
  });
}
