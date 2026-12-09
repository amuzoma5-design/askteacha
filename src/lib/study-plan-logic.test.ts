import { describe, expect, it } from "vitest";
import {
  buildQueue,
  modeForPlan,
  planDay,
  removeDone,
  topicsPerDay,
  type Signals,
} from "./study-plan-logic";

const topics = (s: string) => Array.from({ length: 10 }, (_, i) => `${s} topic ${i + 1}`);
const none: Signals = { weakSubjects: [], notebookBySubject: {}, cbtPercentBySubject: {} };

describe("study plan rules", () => {
  it("gives free students the basic plan and trial/foundation the adaptive plan", () => {
    expect(modeForPlan("free")).toBe("basic");
    expect(modeForPlan("trial")).toBe("adaptive");
    expect(modeForPlan("foundation")).toBe("adaptive");
  });

  it("basic plan has exactly 2 tasks a day", () => {
    const queue = buildQueue(["Mathematics", "Physics"], topics, none);
    const t = planDay({ queue, today: "2026-01-01", examDate: "2026-01-03", hoursPerDay: 1, mode: "basic", signals: none, examType: "WAEC", dayIndex: 0 });
    expect(t).toHaveLength(2);
  });

  it("adaptive plan stays between 2 and 4 tasks even with one day left and many topics", () => {
    const queue = buildQueue(["Mathematics", "Physics", "Chemistry"], topics, none);
    const signals: Signals = { weakSubjects: [], notebookBySubject: { Physics: 3 }, cbtPercentBySubject: { Chemistry: 30 } };
    const t = planDay({ queue, today: "2026-01-01", examDate: "2026-01-02", hoursPerDay: 1, mode: "adaptive", signals, examType: "JAMB", dayIndex: 0 });
    expect(t.length).toBeGreaterThanOrEqual(2);
    expect(t.length).toBeLessThanOrEqual(4);
  });

  it("missed days do not pile up: per-day topics are capped", () => {
    expect(topicsPerDay(60, 2, 2)).toBe(2);
    expect(topicsPerDay(10, 10, 3)).toBe(1);
  });

  it("weak topics come first", () => {
    const signals: Signals = { weakSubjects: [], notebookBySubject: {}, cbtPercentBySubject: { Physics: 20 } };
    const queue = buildQueue(["Mathematics", "Physics"], topics, signals);
    expect(queue[0]?.subject).toBe("Physics");
  });

  it("tasks fit into the student's daily hours", () => {
    const queue = buildQueue(["Mathematics"], topics, none);
    const t = planDay({ queue, today: "2026-01-01", examDate: "2026-03-01", hoursPerDay: 0.5, mode: "basic", signals: none, examType: "WAEC", dayIndex: 0 });
    expect(t.reduce((n, x) => n + x.minutes, 0)).toBeLessThanOrEqual(30);
  });

  it("completed topics leave the queue", () => {
    const queue = buildQueue(["Mathematics"], topics, none);
    expect(removeDone(queue, [{ subject: "Mathematics", topic: "Mathematics topic 1" }])).toHaveLength(9);
  });
});
