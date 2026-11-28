/**
 * Server-side configuration. Never import this file from a client component:
 * it reads secrets that must stay on the server.
 */
export type RuntimeMode = "production" | "demo" | "unconfigured";

export function getEnv() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  const aiProvider = (process.env.AI_PROVIDER ?? "anthropic").toLowerCase();
  const anthropicKey = process.env.ANTHROPIC_API_KEY ?? "";
  const aiModel = process.env.AI_MODEL ?? "claude-sonnet-5-5";
  const demoFlag = process.env.DEMO_MODE === "true";

  const supabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey && supabaseServiceKey);
  const aiConfigured = aiProvider === "anthropic" ? Boolean(anthropicKey) : aiProvider === "mock";

  // Demo mode must be switched on explicitly. A production deployment with a
  // missing database never silently falls back to sample data.
  let mode: RuntimeMode;
  if (supabaseConfigured) mode = "production";
  else if (demoFlag) mode = "demo";
  else mode = "unconfigured";

  return {
    mode,
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceKey,
    supabaseConfigured,
    aiProvider,
    anthropicKey,
    aiModel,
    aiConfigured,
    aiTimeoutMs: Number(process.env.AI_TIMEOUT_MS ?? 20000),
  };
}

export type Env = ReturnType<typeof getEnv>;
