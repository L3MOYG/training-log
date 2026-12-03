import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createEngine } from "../src/engine/core.js";

// Synthetic plan and history (no personal data): A Mon, B Wed, C Fri.
const plan = { days: ["A", "B", "C"].map((id, i) => ({ id, label: ["Monday", "Wednesday", "Friday"][i], focus: "Strength", exercises: [{ key: "squat", name: "Squat", type: "Compound", sets: 3, reps: "5" }] })) };
const sess = (date: string, day: string) => ({ id: `${date}_${day}`, date, day, entries: [{ key: "squat", sets: [{ w: 100, r: 5, done: true }] }], totals: { sets: 1, volume: 500 } });
const mk = (moves: Record<string, string> = {}, sessions: any[] = [sess("2026-11-30", "A")]) =>
  createEngine({ plan, sessions, settings: { moves }, notes: {}, unit: "kg" }) as any;

describe("week schedule and moves", () => {
  beforeAll(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 3, 16, 0)); }); // Thu 3 Dec 2026
  afterAll(() => vi.useRealTimers());

  it("follows the plan by default (by day id, not label)", () => {
    const E = mk();
    expect(E.weekSchedule("2026-11-30").map((x: any) => [x.day, x.date])).toEqual([["A", "2026-11-30"], ["B", "2026-12-02"], ["C", "2026-12-04"]]);
    expect(E.defaultDay()).toBe("C"); // Thursday, B missed and not moved: the next pending one
  });

  it("moves B to Thursday and C to Saturday for this week only", () => {
    const E = mk({ "2026-12-02_B": "2026-12-03", "2026-12-04_C": "2026-12-05" });
    const w = E.weekSchedule("2026-11-30");
    expect(w.map((x: any) => [x.day, x.date, x.moved])).toEqual([["A", "2026-11-30", false], ["B", "2026-12-03", true], ["C", "2026-12-05", true]]);
    expect(E.defaultDay()).toBe("B");
    expect(E.nearestDateFor("C")).toBe("2026-12-05");
    expect(E.nextDateFor("B")).toBe("2026-12-03");
    expect(E.dayOn("2026-12-04")).toBeNull();
    expect(E.dayOn("2026-12-05").id).toBe("C");
    // next week is back on the plan
    expect(E.weekSchedule("2026-12-07").map((x: any) => x.date)).toEqual(["2026-12-07", "2026-12-09", "2026-12-11"]);
    expect(E.scheduledDate("C", "2026-12-07")).toBe("2026-12-11");
  });

  it("ignores a move that leaves its week and pins saved sessions", () => {
    const E = mk({ "2026-12-04_C": "2026-12-08" }, [sess("2026-11-30", "A"), sess("2026-12-03", "B")]);
    const w = E.weekSchedule("2026-11-30");
    expect(w.find((x: any) => x.day === "C").date).toBe("2026-12-04");
    expect(w.find((x: any) => x.day === "B").session.id).toBe("2026-12-03_B");
    expect(E.defaultDay()).toBe("B"); // today's saved session stays on Hoy
    expect(E.nextDateFor("B")).toBe("2026-12-09");
  });

  it("phase and progression keep using the real dates", () => {
    const E = mk({ "2026-12-02_B": "2026-12-03" });
    expect(E.phaseOf(E.mondayIso("2026-12-05")).week).toBe(E.phaseOf("2026-11-30").week);
    expect(E.recommend(E.findEx("B", "squat"), "B", "2026-12-03").sets).toBeGreaterThan(0);
  });
});
