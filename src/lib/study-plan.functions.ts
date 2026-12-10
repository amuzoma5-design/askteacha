import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { callTutorTool, type TutorToolDefinition } from "@/lib/tutor-ai.server";
import { topicsFor } from "@/lib/syllabus";
import {
  buildQueue,
  daysBetween,
  modeForPlan,
  planDay,
  removeDone,
  reprioritise,
  type DraftTask,
  type QueueTopic,
  type Signals,
  type TaskKind,
} from "@/lib/study-plan-logic";

type Client = SupabaseClient<Database>;
type PlanRow = Database["public"]["Tables"]["study_plans"]["Row"];
type TaskRow = Database["public"]["Tables"]["study_tasks"]["Row"];
type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];

const KINDS: TaskKind[] = ["revise", "notebook", "cbt", "past_questions"];

export interface StudyTask {
  id: string;
  kind: TaskKind;
  subject: string;
  topic: string;
  title: string;
  minutes: number;
  params: Record<string, string | number>;
  planDate: string;
  status: "pending" | "done" | "skipped";
  completedAt: string | null;
}

export interface StudyPlanDetails {
  id: string;
  examDate: string;
  hoursPerDay: number;
  mode: "basic" | "adaptive";
  lastGeneratedOn: string | null;
}

export interface WeeklySummary {
  tasksDone: number;
  tasksTotal: number;
  improved: string[];
  weak: string[];
}

export interface StudyPlanSnapshot {
  localDate: string;
  plan: StudyPlanDetails | null;
  tasks: StudyTask[];
  summary: WeeklySummary | null;
  profileExamDate: string | null;
}

function validDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

function mapPlan(row: PlanRow): StudyPlanDetails {
  return {
    id: row.id,
    examDate: row.exam_date,
    hoursPerDay: Number(row.hours_per_day),
    mode: row.mode === "adaptive" ? "adaptive" : "basic",
    lastGeneratedOn: row.last_generated_on,
  };
}

function mapTask(row: TaskRow): StudyTask {
  return {
    id: row.id,
    kind: KINDS.includes(row.kind as TaskKind) ? (row.kind as TaskKind) : "revise",
    subject: row.subject,
    topic: row.topic,
    title: row.title,
    minutes: row.minutes,
    params: (row.params ?? {}) as Record<string, string | number>,
    planDate: row.plan_date,
    status: row.status === "done" ? "done" : row.status === "skipped" ? "skipped" : "pending",
    completedAt: row.completed_at,
  };
}

function readQueue(value: unknown): QueueTopic[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const q = item as Partial<QueueTopic>;
    return typeof q.subject === "string" && typeof q.topic === "string" && typeof q.priority === "number"
      ? [{ subject: q.subject, topic: q.topic, priority: q.priority }]
      : [];
  });
}

async function getProfile(client: Client, userId: string) {
  const { data, error } = await client.from("profiles").select("*").eq("id", userId).single();
  if (error || !data) throw new Error("Profile not found");
  return data;
}

async function getSignals(client: Client, userId: string) {
  const [{ data: notebook }, { data: results }, { data: history }] = await Promise.all([
    client.from("notebook_entries").select("subject, revised").eq("user_id", userId).limit(300),
    client.from("cbt_results").select("subject, score, total, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(50),
    client.from("question_history").select("subject, question").eq("user_id", userId).order("created_at", { ascending: false }).limit(10),
  ]);
  const notebookBySubject: Record<string, number> = {};
  for (const row of notebook ?? []) {
    if (!row.revised) notebookBySubject[row.subject] = (notebookBySubject[row.subject] ?? 0) + 1;
  }
  const cbtPercentBySubject: Record<string, number> = {};
  for (const row of results ?? []) {
    if (cbtPercentBySubject[row.subject] === undefined && row.total > 0) {
      cbtPercentBySubject[row.subject] = Math.round((row.score / row.total) * 100);
    }
  }
  const signals: Signals = { weakSubjects: [], notebookBySubject, cbtPercentBySubject };
  return {
    signals,
    recentHistory: (history ?? []).map((h) => ({ subject: h.subject, question: h.question.slice(0, 180) })),
  };
}

const studyTool: TutorToolDefinition = {
  type: "function",
  function: {
    name: "deliver_study_tasks",
    description: "Choose and phrase today's personal study tasks from the supplied safe drafts.",
    parameters: {
      type: "object",
      properties: {
        tasks: {
          type: "array",
          items: {
            type: "object",
            properties: {
              kind: { type: "string", enum: KINDS },
              subject: { type: "string" },
              topic: { type: "string" },
              title: { type: "string", description: "A short, specific and encouraging task title." },
            },
            required: ["kind", "subject", "topic", "title"],
            additionalProperties: false,
          },
        },
      },
      required: ["tasks"],
      additionalProperties: false,
    },
  },
};

async function adaptiveTasks(
  drafts: DraftTask[],
  profile: ProfileRow,
  signals: Signals,
  recentHistory: { subject: string; question: string }[],
): Promise<DraftTask[]> {
  const result = await callTutorTool({
    system: `You are AskTeacha's adaptive study planner for a Nigerian ${profile.exam_type} student. Select only from the supplied draft tasks. Keep between two and four tasks, prioritise weak subjects, unrevised mistakes and low CBT scores, and use recent questions to make titles personal. Never invent a topic or change the task's subject or kind. Respond only through deliver_study_tasks.`,
    user: JSON.stringify({ drafts, signals, recentHistory }),
    tool: studyTool,
    logLabel: "study plan AI error",
  });
  if (!result.ok) return drafts;

  const proposed = (result.data as { tasks?: unknown })?.tasks;
  if (!Array.isArray(proposed)) return drafts;
  const used = new Set<string>();
  const selected: DraftTask[] = [];
  for (const item of proposed) {
    const t = item as Partial<DraftTask>;
    const key = `${t.kind}::${t.subject}::${t.topic}`;
    const draft = drafts.find((d) => `${d.kind}::${d.subject}::${d.topic}` === key);
    if (!draft || used.has(key)) continue;
    used.add(key);
    selected.push({ ...draft, title: typeof t.title === "string" && t.title.trim() ? t.title.trim().slice(0, 140) : draft.title });
  }
  return selected.length >= Math.min(2, drafts.length) ? selected.slice(0, 4) : drafts;
}

async function ensureToday(client: Client, userId: string, localDate: string) {
  const profile = await getProfile(client, userId);
  const { data: planRow, error: planError } = await client.from("study_plans").select("*").eq("user_id", userId).maybeSingle();
  if (planError) throw new Error("Could not load your study plan");
  if (!planRow) return { profile, plan: null, tasks: [] as StudyTask[] };

  if (planRow.last_generated_on === localDate) {
    const { data, error } = await client.from("study_tasks").select("*").eq("user_id", userId).eq("plan_date", localDate).order("created_at", { ascending: true });
    if (error) throw new Error("Could not load today's tasks");
    return { profile, plan: mapPlan(planRow), tasks: (data ?? []).map(mapTask) };
  }

  await client.from("study_tasks").update({ status: "skipped" }).eq("user_id", userId).eq("status", "pending").lt("plan_date", localDate);

  const [{ signals, recentHistory }, { data: done }] = await Promise.all([
    getSignals(client, userId),
    client.from("study_tasks").select("subject, topic").eq("user_id", userId).eq("kind", "revise").eq("status", "done").limit(1000),
  ]);
  signals.weakSubjects = profile.weak_subjects;
  let queue = removeDone(readQueue(planRow.topic_queue), (done ?? []).map((d) => ({ subject: d.subject, topic: d.topic })));
  if (!queue.length) {
    const subjects = profile.subjects.length ? profile.subjects : ["Mathematics", "English Language"];
    queue = buildQueue(subjects, topicsFor, signals);
  }
  const mode = modeForPlan(profile.plan);
  if (mode === "adaptive") queue = reprioritise(queue, signals);

  const drafts = planDay({
    queue,
    today: localDate,
    examDate: planRow.exam_date,
    hoursPerDay: Number(planRow.hours_per_day),
    mode,
    signals,
    examType: profile.exam_type,
    dayIndex: Math.max(0, daysBetween(planRow.created_at.slice(0, 10), localDate)),
  });
  const generated = mode === "adaptive" ? await adaptiveTasks(drafts, profile, signals, recentHistory) : drafts;

  const { data: inserted, error: insertError } = await client.from("study_tasks").insert(
    generated.map((task) => ({
      user_id: userId,
      plan_date: localDate,
      kind: task.kind,
      subject: task.subject,
      topic: task.topic,
      title: task.title,
      minutes: task.minutes,
      params: task.params as never,
      status: "pending",
    })),
  ).select("*");
  if (insertError) throw new Error("Could not save today's tasks");

  const { data: updated, error: updateError } = await client.from("study_plans").update({
    topic_queue: queue as never,
    mode,
    last_generated_on: localDate,
    updated_at: new Date().toISOString(),
  }).eq("user_id", userId).select("*").single();
  if (updateError) throw new Error("Could not update your study plan");
  return { profile, plan: mapPlan(updated), tasks: (inserted ?? []).map(mapTask) };
}

function addDays(date: string, amount: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + amount);
  return d.toISOString().slice(0, 10);
}

async function weeklySummary(client: Client, userId: string, localDate: string, profile: ProfileRow): Promise<WeeklySummary> {
  const since = addDays(localDate, -6);
  const [{ data: tasks }, { data: notebook }, { data: results }] = await Promise.all([
    client.from("study_tasks").select("status").eq("user_id", userId).gte("plan_date", since).lte("plan_date", localDate).limit(200),
    client.from("notebook_entries").select("subject, revised").eq("user_id", userId).limit(300),
    client.from("cbt_results").select("subject, score, total").eq("user_id", userId).order("created_at", { ascending: false }).limit(50),
  ]);
  const improved = new Set<string>();
  const weak = new Set<string>(profile.weak_subjects);
  for (const row of notebook ?? []) {
    if (row.revised) improved.add(row.subject);
    else weak.add(row.subject);
  }
  const seen = new Set<string>();
  const percentages = new Map<string, number[]>();
  for (const row of results ?? []) {
    if (row.total <= 0) continue;
    const values = percentages.get(row.subject) ?? [];
    values.push(Math.round((row.score / row.total) * 100));
    percentages.set(row.subject, values);
  }
  for (const [subject, values] of percentages) {
    const latest = values[0];
    const previous = values[1];
    if (latest !== undefined && latest < 50) weak.add(subject);
    if (latest !== undefined && previous !== undefined && latest > previous) improved.add(subject);
    seen.add(subject);
  }
  for (const subject of improved) weak.delete(subject);
  return {
    tasksDone: (tasks ?? []).filter((t) => t.status === "done").length,
    tasksTotal: (tasks ?? []).length,
    improved: [...improved].slice(0, 6),
    weak: [...weak].slice(0, 6),
  };
}

async function snapshot(client: Client, userId: string, localDate: string): Promise<StudyPlanSnapshot> {
  const { profile, plan, tasks } = await ensureToday(client, userId, localDate);
  return {
    localDate,
    plan,
    tasks,
    summary: plan ? await weeklySummary(client, userId, localDate, profile) : null,
    profileExamDate: profile.exam_date,
  };
}

export const getStudyPlan = createServerFn({ method: "GET" })
  .inputValidator((data: { localDate: string }) => {
    if (!validDate(data?.localDate)) throw new Error("A valid local date is required");
    return data;
  })
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }) => snapshot(context.supabase, context.userId, data.localDate));

export const setupStudyPlan = createServerFn({ method: "POST" })
  .inputValidator((data: { examDate: string; hoursPerDay: number; localDate: string }) => {
    if (!validDate(data?.examDate) || !validDate(data?.localDate)) throw new Error("Choose a valid exam date");
    if (![0.5, 1, 2, 3].includes(data.hoursPerDay)) throw new Error("Choose your daily study time");
    return data;
  })
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const profile = await getProfile(supabase, userId);
    const { signals } = await getSignals(supabase, userId);
    signals.weakSubjects = profile.weak_subjects;
    const subjects = profile.subjects.length ? profile.subjects : ["Mathematics", "English Language"];
    const queue = buildQueue(subjects, topicsFor, signals);
    const { error } = await supabase.from("study_plans").upsert({
      user_id: userId,
      exam_date: data.examDate,
      hours_per_day: data.hoursPerDay,
      mode: modeForPlan(profile.plan),
      topic_queue: queue as never,
      last_generated_on: null,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });
    if (error) throw new Error("Could not save your study plan");
    await supabase.from("profiles").update({ exam_date: data.examDate }).eq("id", userId);
    await supabase.from("study_tasks").update({ status: "skipped" }).eq("user_id", userId).eq("status", "pending").eq("plan_date", data.localDate);
    return snapshot(supabase, userId, data.localDate);
  });

export const getTodayTasks = createServerFn({ method: "GET" })
  .inputValidator((data: { localDate: string }) => {
    if (!validDate(data?.localDate)) throw new Error("A valid local date is required");
    return data;
  })
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }) => {
    const { plan, tasks } = await ensureToday(context.supabase, context.userId, data.localDate);
    return { localDate: data.localDate, plan, tasks };
  });

export const completeTask = createServerFn({ method: "POST" })
  .inputValidator((data: { taskId?: string; kind?: TaskKind; subject?: string; localDate: string }) => {
    if (!validDate(data?.localDate)) throw new Error("A valid local date is required");
    if (!data.taskId && (!data.kind || !KINDS.includes(data.kind) || !data.subject)) throw new Error("Choose a task to complete");
    return data;
  })
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }) => {
    const values = { status: "done", completed_at: new Date().toISOString() };
    let query = context.supabase.from("study_tasks").update(values).eq("user_id", context.userId);
    if (data.taskId) query = query.eq("id", data.taskId);
    else query = query.eq("plan_date", data.localDate).eq("kind", data.kind!).eq("subject", data.subject!).eq("status", "pending");
    const { data: rows, error } = await query.select("*").limit(1);
    if (error) throw new Error("Could not update the task");
    return { ok: true, task: rows?.[0] ? mapTask(rows[0]) : null };
  });

export const getWeeklySummary = createServerFn({ method: "GET" })
  .inputValidator((data: { localDate: string }) => {
    if (!validDate(data?.localDate)) throw new Error("A valid local date is required");
    return data;
  })
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }) => {
    const profile = await getProfile(context.supabase, context.userId);
    return weeklySummary(context.supabase, context.userId, data.localDate, profile);
  });
