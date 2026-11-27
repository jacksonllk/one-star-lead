/**
 * Picks how reviews are sorted into themes.
 * - Default: the built-in keyword classifier (lib/keywords.ts). No model, no extra key, nothing to pay per search.
 * - CLASSIFIER=model: a language model (lib/model.ts). For self-hosters who prefer one. Edit lib/model.ts to
 *   use your own provider.
 */
import { classifyReviews, type ModelApi } from "./classify";
import { labelByKeywords, type Evidence } from "./keywords";
import { createModel } from "./model";
import type { Labels } from "./pitch";
import { allowedThemes, type BusinessType } from "./themes";
import type { Review } from "./types";

export type Classifier = (reviews: Review[], business: BusinessType) => Promise<{ labels: Labels; evidence: Evidence }>;

export const keywordClassifier: Classifier = async (reviews, business) => labelByKeywords(reviews, business);

/** A classifier that asks a model. It has no matched words to show, so its evidence is empty. */
export function modelClassifier(model: ModelApi): Classifier {
  return async (reviews, business) => ({ labels: await classifyReviews(model, reviews, allowedThemes(business)), evidence: {} });
}

export type ClassifierChoice = { kind: "keywords" | "model"; classify: Classifier };

type Env = Record<string, string | undefined>;

/** True when this server sorts reviews with the built-in keywords (the default), which cost nothing to run again. */
export function usesKeywords(env: Env = process.env): boolean {
  const choice = (env.CLASSIFIER ?? "").trim().toLowerCase();
  return choice === "" || choice === "keywords";
}

/** The classifier for this server. Throws a clear error when CLASSIFIER has an unknown value or the model has no key. */
export function chooseClassifier(env: Env = process.env, makeModel: (env: Env) => ModelApi = createModel): ClassifierChoice {
  const choice = (env.CLASSIFIER ?? "").trim().toLowerCase();
  if (choice === "" || choice === "keywords") return { kind: "keywords", classify: keywordClassifier };
  if (choice === "model") return { kind: "model", classify: modelClassifier(makeModel(env)) };
  throw new Error(`CLASSIFIER must be "keywords" or "model", not "${env.CLASSIFIER}".`);
}
