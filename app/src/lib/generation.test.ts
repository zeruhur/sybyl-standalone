import { afterEach, describe, expect, it, vi } from "vitest";
import { batched, doneStatus, parseLonelogOracleResponse, STREAM_BATCH_MS } from "./generation";

describe("parseLonelogOracleResponse", () => {
  it("splits the -> verdict from the interpretation, dropping blockquote markers", () => {
    expect(parseLonelogOracleResponse("> -> Yes, but...\n> The door opens.\n> Something waits.")).toEqual({
      result: "Yes, but...",
      interpretation: "The door opens.\nSomething waits."
    });
  });

  it("takes only the first -> line as the verdict", () => {
    expect(parseLonelogOracleResponse("-> No\n-> The door holds.")).toEqual({ result: "No", interpretation: "-> The door holds." });
  });

  it("reports Unclear when there is no -> line", () => {
    expect(parseLonelogOracleResponse("Hard to say.").result).toBe("Unclear");
  });
});

describe("batched", () => {
  afterEach(() => vi.useRealTimers());

  it("applies only the latest value once per batch window", () => {
    vi.useFakeTimers();
    const apply = vi.fn();
    const stream = batched(apply);
    stream.push("a");
    stream.push("ab");
    stream.push("abc");
    expect(apply).not.toHaveBeenCalled();
    vi.advanceTimersByTime(STREAM_BATCH_MS);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply).toHaveBeenCalledWith("abc");
  });

  it("drops a pending call on stop", () => {
    vi.useFakeTimers();
    const apply = vi.fn();
    const stream = batched(apply);
    stream.push("a");
    stream.stop();
    vi.advanceTimersByTime(STREAM_BATCH_MS * 2);
    expect(apply).not.toHaveBeenCalled();
  });
});

describe("doneStatus", () => {
  it("adds token usage when reported", () => {
    expect(doneStatus({ text: "x", inputTokens: 10, outputTokens: 5 })).toBe("Sybyl: done. Tokens: 10 in · 5 out.");
    expect(doneStatus({ text: "x" })).toBe("Sybyl: done.");
  });
});
