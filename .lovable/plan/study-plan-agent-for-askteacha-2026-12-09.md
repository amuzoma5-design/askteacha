# Study Plan agent for AskTeacha

## What students will see
- New "Study Plan" page plus a "Today" card on Home (replaces the current one-off daily guide card).
- First visit: a short setup asking exam date (pre-filled if already in the profile) and hours per day (30 min / 1 h / 2 h / 3 h+). Then the plan is generated.
- Today card: 2-4 tasks with a time estimate and a "Start" button that opens the right screen:
  - Revise a topic -> tutor (question pre-filled)
  - Error notebook drill -> Notebook, filtered to that subject
  - CBT -> CBT page with subject and question count pre-selected
  - Past questions -> Past Questions with exam/subject pre-selected
- Tick a task done (also auto-ticked when a CBT for that subject is finished).
- Weekly summary: tasks done, topics improved, topics still weak.

## How the plan adapts
- Weak topics come first: error notebook mistakes (not yet revised), low CBT scores (<50%), weak subjects in the profile.
- Syllabus coverage: a fixed per-subject topic list (WAEC/NECO/JAMB core topics) is spread over the days left, so every topic is touched at least once before the exam date.
- Missed days: when a student returns, unfinished past tasks are not stacked. The remaining topics are re-spread over the remaining days, and today stays at 2-4 tasks within their daily hours.
- Free plan: basic plan — a fixed weekly topic rotation, 2 tasks/day, no AI rebalancing, simple summary.
- Trial and Foundation: full adaptive plan — AI-built daily tasks using notebook, CBT results and history, rebalancing, and "topics improved" tracking.
- Starting a CBT or past-question set from a task still counts against Free limits as today; plans.ts stays untouched (the basic/full split is decided in the new study-plan code using the student's current plan).

## Slow connections and phones
- Today's tasks are generated once per day and stored; opening the page reads saved data only (no AI call).
- Last plan is cached on the phone so the card shows instantly / offline; ticking done works offline and syncs later.
- Same green classroom styling and card layout as Home/Notebook.

## Technical details
New tables (RLS: student reads/writes only their own rows; admins read; grants for authenticated + service_role):
- `study_plans`: user_id (unique), exam_date, hours_per_day, mode ('basic'|'adaptive'), topic_queue jsonb (remaining syllabus topics with priority), last_generated_on date, updated_at.
- `study_tasks`: user_id, plan_date, kind ('revise'|'notebook'|'cbt'|'past_questions'), subject, topic, minutes, link params jsonb, status ('pending'|'done'|'skipped'), completed_at. Index (user_id, plan_date desc).
- `past_question_results` is not added; past-question use is read from existing `usage_events`.
- Profile: `exam_date` already exists; `hours_per_day` lives on `study_plans`.

Files:
- `src/lib/syllabus.ts` — topic lists per subject.
- `src/lib/study-plan.functions.ts` — server functions (requireSupabaseAuth): `getStudyPlan`, `setupStudyPlan`, `getTodayTasks` (generates today if missing, rebalances after missed days, marks old pending as skipped), `completeTask`, `getWeeklySummary`. Adaptive mode calls Gemini with the same model list / fallback as `api/public/guide.ts` (shared into a small server helper, behaviour unchanged).
- `src/lib/study-plan-logic.ts` — pure rebalancing/priority logic + tests (cap 2-4 tasks, fits daily hours, no pile-up after missed days, free = basic).
- `src/routes/study-plan.tsx` — setup, Today, weekly summary.
- `src/routes/home.tsx` — Today card replaces TutorPlan; `cbt.tsx`, `past-questions.tsx`, `notebook.tsx` — read optional search params to pre-select subject/count; CBT completion ticks matching task.

## Things I'm unsure about
1. Should the new Today card replace the existing "daily guide" card on Home, or sit beside it? (Plan assumes replace.)
2. "Topics improved" needs topic-level results; CBT is subject-level today. Plan assumes: improved = notebook mistake marked revised, or CBT score in that subject went up.
3. The syllabus topic list will be a curated summary, not the official full syllabus document.
4. Free plan "basic" = 2 non-AI tasks/day — confirm that is enough.
