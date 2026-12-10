import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, CalendarCheck2, CheckCircle2, Loader2, TrendingUp } from "lucide-react";
import { useEffect, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { StudyTaskList } from "@/components/StudyTaskList";
import { useAccount } from "@/hooks/useAccount";
import { useStudyPlan } from "@/hooks/useStudyPlan";
import { getProfile } from "@/lib/profile";

export const Route = createFileRoute("/study-plan")({
  head: () => ({
    meta: [
      { title: "My Study Plan — AskTeacha" },
      { name: "description", content: "Your personalised daily WAEC, NECO or JAMB study tasks and weekly progress." },
      { property: "og:title", content: "My Study Plan — AskTeacha" },
      { property: "og:description", content: "Daily study tasks that adapt to your mistakes, practice scores and exam date." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: StudyPlanPage,
});

const HOURS = [
  { value: 0.5, label: "30 min" },
  { value: 1, label: "1 hour" },
  { value: 2, label: "2 hours" },
  { value: 3, label: "3 hours+" },
];

function StudyPlanPage() {
  const navigate = useNavigate();
  const { session, loadingSession } = useAccount();
  const { snapshot, loading, error, setup, tick } = useStudyPlan();
  const [examDate, setExamDate] = useState("");
  const [hours, setHours] = useState(1);
  const [saving, setSaving] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);

  useEffect(() => {
    if (loadingSession) return;
    if (!session) navigate({ to: "/auth", replace: true });
  }, [loadingSession, navigate, session]);

  useEffect(() => {
    if (examDate) return;
    const saved = snapshot?.profileExamDate ?? getProfile()?.examDate;
    if (saved) setExamDate(saved);
  }, [examDate, snapshot?.profileExamDate]);

  const createPlan = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!examDate) {
      setSetupError("Choose your exam date.");
      return;
    }
    setSaving(true);
    setSetupError(null);
    try {
      await setup(examDate, hours);
    } catch {
      setSetupError("Could not create your plan. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  const plan = snapshot?.plan;

  return (
    <div className="min-h-screen bg-background pb-16">
      <AppHeader />
      <main className="mx-auto w-full max-w-md px-4 py-5">
        <Link to="/home" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Home
        </Link>
        <div className="mb-5 flex items-start gap-3">
          <span className="rounded-xl bg-primary/15 p-2 text-primary"><CalendarCheck2 className="h-6 w-6" /></span>
          <div>
            <h1 className="text-2xl font-bold leading-tight">My Study Plan</h1>
            <p className="mt-1 text-sm text-muted-foreground">A little progress every day, aimed at your exam.</p>
          </div>
        </div>

        {loading && !snapshot ? (
          <div className="flex justify-center rounded-2xl bg-card p-8 ring-1 ring-border/60"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
        ) : !plan ? (
          <form onSubmit={createPlan} className="rounded-3xl bg-card p-4 ring-1 ring-border/60">
            <h2 className="text-base font-bold">Let's plan around your exam</h2>
            <p className="mt-1 text-sm text-muted-foreground">Teacha will spread your subjects over the days left and adjust as you improve.</p>
            <label className="mt-5 block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Exam date</span>
              <input type="date" required value={examDate} onChange={(e) => setExamDate(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-3 text-base outline-none focus:border-primary" />
            </label>
            <fieldset className="mt-4">
              <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">How long can you study each day?</legend>
              <div className="grid grid-cols-2 gap-2">
                {HOURS.map((option) => (
                  <button key={option.value} type="button" onClick={() => setHours(option.value)} className={`rounded-xl border px-3 py-3 text-sm font-semibold ${hours === option.value ? "border-primary bg-primary/10 text-primary" : "border-border bg-background text-foreground"}`}>{option.label}</button>
                ))}
              </div>
            </fieldset>
            {setupError && <p className="mt-3 text-sm text-destructive">{setupError}</p>}
            <button type="submit" disabled={saving} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-60">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarCheck2 className="h-4 w-4" />}
              {saving ? "Building today's plan…" : "Create my plan"}
            </button>
          </form>
        ) : (
          <>
            <section className="rounded-2xl bg-gradient-to-br from-primary/10 to-accent/10 p-4 ring-1 ring-primary/20">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-primary">{plan.mode === "adaptive" ? "Adaptive plan" : "Basic plan"}</p>
                  <p className="mt-1 text-sm font-semibold">Exam: {new Date(`${plan.examDate}T00:00:00`).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}</p>
                </div>
                <span className="rounded-full bg-background px-3 py-1 text-xs font-semibold text-muted-foreground">{plan.hoursPerDay === 0.5 ? "30 min" : `${plan.hoursPerDay} h`}/day</span>
              </div>
            </section>

            <section className="mt-5">
              <div className="mb-2 flex items-end justify-between">
                <div><h2 className="text-base font-bold">Today</h2><p className="text-xs text-muted-foreground">Start a task, then tick it when you're done.</p></div>
                <span className="text-xs font-semibold text-primary">{snapshot.tasks.filter((t) => t.status === "done").length}/{snapshot.tasks.length} done</span>
              </div>
              <StudyTaskList tasks={snapshot.tasks} onDone={tick} />
            </section>

            {snapshot.summary && (
              <section className="mt-6 rounded-2xl bg-card p-4 ring-1 ring-border/60">
                <h2 className="flex items-center gap-2 text-sm font-bold"><TrendingUp className="h-4 w-4 text-primary" /> Your last 7 days</h2>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-primary/10 p-3"><p className="text-2xl font-bold text-primary">{snapshot.summary.tasksDone}</p><p className="text-xs text-muted-foreground">tasks done</p></div>
                  <div className="rounded-xl bg-secondary p-3"><p className="text-2xl font-bold">{snapshot.summary.tasksTotal}</p><p className="text-xs text-muted-foreground">tasks planned</p></div>
                </div>
                <SummaryList title="Topics improved" items={snapshot.summary.improved} empty="Finish a CBT or revise a saved mistake to see progress." />
                <SummaryList title="Still needs work" items={snapshot.summary.weak} empty="No weak areas flagged right now." />
              </section>
            )}
          </>
        )}
        {error && <p className="mt-4 rounded-xl bg-secondary p-3 text-xs text-muted-foreground">{error}</p>}
      </main>
    </div>
  );
}

function SummaryList({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  return (
    <div className="mt-4">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>
      {items.length ? (
        <div className="mt-2 flex flex-wrap gap-1.5">{items.map((item) => <span key={item} className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground"><CheckCircle2 className="h-3 w-3 text-primary" />{item}</span>)}</div>
      ) : <p className="mt-1.5 text-xs text-muted-foreground">{empty}</p>}
    </div>
  );
}
