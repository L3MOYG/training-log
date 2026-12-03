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
