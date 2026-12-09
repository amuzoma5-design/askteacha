// Pure rules for the Study Plan agent. Kept free of I/O so they can be tested.

export type TaskKind = "revise" | "notebook" | "cbt" | "past_questions";
export type PlanMode = "basic" | "adaptive";

export interface QueueTopic {
  subject: string;
  topic: string;
  /** Higher = sooner. */
  priority: number;
}

export interface DraftTask {
  kind: TaskKind;
  subject: string;
  topic: string;
  title: string;
  minutes: number;
  params: Record<string, string | number>;
}

export interface Signals {
  weakSubjects: string[];
  /** Unrevised notebook mistakes per subject. */
  notebookBySubject: Record<string, number>;
  /** Latest CBT percentage per subject. */
  cbtPercentBySubject: Record<string, number>;
}

export const MIN_TASKS = 2;
export const MAX_TASKS = 4;
export const BASIC_TASKS = 2;

/** Trial, Foundation and above get the adaptive plan; Free gets basic. */
export function modeForPlan(plan: string): PlanMode {
  return plan === "free" ? "basic" : "adaptive";
}

export function daysBetween(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

export function subjectWeight(subject: string, s: Signals): number {
  let w = 0;
  if (s.weakSubjects.includes(subject)) w += 3;
  w += Math.min(4, s.notebookBySubject[subject] ?? 0);
  const cbt = s.cbtPercentBySubject[subject];
  if (typeof cbt === "number" && cbt < 50) w += 4;
  else if (typeof cbt === "number" && cbt < 70) w += 1;
  return w;
}

/** Every syllabus topic of every subject, weak subjects first. */
export function buildQueue(
  subjects: string[],
  topicsFor: (s: string) => string[],
  signals: Signals,
): QueueTopic[] {
  const q: QueueTopic[] = [];
  for (const subject of subjects) {
    const w = subjectWeight(subject, signals);
    topicsFor(subject).forEach((topic, i) => {
      q.push({ subject, topic, priority: w * 10 - i * 0.01 });
    });
  }
  return sortQueue(q);
}

export function sortQueue(q: QueueTopic[]): QueueTopic[] {
  return [...q].sort((a, b) => b.priority - a.priority);
}

/** Re-scores an existing queue with fresh signals (adaptive mode). */
export function reprioritise(q: QueueTopic[], signals: Signals): QueueTopic[] {
  return sortQueue(
    q.map((t, i) => ({ ...t, priority: subjectWeight(t.subject, signals) * 10 - i * 0.001 })),
  );
}

/**
 * How many topics must be revised per day so the whole queue is covered by
 * the exam. Missed days never pile up: the count is recomputed from what is
 * left and the days remaining, then capped.
 */
export function topicsPerDay(remaining: number, daysLeft: number, cap: number): number {
  if (remaining <= 0) return 0;
  const days = Math.max(1, daysLeft);
  return Math.max(1, Math.min(cap, Math.ceil(remaining / days)));
}

function taskMinutes(hoursPerDay: number, count: number) {
  const total = Math.max(30, Math.round(hoursPerDay * 60));
  return Math.max(10, Math.floor(total / count / 5) * 5);
}

export function planDay(args: {
  queue: QueueTopic[];
  today: string;
  examDate: string;
  hoursPerDay: number;
  mode: PlanMode;
  signals: Signals;
  examType: string;
  /** 0-based day index, used to rotate practice in basic mode. */
  dayIndex: number;
}): DraftTask[] {
  const { queue, mode, signals, examType } = args;
  const daysLeft = daysBetween(args.today, args.examDate);
  const max = mode === "basic" ? BASIC_TASKS : MAX_TASKS;
  const tasks: DraftTask[] = [];

  // Practice slot first in adaptive mode: the weakest subject's drill.
  if (mode === "adaptive") {
    const notebookSubject = Object.entries(signals.notebookBySubject)
      .filter(([, n]) => n > 0)
      .sort((a, b) => b[1] - a[1])[0]?.[0];
    if (notebookSubject) {
      const n = Math.min(5, signals.notebookBySubject[notebookSubject] ?? 0);
      tasks.push({
        kind: "notebook",
        subject: notebookSubject,
        topic: "Error notebook",
        title: `${n} question${n === 1 ? "" : "s"} from your error notebook (${notebookSubject})`,
        minutes: 0,
        params: { subject: notebookSubject },
      });
    }
    const lowCbt = Object.entries(signals.cbtPercentBySubject)
      .filter(([, p]) => p < 50)
      .sort((a, b) => a[1] - b[1])[0]?.[0];
    if (lowCbt) {
      tasks.push({
        kind: "cbt",
        subject: lowCbt,
        topic: "CBT practice",
        title: `Do a 20-question ${lowCbt} CBT`,
        minutes: 0,
        params: { subject: lowCbt, count: 20 },
      });
    }
  }

  const reviseSlots = Math.max(1, max - tasks.length - (mode === "adaptive" && tasks.length === 0 ? 1 : 0));
  const n = topicsPerDay(queue.length, daysLeft, reviseSlots);
  for (const t of queue.slice(0, n)) {
    tasks.unshift({
      kind: "revise",
      subject: t.subject,
      topic: t.topic,
      title: `Revise ${t.topic} (${t.subject})`,
      minutes: 0,
      params: { subject: t.subject, topic: t.topic },
    });
  }

  // Fill to at least two tasks with a practice set.
  const anchor = queue[0]?.subject ?? Object.keys(signals.cbtPercentBySubject)[0] ?? "Mathematics";
  while (tasks.length < Math.min(MIN_TASKS, max)) {
    const useCbt = mode === "basic" ? args.dayIndex % 2 === 1 : tasks.every((t) => t.kind !== "cbt");
    tasks.push(
      useCbt
        ? {
            kind: "cbt",
            subject: anchor,
            topic: "CBT practice",
            title: `Do a 10-question ${anchor} CBT`,
            minutes: 0,
            params: { subject: anchor, count: 10 },
          }
        : {
            kind: "past_questions",
            subject: anchor,
            topic: "Past questions",
            title: `Practise ${examType} ${anchor} past questions`,
            minutes: 0,
            params: { subject: anchor, exam: examType },
          },
    );
  }

  const out = tasks.slice(0, max);
  const mins = taskMinutes(args.hoursPerDay, out.length);
  return out.map((t) => ({
    ...t,
    minutes: mins,
    title: t.kind === "revise" ? `${t.title.replace(/ \(.*\)$/, "")} (${mins} min)` : t.title,
  }));
}

/** Removes topics whose revise task was completed. */
export function removeDone(queue: QueueTopic[], done: { subject: string; topic: string }[]) {
  const key = (t: { subject: string; topic: string }) => `${t.subject}::${t.topic}`;
  const doneSet = new Set(done.map(key));
  return queue.filter((t) => !doneSet.has(key(t)));
}
