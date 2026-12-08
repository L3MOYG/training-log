// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

describe("make-up planning keeps a rest day", () => {
  beforeAll(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 3, 16, 0)); });
  afterAll(() => vi.useRealTimers());
  it("B missed on Wednesday → B Thursday, C Saturday", async () => {
    const store = await import("../src/lib/store");
    const plan = { days: ["A", "B", "C"].map((id, i) => ({ id, label: ["Monday", "Wednesday", "Friday"][i], focus: "Strength", exercises: [] })) };
    const S: any = store.S;
    S.plan = plan; S.sessions = [{ id: "2026-11-30_A", date: "2026-11-30", day: "A", entries: [] }]; S.settings = {};
    const { makeupPlan } = await import("../src/lib/session");
    expect(makeupPlan("B")).toEqual({ B: "2026-12-03", C: "2026-12-05" });
    expect(makeupPlan("B", "2026-12-04")).toEqual({ B: "2026-12-04", C: "2026-12-06" });
  });
});

describe("streak waits during a pause", () => {
  beforeAll(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2027, 0, 20, 9, 0)); });
  afterAll(() => vi.useRealTimers());
  it("full weeks before and after the holidays stay one streak", async () => {
    const store = await import("../src/lib/store");
    const { compute } = await import("../src/lib/momentum");
    const S: any = store.S;
    const mk = (date: string, day: string) => ({ id: `${date}_${day}`, date, day, entries: [{ key: "x", sets: [{ w: 10, r: 5, done: true }] }], totals: { sets: 1, volume: 50 } });
    S.plan = { days: ["A", "B", "C"].map((id) => ({ id, label: id, focus: "Strength", exercises: [] })) };
    const weeks = ["2026-11-23", "2026-11-30", "2027-01-11"];
    const list = weeks.flatMap((m) => [mk(m, "A"), mk(store.E.addDays(m, 2), "B"), mk(store.E.addDays(m, 4), "C")]).reverse();
    S.sessions = list;
    S.settings = { pauses: [{ from: "2026-12-07", until: "2027-01-08" }] };
    expect(compute(list).streak).toBe(3);
    S.settings = {};
    expect(compute(list).streak).toBe(1);
  });
});
