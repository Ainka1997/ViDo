# ViDo — Intelligent Layer Blueprint & Exploration Plan

> **Status:** Exploration / Discovery (no architecture option locked yet)  
> **Scope:** Non-LLM intelligence foundation with a clean contract for optional future LLM capabilities  
> **Related Docs:** [Idea.md](../Idea.md) · [context.md](../context.md) · [MILESTONES.md](../MILESTONES.md) · [FOLDER_STRUCTURE.md](../FOLDER_STRUCTURE.md)

---

## 1. Vision & Core Principles

ViDo's intelligent layer is designed to feel **native, calm, and trustworthy** — not a bolted-on chatbot. Because ViDo already captures `dueDate`, `dueTime`, `priority`, `category`, `createdAt`, `completedAt`, timestamped `checkpoints`, `calendar` events, and `team` assignments/milestones, a large amount of intelligence works **without any LLM, API keys, or external data sharing**.

### Non-Negotiable Principles
1. **Explainable by default:** Every score, warning, or suggestion must state *why* it appeared (e.g., *"Due in 18h with no checkpoint logged"* or *"Based on your last 14 Work tasks"*).
2. **Human-in-the-loop:** Suggestions never auto-move deadlines, auto-change priorities, or auto-reassign team deliverables. Every action uses **Accept / Edit / Dismiss**.
3. **Calm, non-guilt tone:** Factual and supportive phrasing only (no *"You're failing"* or guilt-driven productivity copy).
4. **Private & strictly scoped:** Personal task signals stay isolated per `userId` and never leak into another user's predictions or into Team Space metrics.
5. **Earned confidence:** Never display fake precision (like *"74% late risk"*) before enough real history exists.
6. **Non-LLM backbone first:** Use deterministic rules and classical statistics for reliability, speed, and zero cost; keep LLMs strictly as an optional future layer for open-ended language generation.

---

## 2. Capability Landscape (Zero LLM Required)

### Tier 1 — Deterministic Rules & Heuristics *(Day-1 value, minimal/no history)*
| Capability | Signals Used | User-Facing Output |
|---|---|---|
| **Deadline-Risk Score (`Low` / `Medium` / `High`)** | Time remaining vs. category average duration, priority, number of checkpoints logged, overdue streak | *"At risk — due in 18h, no checkpoint logged yet."* |
| **Smart Priority Suggestions** | Due date proximity, category urgency, backlog age, overdue status | *"Suggested: High (due tomorrow, currently unset)."* — one-click Accept / Dismiss |
| **"What Should I Do Next?" Ranking** | Weighted score: urgency + priority + staleness + calendar gap | Top 1–3 focus picks on Dashboard |
| **Stale / Neglected Task Detection** | Days since last checkpoint while `state === 'active'` | *"No update in 5 days — log progress or reschedule?"* |
| **Overload & Scheduling Conflict Check** | Tasks due per day + existing calendar events | *"Thursday has 7 due tasks and 3 meetings — move 2 to Friday?"* |
| **Rule-Based Follow-Up Prompts** | Keywords in latest checkpoint note (`blocked`, `waiting`, `review`, `pending`, `call`, `send`) | *"Looks blocked on someone — add a follow-up check?"* |
| **Duplicate / Similar Task Warning** | Normalized token/trigram overlap or edit distance against active tasks | *"Similar active task exists: Review Q4 budget."* |
| **Template-Based Daily / Weekly Briefing** | Counts of due today, overdue, completed on-time vs. late, busiest category, streak | *"Yesterday you finished 4/5 on time. 2 overdue tasks need attention today."* |

### Tier 2 — Statistical & Classical ML *(History-driven, aligns with `Idea.md` dataset)*
References the **1,786-record household dataset** described in [Idea.md](../Idea.md) (`added date`, `deadline date`, `completion date`, `20` recurring task types, `1,779` completed / `7` incomplete, `966` late / `813` on-time).

| Capability | Technique | Outcome |
|---|---|---|
| **Late-Completion Risk Prediction** | Logistic Regression / Random Forest / Gradient Boosting | Calibrated probability + top contributing factors |
| **Realistic Deadline Recommendation** | Quantile estimation (p75 / p80 of historical duration by category/type) | *"Tasks like this usually take 4 days — consider Saturday."* |
| **Next Recurring Task Prediction** | Inter-arrival time analysis (median gap / exponential smoothing) | *"Last done 13 days ago (avg every 14) — add for tomorrow?"* |
| **Delay Pattern Discovery** | Grouped delay stats by weekday, time of day, priority, and category | *"88% on-time in the morning; Friday deadlines slip more often."* |
| **Optimal Work-Day / Time Suggestion** | Completion heatmap (day × hour) + open calendar slots | Best slot when creating or rescheduling a task |
| **Team Workload Balancing** | Active deliverables, overdue count, and turnaround per member | *"Alex has 8 active deliverables; Maya has 2 — consider splitting."* |
| **Anomaly Detection** | Z-score / IQR vs. rolling personal or team baseline | *"Overdue count is 3× above your 4-week average."* |
| **On-Time Confidence Forecasting** | Rolling completion rate + remaining weekly load | *"At your current pace, 3 of this week's 8 tasks may slip."* |

### Tier 3 — Smart Input & Search *(Still zero LLM)*
- **Natural-language quick capture** (regex + date parser such as `chrono-node`):  
  `"Submit tax form next friday 5pm high #personal"` → populates `title`, `dueDate`, `dueTime`, `priority`, and `category`.
- **Auto-category & auto-priority hints while typing:**  
  Keyword fallback → Naive Bayes / TF-IDF counts learned from the user's own past tasks.
- **Fuzzy / semantic-lite search:**  
  Prefix + typo tolerance + synonym map (`bill ↔ invoice ↔ payment`) + BM25/TF-IDF ranking.
- **Checkpoint log auto-tagging:**  
  Rule-based labels (`Update`, `Blocker`, `Waiting`, `Decision`) without requiring manual tags.

### Where an LLM *Actually* Adds Value Later
- Breaking vague open-ended goals (*"Launch my portfolio site"*) into custom subtasks.
- Writing nuanced prose summaries across long free-form checkpoint histories.
- Conversational Q&A over arbitrary notes and team discussions.
- Understanding subtle tone/context in unstructured threads.

---

## 3. Solving the Cold-Start Problem (Progressive Personalization)

Users earn deeper intelligence over three explicit `dataReadiness` stages (with confidence gating so ML probabilities stay hidden until minimum sample thresholds are met — e.g. **`≥ 20` completed tasks** for late-risk stats, **`≥ 3` repeats** for recurring suggestions):

| Stage | Typical Data | Intelligence Source | What Is Shown |
|---|---|---|---|
| **1. `cold` (Cold Start)** | 0–9 completed tasks | Explicit task fields (`dueDate`, `dueTime`, `priority`, `category`, `checkpoints.length`) + universal rules + calendar density + optional Day-1 preferences | Overload warnings, stale nudges, rule-based priority hints, quick-add parsing, duplicate warnings, blocker detection |
| **2. `warming` (Warm Start)** | ~10–30 completed tasks | **Bayesian smoothing / shrinkage** blending a baseline prior (dataset prior or neutral defaults) with early personal stats (`0` tasks → 100% baseline, `5` tasks → ~20% personal / 80% baseline, `30+` tasks → ~80%+ personal) | **Rolling medians**, first recurring cycle hints (2+ occurrences), early keyword→category counts |
| **3. `personalized` (Full Personalization)** | ~50+ completed tasks | Personal profile stats heavily weighted + optional lightweight per-user classical ML | Calibrated late-risk probability, p75 deadline recommendations, day/hour heatmaps, recurring predictions with **confidence intervals**, anomaly detection, team workload insights |

### Optional Day-1 Preferences (10 Seconds, Skippable)
- **Role / use focus** (`Individual` / `Household` / `Student` / `Team`) — tunes default wording & baseline category weights.
- **Preferred working hours / days** (e.g., Mon–Fri, 9–6) — improves scheduling suggestions.
- **Reminder / planning style** (`Calm` / `Proactive`) — controls nudge volume.

### `/preview` vs. `/workspace`
- **`/preview` (Demo User):** Uses deterministic sample history so guests immediately see all three stages (risk badges, briefing, pattern insights).
- **`/workspace` (Real Users):** Starts honestly in `cold` mode and shows a calm progress note in Insights/Analytics (e.g., *"Complete 10 more tasks to unlock personalized deadline patterns"* — motivating, never guilt-driven).

---

## 4. Multi-Tenant Per-User Modeling

You do **not** run a separate server or heavy model per user. Four standard production patterns scale cleanly:

| Approach | How It Works | What's Stored Per User | Pros / Trade-offs |
|---|---|---|---|
| **1. One Shared Model + Per-User Features** *(most common)* | One global model learns general patterns (e.g., *"tasks with no updates and tight deadlines slip often"*). At prediction time, you pass in **that user's own numbers** (their avg completion time, overdue rate, active load, weekday rate). | Just a small JSON stats row in the DB (~1–2 KB) | Works even with little data, super cheap, one model to maintain, zero cross-user data leakage at inference. |
| **2. Global Base Model + Per-User Calibration** *(sweet spot for ViDo!)* | Start with a shared baseline prediction (e.g., `base_risk = 0.45`), then adjust it using a tiny per-user offset/multiplier learned from their feedback and history (e.g., *"Maya finishes `Work` tasks 30% faster than baseline, `Personal` 20% slower"*). | Tiny JSON weights / offsets (`userId` → category biases, weekday multipliers, Bayesian counters) | Smoothly handles cold start, fast to update in real time after every completed task, **completely explainable**. |
| **3. Cohort / Persona Models** | Group users by rough usage style (`Individual`, `Household`, `Student`, `Team`) — either chosen in Settings or inferred from task mix — and train **1 model per cohort** (4 models total, not 40,000). | Only their `cohortId` + personal stats | Better Day-1 defaults than a single global average (a student's deadline rhythms ≠ a household's). |
| **4. Dedicated Tiny Model Per User** | Actually fit a separate tiny classical model (e.g., Logistic Regression, Naive Bayes, or Ridge) on **only that user's** completed tasks. | Serialized small weight vector (~5–50 KB JSON blob in DB per `userId`) | Total data isolation (zero shared training needed!) and deeply personal — only worth triggering once a user has **50–100+ completed tasks**. |

### Conceptual `UserIntelligenceProfile` (Derived, Scoped by `userId`)

```text
Task Created / Updated / Logged / Completed / Rescheduled
                        │
                        ▼
    Update UserIntelligenceProfile (scoped by userId)
    ├── readiness: 'cold' | 'warming' | 'personalized'
    ├── cohort: 'individual' | 'household' | 'student' | 'team'
    ├── categoryStats: { [categoryId]: { count, medianDays, lateRate } }
    ├── weekdayLateRate: { mon..sun }
    ├── keywordCategoryCounts: { [token]: { [categoryId]: count } }
    ├── recurringPatterns: { [key]: { avgGapDays, lastDate, occurrences } }
    ├── calibrationBias: number
    └── updatedAt / windowStart
                        │
                        ▼
    Insight Engine (baseline rules/model + blended personal profile)
                        │
                        ▼
    Structured Insight[] + Plain-Language Reason
```

> **Update cadence:** Per-user stats and Bayesian counters update **incrementally (<1 ms)** on every task event with zero downtime. Shared/cohort baseline models (if trained on an anonymized dataset) only retrain **periodically** (e.g., weekly/monthly offline script in `intelligent-layer/`).

> **Example — same task, two users:**  
> Task: *"Prepare monthly report"* (due in 2 days, no checkpoints yet).  
> - **User A** (92% on-time, usually finishes Work tasks in ~1 day): **`Low risk`** — *"You typically finish Work tasks on time."*  
> - **User B** (12 overdue items, Friday deadlines often slip): **`High risk`** — *"Heavy backlog and Friday deadlines often slip — start today or shift to Monday?"*

---

## 5. Runtime Placement & Hosting Options *(Open Decision)*

### Clear Responsibility Split
- **Backend (source of truth for `/workspace`):**
  - Enforces auth (`FirebaseAuthGuard`) and strict `userId` / team-membership isolation.
  - Persists `UserIntelligenceProfile`, feedback logs, and derived metrics in SQLite/PostgreSQL.
  - Computes team-wide workload insights without exposing any member's private data.
  - Hosts any future scheduled ML training jobs or secret LLM API keys.
- **Frontend (instant UX + `/preview`):**
  - Instant as-you-type quick-add text parsing (zero network latency).
  - Rendering insight badges, explanation tooltips, and Accept/Edit/Dismiss controls.
  - Running pure deterministic logic against `SAMPLE_TASKS` in `/preview`.

### Backend Hosting Options (TBD)
1. **Option 1 — NestJS TypeScript module (`server/src/intelligence/`):** Zero extra runtime (`npm run dev:all` still covers everything). Ideal for rules, scoring, Bayesian smoothing, Naive Bayes/TF-IDF, and lightweight linear models (<1 ms latency).
2. **Option 2 — Separate Python service (`intelligent-layer/`, e.g., FastAPI):** Ideal for `scikit-learn`, `pandas`, Jupyter notebooks, and experiments on the 1,786-record household dataset. NestJS remains the auth/DB gatekeeper calling Python internally.
3. **Option 3 — Frontend-only pure logic first (`src/data/intelligence/`):** Fastest prototype working identically in `/preview` and `/workspace` before adding DB persistence.

*(Options 1 and 2 can also coexist cleanly later: TypeScript for real-time online scoring + Python for offline training/experiments.)*

---

## 6. Current Schema & Signal Gaps to Consider

Small optional additions to `UserTask` / `TeamTask` would dramatically improve signal quality later:

| Proposed Field | Why It Matters |
|---|---|
| `rescheduleCount` + previous due date(s) | Postponing a task repeatedly is one of the strongest predictors of late completion |
| `effort` (`'s' \| 'm' \| 'l'` or `estimatedMinutes`) | Separates a 5-minute errand from a 2-day project |
| `suggestionFeedback` log (`accepted`, `dismissed`, `snoozed`, `edited`) | Required to evaluate and refine suggestions over time |
| Optional checkpoint tag (`update`, `blocker`, `waiting`, `decision`) | Cleaner signal than fragile keyword matching alone |
| `recurrenceGroupId` / `templateKey` | Exact linkage for repeated tasks instead of fuzzy title matching only |
| `pauseWindows` (vacation / away dates) | Prevents artificial late-rate spikes when a user steps away |

---

## 7. Feedback Loop, Anti-Noise & UX Placement

### Anti-Noise Guardrails
- **Suggestion budget:** Max 2–3 visible nudges on Dashboard; no intrusive pop-ups.
- **Cooldowns:** Dismissing a suggestion on a task suppresses repeating that same signal for that task.
- **Dismiss vs. real risk:** Repeatedly dismissing risk warnings must *not* silently hide genuinely overdue items.

### Natural Placement in Existing ViDo Views
- **Dashboard (`Make today count`):** Top 1–3 focus picks, overload warning, template daily briefing.
- **All Tasks table:** Subtle **Risk** indicator with tooltip reason, stale hint, duplicate notice.
- **Quick Add / Create Task:** Inline natural-language parser + predicted category/priority/deadline hint.
- **Task Inspector (Checkpoint Log):** Blocker/waiting follow-up prompt.
- **Calendar:** Heavy-day density indicator + reschedule slot suggestion.
- **Analytics:** Late-completion breakdown by weekday/category, recurring cycle insights, readiness progress.
- **Team Space:** Balanced workload view & neglected-deliverable nudges for leads.

---

## 8. Privacy, Ethics & Team Space Fairness

- **No surveillance or employee leaderboards:** Team insights focus on *bottlenecks and workload balance*, never "slowest member" rankings or member-vs-member lateness shaming.
- **Hard wall between personal & team data:** A user's private `/workspace` habits never influence team predictions and are never visible to Team Leads.
- **No cross-user text leakage:** Raw task titles, descriptions, and checkpoint notes never enter another user's model or keyword dictionary.
- **Minimal personal data:** Only behavioral task metadata inside ViDo — no external tracking.

---

## 9. Evaluation & Benchmarking

Always compare against a simple baseline (e.g., *"due < 24h = High"* or *"always predict global median duration"*). Keep ML only where it measurably beats simple rules.

### Offline Metrics (Historical / Dataset Experiments)
- **Late-risk prediction:** Precision, Recall, ROC-AUC, and **Calibration** (Brier score / reliability curve — when the model predicts 70%, ~70% should actually finish late).
- **Deadline estimation:** MAE and median absolute error (in days).
- **Recurring prediction:** Hit rate within ±N days of actual recurrence.

### Online Product Metrics (After Launch)
- **Accept rate** vs. **Dismiss rate** per insight type.
- **Nudge-to-action rate** (users who actually rescheduled, logged a note, or reprioritized).
- **On-time completion lift** without hurting retention or increasing annoyance.

---

## 10. Failure Modes, Drift & Recovery

- **100% rebuildable profile:** `UserIntelligenceProfile` is strictly derived from raw task records — a single rebuild job/command can regenerate it cleanly if corrupted or after logic upgrades.
- **Habit drift over time:** Use rolling windows / exponential decay (recent 60–90 days weighted higher than old history) so life changes (new job, semester end) adapt naturally.
- **Vacation / pause mode:** Exclude paused date windows from late-rate and anomaly calculations.
- **Graceful degradation:** If the intelligence service is unavailable or disabled, core task management works identically with zero errors.

---

## 11. User Control & Plugin Model

Following ViDo's existing **Daily Goal** optional-plugin pattern:
- **Master toggle** + granular switches in **Settings → Optional Plugins** (e.g., *Smart Focus Picks*, *Deadline Risk Hints*, *Quick-Add Parser*, *Team Workload Insights*).
- **Inspectability:** A *"What ViDo has learned"* panel showing current `readiness` stage, sample counts, top detected patterns, and a **Reset learned profile** action.
- **Data deletion:** Deleting a user account or resetting intelligence permanently clears their profile and feedback records.

---

## 12. Rollout Strategy & Unified LLM-Ready Contract

```mermaid
flowchart LR
    A["Phase 0: Schema & Dataset Prep"] --> B["Phase 1: Shadow Mode\n(Compute & log silently)"]
    B --> C["Phase 2: Soft Hints\n(Dismissible badges + tooltips)"]
    C --> D["Phase 3: Active Suggestions\n(Accept / Edit / Dismiss + briefing)"]
    D --> E["Phase 4: Classical ML\n(Per-user calibration + dataset models)"]
    E --> F["Phase 5: Optional LLM Layer\n(Same Insight contract)"]
```

### Unified `Insight` Contract
Every heuristic rule, statistical estimator, ML model, *and* future LLM outputs the exact same shape so the UI, feedback loop, and trust controls never need rewriting:

```ts
export interface Insight {
  id: string;
  scope: 'personal' | 'team';
  type:
    | 'deadline_risk'
    | 'priority_suggestion'
    | 'focus_pick'
    | 'stale_task'
    | 'overload_warning'
    | 'follow_up_prompt'
    | 'duplicate_warning'
    | 'recurring_prediction'
    | 'deadline_recommendation'
    | 'workload_balance'
    | 'briefing';
  targetTaskId?: string;
  title: string;
  reason: string;              // Plain-language explanation
  confidence: number;          // 0..1
  readiness: 'cold' | 'warming' | 'personalized';
  source: 'rule' | 'statistical' | 'ml' | 'llm';
  suggestedAction?: {
    kind: string;
    payload: Record<string, unknown>;
  };
  status: 'active' | 'accepted' | 'dismissed' | 'snoozed';
  expiresAt?: string;
}
```

---

## 13. Open Decisions (To Revisit Before Implementation)

| Decision | Options | Notes |
|---|---|---|
| First slice to build | Risk/briefing rules · Dataset ML notebook · Natural-language quick capture | Pick the highest-value slice first |
| Runtime placement | NestJS TS (`server/src/intelligence/`) · Python FastAPI (`intelligent-layer/`) · Frontend pure logic first | Can evolve from TS → TS + Python |
| Household dataset location & format | Local CSV inside `intelligent-layer/data/` (gitignored if private) | Mentioned in [Idea.md](../Idea.md) (`1,786` rows) |
| Schema additions timing | Add `rescheduleCount` + feedback table now vs. later | Needed before online evaluation |
| Plugin default state | Off by default (like Daily Goal) vs. Stage-1 hints on by default | Aligns with calm UX goals |
| Future LLM provider | None · Gemini · OpenAI · Local Ollama | Plugs into the same `Insight` contract |
