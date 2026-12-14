import { describe, expect, it, vi } from "vitest";
import { askOracle, formatOracleResult } from "./oracleEngine";

/** Makes the oracle's 1d100 land on `roll`. */
function rollD100(roll: number) {
  vi.spyOn(Math, "random").mockReturnValueOnce((roll - 0.5) / 100);
}

describe("askOracle", () => {
  it("returns undefined for an unknown likelihood", () => {
    expect(askOracle("maybe")).toBeUndefined();
  });

  it("rolls under the likelihood's probability", () => {
    rollD100(1);
    expect(askOracle("fifty_fifty")!.threshold).toBe(50);
    rollD100(1);
    expect(askOracle("certain")!.threshold).toBe(95);
  });

  it("answers yes at or under the threshold, no above it", () => {
    rollD100(50);
    expect(askOracle("fifty_fifty")!.answer).toBe("yes");
    rollD100(51);
    expect(askOracle("fifty_fifty")!.answer).toBe("no");
  });

  it("flags exceptional results in the outer 10% of each side", () => {
    rollD100(5);
    expect(askOracle("fifty_fifty")).toMatchObject({ answer: "yes", exceptional: true, modifier: "and" });
    rollD100(6);
    expect(askOracle("fifty_fifty")!.exceptional).toBe(false);
    rollD100(95);
    expect(askOracle("fifty_fifty")).toMatchObject({ answer: "no", exceptional: true });
  });

  it("picks and/but by which half of the answer's range the roll fell in", () => {
    rollD100(40);
    expect(askOracle("fifty_fifty")!.modifier).toBe("but");
    rollD100(60);
    expect(askOracle("fifty_fifty")!.modifier).toBe("but");
    rollD100(80);
    expect(askOracle("fifty_fifty")!.modifier).toBe("and");
  });
});

describe("formatOracleResult", () => {
  it("writes Lonelog v1.7's full answer form, with no system-specific dial", () => {
    rollD100(40);
    expect(formatOracleResult(askOracle("fifty_fifty")!)).toBe("d: Oracle (50/50) d100=40 vs 50 -> Yes, but...");
    rollD100(99);
    expect(formatOracleResult(askOracle("fifty_fifty")!)).toBe("d: Oracle (50/50) d100=99 vs 50 -> Exceptional no");
  });

  it("is a single line, with no random event attached", () => {
    rollD100(33);
    expect(formatOracleResult(askOracle("fifty_fifty")!).split("\n")).toHaveLength(1);
  });
});
