import { describe, expect, it, vi } from "vitest";
import { createEngine } from "../src/engine/core.js";
import { platesPerSide, readinessExtra, rirPlus, warmup } from "../src/lib/fmt";

// Synthetic plan and history (no personal data in the repository).
const plan = {
  days: [
    { id: "A", label: "Monday", focus: "Strength", exercises: [
      { key: "squat", name: "Squat", group: "Quads", type: "Compound", sets: 3, reps: "6–8", rir: "2", inc: 2.5 },
      { key: "curl", name: "Curl", group: "Biceps", type: "Isolation", sets: 3, reps: "10–12", rir: "1", inc: 1 },
    ] },
  ],
};
const session = (date: string, sets: [number, number, number?][], key = "squat") => ({
  id: `${date}_A`, date, day: "A",
  entries: [{ key, name: key, sets: sets.map(([w, r, rir]) => ({ w, r, done: true, ...(rir != null ? { rir } : {}) })) }],
});
const engine = (sessions: any[], settings: any = { cycleStart: "2026-01-05" }) =>
  createEngine({ plan, sessions: [...sessions].sort((a, b) => (a.date < b.date ? 1 : -1)), settings, notes: {}, unit: "kg" });

describe("double progression with rep reset", () => {
  it("holds the load and adds a rep per set below the top", () => {
    const E = engine([session("2026-01-12", [[100, 6], [100, 6], [100, 6]])]);
    const r = E.recommend(E.planDay("A").exercises[0], "A", "2026-01-19");
    expect(r.status).toBe("hold");
    expect(r.load).toBe(100);
    expect(r.reps).toBe("7·7·7");
  });
  it("jumps the load and restarts at the bottom once every set hits the top", () => {
    const E = engine([session("2026-01-12", [[100, 8], [100, 8], [100, 8]])]);
    const r = E.recommend(E.planDay("A").exercises[0], "A", "2026-01-19");
    expect(r.status).toBe("increase");
    expect(r.load).toBeGreaterThan(100);
    expect(r.load).toBeLessThanOrEqual(110); // 10% cap on compounds
    expect(r.reps).toBe("6·6·6");
  });
  it("reduces about 5% when half the sets fall below the range", () => {
    const E = engine([session("2026-01-12", [[100, 5], [100, 5], [100, 6]])]);
    const r = E.recommend(E.planDay("A").exercises[0], "A", "2026-01-19");
    expect(r.status).toBe("reduce");
    expect(r.load).toBe(95);
  });
  it("uses the logged RIR, when present, to size the jump", () => {
    const base = engine([session("2026-01-12", [[100, 8], [100, 8], [100, 8]])]);
    const easy = engine([session("2026-01-12", [[100, 8, 4], [100, 8, 4], [100, 8, 4]])]);
    const ex = base.planDay("A").exercises[0];
    expect(easy.recommend(ex, "A", "2026-01-19").load).toBeGreaterThan(base.recommend(ex, "A", "2026-01-19").load);
  });
  it("deloads in week 6 with half the sets", () => {
    const E = engine([session("2026-01-12", [[100, 7], [100, 7], [100, 7]])]);
    const r = E.recommend(E.planDay("A").exercises[0], "A", "2026-02-09");
    expect(r.status).toBe("deload");
    expect(r.sets).toBe(2);
  });
});

describe("arrival check-in", () => {
  it("only suggests extra reps in reserve, capped at 2", () => {
    expect(readinessExtra(null)).toBe(0);
    expect(readinessExtra({ sleep: 1, energy: 1, pain: 0 })).toBe(0);
    expect(readinessExtra({ sleep: 0, energy: 1, pain: 0 })).toBe(1);
    expect(readinessExtra({ sleep: 0, energy: 0, pain: 2 })).toBe(2);
    expect(rirPlus("0–1", 1)).toBe("1–2");
  });
  it("never changes the engine's load", () => {
    const E = engine([session("2026-01-12", [[100, 6], [100, 6], [100, 6]])]);
    const ex = E.planDay("A").exercises[0];
    const a = E.recommend(ex, "A", "2026-01-19");
    readinessExtra({ sleep: 0, energy: 0, pain: 2 });
    expect(E.recommend(ex, "A", "2026-01-19")).toEqual(a);
  });
});

describe("gym helpers", () => {
  it("plates per side", () => {
    expect(platesPerSide(60, "kg").plates).toEqual([20]);
    expect(platesPerSide(102.5, "kg").plates).toEqual([25, 15, 1.25]);
    expect(platesPerSide(225, "lb").plates).toEqual([45, 45]);
  });
  it("warm-up ramp rounds to the increment", () => {
    expect(warmup(60, "kg", 2.5)).toEqual([[25, 5], [35, 3], [47.5, 2]]);
  });
});

describe("GitHub mirror", () => {
  it("writes UTF-8 JSON as base64 and returns the new sha", async () => {
    const calls: any[] = [];
    vi.stubGlobal("fetch", async (url: string, init: any) => {
      calls.push({ url, init });
      return { ok: true, status: 200, json: async () => ({ content: { sha: "abc" } }) } as any;
    });
    const { writeDoc } = await import("../src/lib/github");
    const sha = await writeDoc({ owner: "me", repo: "data", token: "t" }, "sessions/2026-01-12_A", { note: "Sesión ñ" });
    expect(sha).toBe("abc");
    const body = JSON.parse(calls[0].init.body);
    const text = new TextDecoder().decode(Uint8Array.from(atob(body.content), (c) => c.charCodeAt(0)));
    expect(JSON.parse(text)).toEqual({ note: "Sesión ñ" });
    expect(calls[0].url).toBe("https://api.github.com/repos/me/data/contents/sessions/2026-01-12_A.json");
  });
});
