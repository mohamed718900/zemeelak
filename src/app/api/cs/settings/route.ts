import { getRepo } from "@/lib/data";
import { requireAuth } from "@/lib/auth";
import { getSettings, saveSettings } from "@/lib/cs/settings";
import { handle, json, readJson } from "@/lib/http";

export async function GET() {
  return handle(async () => json({ settings: await getSettings(getRepo(), await requireAuth()) }));
}

export async function PUT(req: Request) {
  return handle(async () => {
    const ctx = await requireAuth();
    return json({ settings: await saveSettings(getRepo(), ctx, await readJson(req)) });
  });
}
