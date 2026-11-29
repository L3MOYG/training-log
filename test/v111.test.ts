import { describe, expect, it } from "vitest";
import { contrast, fitTo, parseColor, BASE, toHex } from "../src/lib/color";
import { levelOf, levelFloor } from "../src/lib/momentum";
import { readinessExtra } from "../src/lib/fmt";

describe("custom colours", () => {
  it("parses hex and rgb()", () => {
    expect(parseColor("#ff5a36")).toEqual([255, 90, 54]);
    expect(parseColor("rgb(14, 124, 102)")).toEqual([14, 124, 102]);
    expect(parseColor("14,124,102")).toEqual([14, 124, 102]);
    expect(parseColor("nope")).toBeNull();
  });
  it("fits a dark colour to 4.5:1 on the dark background", () => {
    const c = fitTo(parseColor("#1D2A6E")!, BASE.dark.bg, true);
    expect(contrast(c, BASE.dark.bg)).toBeGreaterThanOrEqual(4.5);
    expect(toHex(c)).not.toBe("#1D2A6E");
  });
});

describe("momentum levels", () => {
  it("level thresholds grow", () => {
    expect(levelFloor(1)).toBe(0);
    expect(levelFloor(2)).toBe(250);
    expect(levelOf(0).level).toBe(1);
    expect(levelOf(249).level).toBe(1);
    expect(levelOf(250).level).toBe(2);
  });
});

describe("watch data only adds reps in reserve", () => {
  it("HybridCharge and short sleep", () => {
    expect(readinessExtra(null, { charge: 80 })).toBe(0);
    expect(readinessExtra(null, { charge: 34 })).toBe(1);
    expect(readinessExtra(null, { charge: 20 })).toBe(2);
    expect(readinessExtra(null, { sleepH: 5 })).toBe(1);
    expect(readinessExtra({ sleep: 0, energy: 1, pain: 0 }, { sleepH: 5 })).toBe(1);
  });
});
