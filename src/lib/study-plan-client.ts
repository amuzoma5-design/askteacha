import type { StudyPlanSnapshot } from "@/lib/study-plan.functions";
import type { TaskKind } from "@/lib/study-plan-logic";

export interface PendingStudyCompletion {
  taskId?: string;
  kind?: TaskKind;
  subject?: string;
  localDate: string;
}

const CACHE_PREFIX = "askteacha.studyPlan.";
const QUEUE_PREFIX = "askteacha.studyPlanQueue.";

export function localStudyDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getCachedStudyPlan(userId: string, localDate: string): StudyPlanSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${userId}`);
    if (!raw) return null;
    const cached = JSON.parse(raw) as StudyPlanSnapshot;
    return cached.localDate === localDate ? cached : null;
  } catch {
    return null;
  }
}

export function cacheStudyPlan(userId: string, snapshot: StudyPlanSnapshot) {
  localStorage.setItem(`${CACHE_PREFIX}${userId}`, JSON.stringify(snapshot));
}

export function markCachedTaskDone(userId: string, taskId: string) {
  const cached = getCachedStudyPlan(userId, localStudyDate());
  if (!cached) return;
  cacheStudyPlan(userId, {
    ...cached,
    tasks: cached.tasks.map((task) =>
      task.id === taskId ? { ...task, status: "done", completedAt: new Date().toISOString() } : task,
    ),
  });
}

export function queueStudyCompletion(userId: string, item: PendingStudyCompletion) {
  const pending = getPendingStudyCompletions(userId);
  const key = completionKey(item);
  localStorage.setItem(
    `${QUEUE_PREFIX}${userId}`,
    JSON.stringify([...pending.filter((p) => completionKey(p) !== key), item].slice(-50)),
  );
}

export function getPendingStudyCompletions(userId: string): PendingStudyCompletion[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(`${QUEUE_PREFIX}${userId}`);
    return raw ? (JSON.parse(raw) as PendingStudyCompletion[]) : [];
  } catch {
    return [];
  }
}

export function removeStudyCompletion(userId: string, item: PendingStudyCompletion) {
  const key = completionKey(item);
  localStorage.setItem(
    `${QUEUE_PREFIX}${userId}`,
    JSON.stringify(getPendingStudyCompletions(userId).filter((p) => completionKey(p) !== key)),
  );
}

function completionKey(item: PendingStudyCompletion) {
  return item.taskId ?? `${item.kind}::${item.subject}::${item.localDate}`;
}
