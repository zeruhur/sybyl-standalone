import { GenerationResponse } from "./types";
import { formatUsage } from "./usage";

/** Splits an Ask Oracle response (no result given by the player) into the oracle's verdict (the
 * `->` line) and the interpretation (everything else). */
export function parseLonelogOracleResponse(text: string): { result: string; interpretation: string } {
  const lines = text
    .replace(/^>\s*/gm, "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  // Only the first `->` line is the verdict: some models start every line with it.
  const verdict = lines.findIndex((line) => line.startsWith("->"));
  const result = lines[verdict]?.replace(/^->\s*/, "") ?? "Unclear";
  const interpretation = lines.filter((_line, i) => i !== verdict).join("\n");
  return { result, interpretation };
}

export const STREAM_BATCH_MS = 60;

/** Collapses a burst of streamed updates into at most one call per STREAM_BATCH_MS, always with the
 * latest value. `stop` drops a pending call, so nothing fires after the stream has ended. */
export function batched(apply: (latest: string) => void) {
  let latest = "";
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    push(value: string) {
      latest = value;
      if (timer === undefined) {
        timer = setTimeout(() => {
          timer = undefined;
          apply(latest);
        }, STREAM_BATCH_MS);
      }
    },
    stop() {
      clearTimeout(timer);
      timer = undefined;
    }
  };
}

/** The completion status line, with the generation's token usage when the provider reports it
 * (including prompt-cache hits, so it's visible that a long game_context or rulebook isn't being
 * re-billed at full price). */
export function doneStatus(response: GenerationResponse): string {
  const usage = formatUsage(response);
  return usage ? `Sybyl: done. Tokens: ${usage}.` : "Sybyl: done.";
}
