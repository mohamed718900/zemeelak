import Anthropic from "@anthropic-ai/sdk";
import { AIUnavailableError, type CompletionRequest, type CompletionResult, type LLMProvider, withTimeout } from "./provider";

export class AnthropicProvider implements LLMProvider {
  readonly name = "anthropic";
  private client: Anthropic;

  constructor(apiKey: string, private model: string) {
    this.client = new Anthropic({ apiKey });
  }

  async complete(req: CompletionRequest): Promise<CompletionResult> {
    try {
      const res = await withTimeout(
        this.client.messages.create({
          model: this.model,
          max_tokens: req.maxTokens ?? 600,
          system: req.system,
          messages: req.messages,
        }),
        req.timeoutMs ?? 20000,
      );
      const text = res.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("")
        .trim();
      if (!text) throw new AIUnavailableError("Empty response from model");
      return { text, inputTokens: res.usage.input_tokens, outputTokens: res.usage.output_tokens, model: res.model };
    } catch (err) {
      if (err instanceof AIUnavailableError) throw err;
      throw new AIUnavailableError("AI provider request failed", err);
    }
  }
}
