import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useAccount } from "@/hooks/useAccount";
import {
  completeTask,
  getStudyPlan,
  setupStudyPlan,
  type StudyPlanSnapshot,
} from "@/lib/study-plan.functions";
import {
  cacheStudyPlan,
  getCachedStudyPlan,
  getPendingStudyCompletions,
  localStudyDate,
  markCachedTaskDone,
  queueStudyCompletion,
  removeStudyCompletion,
} from "@/lib/study-plan-client";

export function useStudyPlan() {
  const { session } = useAccount();
  const userId = session?.user.id;
  const fetchPlan = useServerFn(getStudyPlan);
  const setupFn = useServerFn(setupStudyPlan);
  const completeFn = useServerFn(completeTask);
  const [snapshot, setSnapshot] = useState<StudyPlanSnapshot | null>(null);
  const [loading, setLoading] = useState(Boolean(userId));
  const [error, setError] = useState<string | null>(null);

  const flush = useCallback(async () => {
    if (!userId) return;
    for (const item of getPendingStudyCompletions(userId)) {
      try {
        await completeFn({ data: item });
        removeStudyCompletion(userId, item);
      } catch {
        return;
      }
    }
  }, [completeFn, userId]);

  const refresh = useCallback(async () => {
    if (!userId) {
      setSnapshot(null);
      setLoading(false);
      return;
    }
    const today = localStudyDate();
    const cached = getCachedStudyPlan(userId, today);
    if (cached) setSnapshot(cached);
    setLoading(true);
    setError(null);
    await flush();
    try {
      const next = await fetchPlan({ data: { localDate: today } });
      cacheStudyPlan(userId, next);
      setSnapshot(next);
    } catch {
      setError(cached ? "Showing your saved plan. It will sync when you're back online." : "Could not load your study plan. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, [fetchPlan, flush, userId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const online = () => void refresh();
    window.addEventListener("online", online);
    return () => window.removeEventListener("online", online);
  }, [refresh]);

  const setup = useCallback(async (examDate: string, hoursPerDay: number) => {
    if (!userId) throw new Error("Sign in to create a study plan");
    const next = await setupFn({ data: { examDate, hoursPerDay, localDate: localStudyDate() } });
    cacheStudyPlan(userId, next);
    setSnapshot(next);
    setError(null);
    return next;
  }, [setupFn, userId]);

  const tick = useCallback(async (taskId: string) => {
    if (!userId) return;
    const item = { taskId, localDate: localStudyDate() };
    queueStudyCompletion(userId, item);
    markCachedTaskDone(userId, taskId);
    setSnapshot((current) => current ? {
      ...current,
      tasks: current.tasks.map((task) => task.id === taskId ? { ...task, status: "done", completedAt: new Date().toISOString() } : task),
      summary: current.summary ? { ...current.summary, tasksDone: current.summary.tasksDone + (current.tasks.find((t) => t.id === taskId)?.status === "done" ? 0 : 1) } : null,
    } : current);
    try {
      await completeFn({ data: item });
      removeStudyCompletion(userId, item);
    } catch {
      setError("Done is saved on this phone and will sync when you're back online.");
    }
  }, [completeFn, userId]);

  return { snapshot, loading, error, refresh, setup, tick };
}
