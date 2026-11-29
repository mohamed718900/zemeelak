import { getRepo } from "@/lib/data";
import { requireAuth } from "@/lib/auth";
import { handle, json, readJson } from "@/lib/http";
import { marketplace } from "@/lib/employees/service";

export async function GET() {
  return handle(async () => json(await marketplace(getRepo(), await requireAuth())));
}
void readJson;
