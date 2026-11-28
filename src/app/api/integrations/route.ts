import { getRepo } from "@/lib/data";
import { requireAuth } from "@/lib/auth";
import { listChannels } from "@/lib/channels/service";
import { handle, json } from "@/lib/http";

export async function GET() {
  return handle(async () => json({ channels: await listChannels(getRepo(), await requireAuth()) }));
}
