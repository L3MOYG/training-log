import { afterEach, describe, expect, it, vi } from "vitest";
import { createEngine } from "../src/engine/core.js";

// Synthetic data only. A Mon / B Wed / C Fri, one compound at the top of its range before the holidays.
const ex = { key: "squat", name: "Squat", type: "Compound", sets: 3, reps: "4–6", rir: "2", inc: 2.5, group: "Legs" };
const plan = { days: ["A", "B", "C"].map((id, i) => ({ id, label: ["Monday", "Wednesday", "Friday"][i], focus: "Strength", exercises: [ex] })) };
const sess = (date: string, day: string, w = 100, r = 6) => ({ id: `${date}_${day}`, date, day, entries: [{ key: "squat", sets: [1, 2, 3].map(() => ({ w, r, done: true })) }], totals: { sets: 3, volume: w * r * 3 } });
const sessions = [sess("2026-12-04", "C"), sess("2026-12-02", "B"), sess("2026-11-30", "A")];
const pause = { from: "2026-12-07", until: "2027-01-08", note: "Vacaciones" };
const mk = (extra: any = {}) => createEngine({ plan, sessions, settings: { cycleStart: "2026-11-02", pauses: [pause], ...extra }, notes: {}, unit: "kg" }) as any;
const at = (y: number, m: number, d: number) => { vi.useFakeTimers(); vi.setSystemTime(new Date(y, m - 1, d, 9, 0)); };
afterEach(() => vi.useRealTimers());

describe("holiday pause", () => {
  it("nothing is due or missed during the pause; the next session is the return day", () => {
    at(2026, 12, 8);
    const E = mk();
    expect(E.pauseAt("2026-12-08")?.note).toBe("Vacaciones");
    expect(E.pauseAt("2027-01-08")).toBeNull();
    expect(E.weekSchedule("2026-12-07").every((x: any) => x.paused)).toBe(true);
    expect(E.dayOn("2026-12-11")).toBeNull();
    expect(E.nextDateFor("C")).toBe("2027-01-08");
    expect(E.nextDateFor("A")).toBe("2027-01-11");
    expect(E.nextSlot()).toMatchObject({ day: "C", date: "2027-01-08" });
    expect(E.defaultDay()).toBe("C");
  });

  it("a long pause restarts the cycle with adaptation (return on a Friday: two weeks of adaptation)", () => {
    const E = mk();
    expect(E.restartOf(pause)).toBe("2027-01-11");
    expect(E.phaseOf("2027-01-04")).toMatchObject({ week: 1, adapt: true });
    expect(E.phaseOf("2027-01-11")).toMatchObject({ week: 1, adapt: true });
    expect(E.phaseOf("2027-01-18")).toMatchObject({ week: 2, name: "Acumulación" });
    expect(E.phaseOf("2027-02-15").deload).toBe(true);
    // history before the pause keeps its old cycle
    expect(E.phaseOf("2026-11-30").week).toBe(mk({ pauses: [] }).phaseOf("2026-11-30").week);
  });

  it("the first session back repeats the last load; the next one progresses again", () => {
    const E = mk();
    const r = E.recommend(ex, "C", "2027-01-08");
    expect(r.status).toBe("return");
    expect(r.load).toBe(100);
    expect(r.reps).toBe("6·6·6");
    expect(E.STATUS.return).toBe("Regreso");
    const E2 = createEngine({ plan, sessions: [sess("2027-01-08", "C"), ...sessions], settings: { cycleStart: "2026-11-02", pauses: [pause] }, notes: {}, unit: "kg" }) as any;
    expect(E2.recommend(ex, "A", "2027-01-11").status).toBe("return"); // each day has its own first session back
    expect(E2.recommend(ex, "C", "2027-01-15").status).toBe("increase");
  });

  it("a short pause keeps the cycle and progression", () => {
    const short = { from: "2026-12-07", until: "2026-12-14" };
    const E = mk({ pauses: [short] });
    expect(E.phaseOf("2026-12-14").week).toBe(mk({ pauses: [] }).phaseOf("2026-12-14").week);
    expect(E.recommend(ex, "A", "2026-12-14").status).not.toBe("return");
  });
});
