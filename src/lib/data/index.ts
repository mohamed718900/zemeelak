import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getEnv } from "../env";
import { SetupError } from "../errors";
import { MemoryRepo } from "./memory-repo";
import type { Repo } from "./repo";
import { SupabaseRepo } from "./supabase-repo";

const g = globalThis as unknown as { __zmDemoRepo?: MemoryRepo };

export function getRepo(): Repo {
  const env = getEnv();
  if (env.mode === "production") {
    const admin = createClient(env.supabaseUrl, env.supabaseServiceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    return new SupabaseRepo(admin);
  }
  if (env.mode === "demo") {
    g.__zmDemoRepo ??= new MemoryRepo();
    return g.__zmDemoRepo;
  }
  throw new SetupError("Zemeelak isn't configured yet. Add your Supabase keys, or set DEMO_MODE=true to try it with sample data. See README.md.");
}
