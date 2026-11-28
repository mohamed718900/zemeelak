import "server-only";
import { getEnv } from "../env";
import { AnthropicProvider } from "./anthropic";
import { MockProvider } from "./mock";
import type { LLMProvider } from "./provider";

/** Returns the configured provider, or null when no provider is configured. */
export function getProvider(): LLMProvider | null {
  const env = getEnv();
  if (env.aiProvider === "anthropic" && env.anthropicKey) return new AnthropicProvider(env.anthropicKey, env.aiModel);
  // The mock provider is never used in production: without a real key the
  // assistant reports that AI is unavailable and hands the chat to a person.
  if (env.mode === "demo" && (env.aiProvider === "mock" || !env.anthropicKey)) return new MockProvider();
  return null;
}
