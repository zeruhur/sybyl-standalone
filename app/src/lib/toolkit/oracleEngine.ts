/** Deterministic Yes/No oracle for quick procedural answers during solo play: a likelihood, one
 * d100 roll under it, and a "yes, and / yes, but / no, but / no, and" reading. An ORIGINAL,
 * system-neutral formula: no chaos dial, random-event trigger or other procedure from a published
 * oracle (Mythic GME and the like). Players of such a system roll its own tables with the dice
 * roller and track its state as tags (see the User Guide's "Using another oracle system").
 * Distinct from the LLM-driven `cmdAskOracle`; this one never calls a provider. */

export interface OracleLikelihood {
  id: string;
  label: string;
  probability: number;
}

export const ORACLE_LIKELIHOODS: OracleLikelihood[] = [
  { id: "impossible", label: "Impossible", probability: 5 },
  { id: "nearly_impossible", label: "Nearly Impossible", probability: 15 },
  { id: "very_unlikely", label: "Very Unlikely", probability: 25 },
  { id: "unlikely", label: "Unlikely", probability: 35 },
  { id: "fifty_fifty", label: "50/50", probability: 50 },
  { id: "likely", label: "Likely", probability: 65 },
  { id: "very_likely", label: "Very Likely", probability: 75 },
  { id: "nearly_certain", label: "Nearly Certain", probability: 85 },
  { id: "certain", label: "Certain", probability: 95 }
];

export interface OracleResult {
  likelihoodLabel: string;
  roll: number;
  threshold: number;
  answer: "yes" | "no";
  exceptional: boolean;
  modifier: "and" | "but";
}

/** Rolls 1d100 under the likelihood's probability. Returns `undefined` if `likelihoodId` isn't
 * recognized. The outer 10% of each side is exceptional; within a side, the half nearer the
 * extreme reads "and", the half nearer the threshold "but". */
export function askOracle(likelihoodId: string): OracleResult | undefined {
  const likelihood = ORACLE_LIKELIHOODS.find((l) => l.id === likelihoodId);
  if (!likelihood) return undefined;

  const threshold = likelihood.probability;
  const roll = 1 + Math.floor(Math.random() * 100);
  const answer: "yes" | "no" = roll <= threshold ? "yes" : "no";

  const exceptionalYesCutoff = Math.max(1, Math.round(threshold * 0.1));
  const exceptionalNoCutoff = Math.min(100, 100 - Math.round((100 - threshold) * 0.1));
  const exceptional = answer === "yes" ? roll <= exceptionalYesCutoff : roll >= exceptionalNoCutoff;

  let modifier: "and" | "but";
  if (answer === "yes") {
    modifier = roll <= threshold / 2 ? "and" : "but";
  } else {
    modifier = roll >= threshold + (100 - threshold) / 2 ? "and" : "but";
  }

  return { likelihoodLabel: likelihood.label, roll, threshold, answer, exceptional, modifier };
}

/** Lonelog v1.7 §3.2.2's full answer form, a `d:` line with the roll and the target:
 * `d: Oracle (50/50) d100=40 vs 50 -> Yes, but...`. The likelihood goes in the label, since a
 * parenthesis right after the answer would read as a roll reference. `vs` is neutral, so it stays
 * true whichever way the roll-under went. */
export function formatOracleResult(result: OracleResult): string {
  const answerText = result.answer === "yes" ? "Yes" : "No";
  const answer = result.exceptional ? `Exceptional ${answerText.toLowerCase()}` : `${answerText}, ${result.modifier}...`;
  return `d: Oracle (${result.likelihoodLabel}) d100=${result.roll} vs ${result.threshold} -> ${answer}`;
}
