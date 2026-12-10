import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Check, Loader2, Play } from "lucide-react";
import type { StudyTask } from "@/lib/study-plan.functions";
import { LimitDialog, useMeter } from "@/hooks/useMeter";

export function StudyTaskList({ tasks, onDone }: { tasks: StudyTask[]; onDone: (taskId: string) => void | Promise<void> }) {
  const navigate = useNavigate();
  const meter = useMeter();
  const [starting, setStarting] = useState<string | null>(null);

  const start = async (task: StudyTask) => {
    setStarting(task.id);
    try {
      if (task.kind === "revise") {
        if (!(await meter.check("question"))) return;
        const exam = typeof task.params.exam === "string" ? task.params.exam : "exam";
        sessionStorage.setItem("askteacha.pending", JSON.stringify({
          question: `Teach me ${task.topic} in ${task.subject} for my ${exam}. Explain it step by step, give me a worked example, then let me practise.`,
        }));
        await navigate({ to: "/answer", search: { id: undefined } });
      } else if (task.kind === "notebook") {
        await navigate({ to: "/notebook", search: { subject: task.subject } });
      } else if (task.kind === "cbt") {
        await navigate({ to: "/cbt", search: { subject: task.subject, count: Number(task.params.count) || 10 } });
      } else {
        await navigate({ to: "/past-questions", search: { subject: task.subject, exam: String(task.params.exam ?? "WAEC"), count: 6 } });
      }
    } finally {
      setStarting(null);
    }
  };

  return (
    <>
      <LimitDialog feature={meter.blocked} onClose={meter.clear} />
      <ul className="flex flex-col gap-2">
        {tasks.map((task) => {
          const done = task.status === "done";
          return (
            <li key={task.id} className={`rounded-2xl p-3 ring-1 ${done ? "bg-primary/5 ring-primary/20" : "bg-background ring-border/60"}`}>
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => void onDone(task.id)}
                  disabled={done}
                  aria-label={done ? `${task.title} done` : `Mark ${task.title} done`}
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${done ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-transparent hover:border-primary"}`}
                >
                  <Check className="h-4 w-4" />
                </button>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-semibold leading-snug ${done ? "text-muted-foreground line-through" : "text-foreground"}`}>{task.title}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{task.subject} · {task.minutes} min</p>
                  {!done && (
                    <button
                      type="button"
                      onClick={() => void start(task)}
                      disabled={starting === task.id}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-secondary px-3 py-1.5 text-xs font-semibold text-secondary-foreground hover:bg-muted disabled:opacity-60"
                    >
                      {starting === task.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                      Start
                    </button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
