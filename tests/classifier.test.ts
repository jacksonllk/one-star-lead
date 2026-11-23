import { describe, expect, it } from "vitest";
import { chooseClassifier } from "@/lib/classifier";
import type { ModelApi } from "@/lib/classify";
import { createModel, DEFAULT_MODEL } from "@/lib/model";
import { businessTypeFor } from "@/lib/themes";
import type { Review } from "@/lib/types";

const home = businessTypeFor("plumbers").type;
const reviews: Review[] = [
  { id: "a", rating: 1, isoDate: "2026-10-01T00:00:00Z", text: "Hidden fees on the bill.", textEnglish: null, language: "en", ownerReplied: false },
];

describe("classifier choice", () => {
  it("uses the built-in keyword classifier by default, with no key", async () => {
    const choice = chooseClassifier({});
    expect(choice.kind).toBe("keywords");
    expect(await choice.classify(reviews, home)).toEqual({
      labels: { a: ["Price and billing surprises"] },
      evidence: { a: { "Price and billing surprises": "hidden fees" } },
    });
  });

  it("uses a model when CLASSIFIER=model, through the plug-in function", async () => {
    const fake: ModelApi = async () => '{"labels":[{"id":"r1","themes":["Calls and messages go unanswered"]}]}';
    const choice = chooseClassifier({ CLASSIFIER: "model" }, () => fake);
    expect(choice.kind).toBe("model");
    expect(await choice.classify(reviews, home)).toEqual({ labels: { a: ["Calls and messages go unanswered"] }, evidence: {} });
  });

  it("explains a missing model key and an unknown setting", () => {
    expect(() => chooseClassifier({ CLASSIFIER: "model" })).toThrow(/ANTHROPIC_API_KEY/);
    expect(() => chooseClassifier({ CLASSIFIER: "magic" })).toThrow(/keywords" or "model/);
  });

  it("creates the example model without loading the SDK or calling it", () => {
    expect(typeof createModel({ ANTHROPIC_API_KEY: "synthetic-test-key" })).toBe("function");
    expect(DEFAULT_MODEL).toBe("claude-haiku-5-5");
  });
});
