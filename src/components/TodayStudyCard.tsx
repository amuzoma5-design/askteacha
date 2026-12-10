import { Link } from "@tanstack/react-router";
import { CalendarCheck2, ChevronRight, Loader2 } from "lucide-react";
import { useStudyPlan } from "@/hooks/useStudyPlan";
import { StudyTaskList } from "@/components/StudyTaskList";

export function TodayStudyCard() {
  const { snapshot, loading, error, tick } = useStudyPlan();

  return (
    <section className="mt-4 rounded-2xl bg-card p-4 ring-1 ring-border/60">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold">
          <CalendarCheck2 className="h-4 w-4 text-primary" />
          Today's study plan
        </h2>
        <Link to="/study-plan" className="flex items-center text-[11px] font-semibold text-primary">
          {snapshot?.plan ? "Open plan" : "Set up"} <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {loading && !snapshot ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading your plan…</p>
      ) : !snapshot?.plan ? (
        <>
          <p className="text-sm text-muted-foreground">Get 2–4 personal tasks each day, based on your exam, weak areas and progress.</p>
          <Link to="/study-plan" className="mt-3 inline-flex rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">Create my study plan</Link>
        </>
      ) : (
        <StudyTaskList tasks={snapshot.tasks} onDone={tick} />
      )}
      {error && <p className="mt-3 text-xs text-muted-foreground">{error}</p>}
    </section>
  );
}
