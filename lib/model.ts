/**
 * The language model that sorts reviews when CLASSIFIER=model. Optional: the default is the built-in
 * keyword classifier (lib/keywords.ts), which needs no model and no extra key.
 *
 * To use another provider, edit only this file. Keep the shape: createModel returns a function that takes
 * a system prompt and a user prompt and returns the model's reply text. The prompt asks for JSON, and
 * lib/classify.ts checks every reply, so any model that can follow the prompt works.
 *
 * The example below uses Anthropic's official SDK. It reads ANTHROPIC_API_KEY and MODEL from the environment.
 */
import type { ModelApi } from "./classify";

/** The model used when MODEL is not set. A small, fast model is enough to sort short reviews. */
export const DEFAULT_MODEL = "claude-haiku-5-5";

export function createModel(env: Record<string, string | undefined> = process.env): ModelApi {
  const apiKey = env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("CLASSIFIER=model needs ANTHROPIC_API_KEY, or edit lib/model.ts to use another provider.");
  const model = env.MODEL || DEFAULT_MODEL;

  return async ({ system, user }) => {
    // Loaded only when a model is used, so the default keyword setup never loads the SDK.
    const { default: Anthropic } = await import("@anthropic-ai/sdk");
    const client = new Anthropic({ apiKey, maxRetries: 1 });
    const response = await client.messages.create({
      model,
      max_tokens: 2048,
      // Sorting short reviews into a fixed list is simple work, so low effort keeps it fast and cheap.
      output_config: { effort: "low" },
      system,
      messages: [{ role: "user", content: user }],
    });
    // A declined request labels nothing, so its reviews count as off topic.
    if (response.stop_reason === "refusal") return "";
    return response.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("");
  };
}
