import { lexicalScore } from "../cs/text";
import { AIUnavailableError, type CompletionRequest, type CompletionResult, type LLMProvider } from "./provider";

/**
 * Deterministic stand-in for tests and demo mode. It never invents facts: it
 * answers by quoting the most relevant line from the knowledge snippets that the
 * engine placed in the system prompt, which is exactly the behaviour we ask of
 * the real model.
 */
export class MockProvider implements LLMProvider {
  readonly name = "mock";
  constructor(private opts: { fail?: boolean } = {}) {}

  async complete(req: CompletionRequest): Promise<CompletionResult> {
    if (this.opts.fail) throw new AIUnavailableError("Mock provider set to fail");
    const last = req.messages[req.messages.length - 1]?.content ?? "";
    const arabic = /[؀-ۿ]/.test(last);
    const block = req.system.split("<knowledge>")[1]?.split("</knowledge>")[0] ?? "";
    const snippets = block.split(/\n\[\d+\]/).map((s) => s.trim()).filter(Boolean);
    let text: string;
    if (snippets.length === 0) {
      text = arabic ? "لم أجد هذه المعلومة في بيانات المتجر." : "I couldn't find that in the business information.";
    } else {
      // pick the two sentences most relevant to the question, in the customer's language
      const sentences = snippets
        .filter((sn) => /[\u0600-\u06FF]/.test(sn) === arabic)
        .flatMap((sn) => sn.replace(/^.*?\n/, "").split(/(?<=[.؟?!،])\s+/))
        .map((x) => ({ x: x.trim(), score: lexicalScore(last, x) }))
        .filter((x) => x.x);
      const pool = sentences.length ? sentences : snippets.map((x) => ({ x, score: 0 }));
      const sorted = [...pool].sort((a, b) => b.score - a.score);
      const top = sorted.filter((x, i) => i === 0 || (i === 1 && x.score >= sorted[0].score * 0.6)).map((x) => x.x);
      text = top.join(" ");
    }
    return { text, inputTokens: Math.ceil(req.system.length / 4), outputTokens: Math.ceil(text.length / 4), model: "mock" };
  }
}
