"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DayRibbon } from "@/components/day-ribbon";
import {
  addDays,
  formatClock,
  formatDuration,
  formatLongDate,
  formatShortDate,
  formatWeekday,
  atLocalTime,
  minutesFromTime,
  minutesNow,
  startOfWeek,
  timeFromMinutes,
  toDateKey,
  weekdayIndex,
} from "@/lib/dates";
import { loadLocalState, loadPersistedState, savePersistedState } from "@/lib/db";
import { downloadText, monthCsv } from "@/lib/export";
import { exportIcs, icsFilename, importIcs, mergeImportedCommitments } from "@/lib/ics";
import { createDemoState, createSampleState } from "@/lib/sample";
import {
  buildDayPlan,
  commitmentsForDate,
  completionSummary,
  detectConflicts,
  formatWindow,
  layoutBlocks,
  moveStepToDate,
  normalizeDay,
  placeStepAt,
} from "@/lib/schedule";
import { exportState, importState } from "@/lib/storage";
import type {
  AppState,
  Category,
  Commitment,
  DayMode,
  DayPlan,
  PlanStep,
  RecurringRule,
  ViewId,
} from "@/lib/types";

const VIEWS: { id: ViewId; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "week", label: "Week" },
  { id: "plan", label: "Plan" },
  { id: "history", label: "History" },
  { id: "settings", label: "Settings" },
];

const CATEGORIES: Category[] = ["work", "school", "home", "personal"];
const CATEGORY_LABEL: Record<Category, string> = {
  work: "Work",
  school: "School",
  home: "Home",
  personal: "Personal",
};
const HOUR_HEIGHT = 120;

type UndoState = {
  message: string;
  restore: () => void;
} | null;

function uid(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

function conflictCommitmentIds(
  commitments: Commitment[],
  conflicts: ReturnType<typeof detectConflicts>,
) {
  const ids = new Set(conflicts.flatMap((conflict) => (conflict.commitmentId ? [conflict.commitmentId] : [])));
  for (let i = 0; i < commitments.length; i += 1) {
    const current = commitments[i];
    if (current.allDay) continue;
    for (let j = i + 1; j < commitments.length; j += 1) {
      const other = commitments[j];
      if (other.allDay) continue;
      if (
        minutesFromTime(current.start) < minutesFromTime(other.end) &&
        minutesFromTime(other.start) < minutesFromTime(current.end)
      ) {
        ids.add(current.id);
        ids.add(other.id);
      }
    }
  }
  return ids;
}

function hoursBetween(start: string, end: string) {
  const from = Math.floor(minutesFromTime(start) / 60);
  const to = Math.ceil(minutesFromTime(end) / 60);
  return Array.from({ length: Math.max(1, to - from) }, (_, index) => from + index);
}

export function LifeOsApp({
  demo = false,
}: {
  demo?: boolean;
}) {
  const [today, setToday] = useState("");
  const [clock, setClock] = useState<Date | null>(null);
  const [state, setState] = useState<AppState | null>(null);
  const [saveError, setSaveError] = useState("");
  const holdWritesRef = useRef(false);
  const [undo, setUndo] = useState<UndoState>(null);
  const [redoState, setRedoState] = useState<AppState | null>(null);
  const [capture, setCapture] = useState("");
  const [pendingDuration, setPendingDuration] = useState<{ id: string; minutes: number; message: string } | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [commitmentOpen, setCommitmentOpen] = useState(false);
  const [editing, setEditing] = useState<Commitment | null>(null);
  const [showTimeline, setShowTimeline] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 981px)");
    const sync = () => setShowTimeline(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  const fileRef = useRef<HTMLInputElement>(null);
  const icsRef = useRef<HTMLInputElement>(null);
  const stateRef = useRef<AppState | null>(null);
  const updateRef = useRef<(next: AppState | ((prev: AppState) => AppState)) => void>(() => {});

  useEffect(() => {
    let cancelled = false;
    const boot = async () => {
      const instant = demo ? atLocalTime(new Date(), 10, 15) : new Date();
      if (!demo && navigator.storage?.persist) {
        void navigator.storage.persist();
      }
      setClock(instant);
      setToday(toDateKey(instant));
      if (demo) {
        const demoState = createDemoState(toDateKey(instant));
        stateRef.current = demoState;
        setState(demoState);
        return;
      }
      const local = loadLocalState();
      const opening = local ?? { state: createSampleState(toDateKey(instant)), corrupt: false };
      if (!cancelled) {
        stateRef.current = opening.state;
        setState(opening.state);
        if (opening.corrupt) {
          holdWritesRef.current = true;
          setSaveError(
            "The saved schedule in this browser could not be read. Life OS opened a sample week and has not overwritten the damaged copy. Import a backup to restore your schedule.",
          );
        }
      }
      const loaded = await loadPersistedState();
      if (cancelled) return;
      stateRef.current = loaded.state;
      setState(loaded.state);
      if (loaded.corrupt) {
        holdWritesRef.current = true;
        setSaveError(
          "The saved schedule in this browser could not be read. Life OS opened a sample week and has not overwritten the damaged copy. Import a backup to restore your schedule.",
        );
      }
    };
    void boot();
    return () => {
      cancelled = true;
    };
  }, [demo]);

  useEffect(() => {
    if (demo) return;
    const timer = window.setInterval(() => {
      const instant = new Date();
      setClock(instant);
      setToday(toDateKey(instant));
    }, 30000);
    return () => window.clearInterval(timer);
  }, [demo]);

  function update(next: AppState | ((prev: AppState) => AppState), recordUndo = true) {
    setState((prev) => {
      if (!prev) return prev;
      const resolved = typeof next === "function" ? next(prev) : next;
      const dataChanged =
        prev.blueprint !== resolved.blueprint ||
        prev.commitments !== resolved.commitments ||
        prev.recurring !== resolved.recurring ||
        prev.days !== resolved.days ||
        prev.lastBackupAt !== resolved.lastBackupAt;
      if (recordUndo && dataChanged) {
        const snapshot = prev;
        setUndo({
          message: "Change saved.",
          restore: () => {
            setRedoState(resolved);
            update(snapshot, false);
          },
        });
        setRedoState(null);
      }
      stateRef.current = resolved;
      if (!demo && !holdWritesRef.current) {
        void savePersistedState(resolved).then((ok) => {
          setSaveError(ok ? "" : "Could not save to this browser.");
        });
      }
      return resolved;
    });
  }
  useEffect(() => {
    updateRef.current = update;
  });

  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), 12000);
    return () => window.clearTimeout(timer);
  }, [undo]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const current = stateRef.current;
      if (!current) return;
      const target = event.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (event.key === "?" && !typing) {
        event.preventDefault();
        setHelpOpen(true);
      }
      if (typing || commitmentOpen || helpOpen) return;
      if ((event.target as HTMLElement | null)?.closest(".day-ribbon-track")) return;
      if (event.key.toLowerCase() === "n" && current.selectedDate === today) {
        event.preventDefault();
        setEditing(null);
        setCommitmentOpen(true);
      }
      if (event.key === "1" && current.selectedDate === today) {
        updateRef.current((prev) => ({
          ...prev,
          days: {
            ...prev.days,
            [today]: { ...normalizeDay(prev.days[today], today), mode: "full" },
          },
        }));
      }
      if (event.key === "2" && current.selectedDate === today) {
        updateRef.current((prev) => ({
          ...prev,
          days: {
            ...prev.days,
            [today]: { ...normalizeDay(prev.days[today], today), mode: "minimum" },
          },
        }));
      }
      if (event.key.toLowerCase() === "t") {
        updateRef.current((prev) => ({ ...prev, selectedDate: today, view: "today" }));
      }
      if (event.key === "ArrowLeft") {
        updateRef.current((prev) => ({ ...prev, selectedDate: addDays(prev.selectedDate, -1) }));
      }
      if (event.key === "ArrowRight") {
        updateRef.current((prev) => ({ ...prev, selectedDate: addDays(prev.selectedDate, 1) }));
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) {
          document.getElementById("redo-change")?.click();
        } else {
          document.getElementById("undo-change")?.click();
        }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [commitmentOpen, helpOpen, today]);

  const selectedDate = state?.selectedDate ?? today;
  const viewingToday = selectedDate === today;
  const day = normalizeDay(state?.days[selectedDate], selectedDate);
  const dayCommitments = useMemo(
    () =>
      state
        ? commitmentsForDate(
            state.commitments,
            state.recurring,
            selectedDate,
            weekdayIndex(selectedDate),
          )
        : [],
    [state, selectedDate],
  );
  const nowMinutes = clock ? minutesNow(clock) : null;
  const planNow = viewingToday ? nowMinutes : null;
  const plan = state ? buildDayPlan(state.blueprint, dayCommitments, day, planNow) : null;
  const conflicts = state ? detectConflicts(state.blueprint, dayCommitments, day, planNow) : [];
  const summary = state
    ? completionSummary(day, state.blueprint)
    : { basicsDone: 0, basicsTotal: 0, stepsDone: 0, stepsTotal: 0 };

  function patchDay(date: string, patch: Partial<typeof day>) {
    update((prev) => ({
      ...prev,
      days: {
        ...prev.days,
        [date]: { ...normalizeDay(prev.days[date], date), ...patch },
      },
    }));
  }

  function setMode(mode: DayMode) {
    if (selectedDate !== today) return;
    patchDay(today, { mode });
  }

  function toggleBasic(id: string) {
    if (selectedDate !== today) return;
    update((prev) => {
      const current = normalizeDay(prev.days[today], today);
      const nextDone = !current.basicsDone[id];
      return {
        ...prev,
        days: {
          ...prev.days,
          [today]: {
            ...current,
            basicsDone: { ...current.basicsDone, [id]: nextDone },
          },
        },
      };
    });
  }

  function toggleStep(id: string) {
    if (selectedDate !== today) return;
    update((prev) => {
      const current = normalizeDay(prev.days[today], today);
      const nextDone = !current.stepsDone[id];
      return {
        ...prev,
        days: {
          ...prev.days,
          [today]: {
            ...current,
            stepsDone: { ...current.stepsDone, [id]: nextDone },
          },
        },
      };
    });
  }

  function applyDuration(stepId: string, minutes: number) {
    const current = normalizeDay(state?.days[today], today);
    patchDay(today, {
      durationOverrides: {
        ...current.durationOverrides,
        [stepId]: Math.max(5, Math.min(480, minutes)),
      },
    });
  }

  function changeDuration(stepId: string, minutes: number) {
    if (selectedDate !== today || !state || !plan) return;
    const nextMinutes = Math.max(5, Math.min(480, minutes));
    const current = normalizeDay(state.days[today], today);
    const nextDay = {
      ...current,
      durationOverrides: { ...current.durationOverrides, [stepId]: nextMinutes },
    };
    const nextPlan = buildDayPlan(state.blueprint, dayCommitments, nextDay, planNow);
    const dropped = nextPlan.unplaced.filter(
      (item) => !plan.unplaced.some((currentItem) => currentItem.step.id === item.step.id),
    );
    if (dropped.length > 0) {
      setPendingDuration({
        id: stepId,
        minutes: nextMinutes,
        message: `${dropped.map((item) => item.step.title).join(", ")} would no longer fit.`,
      });
      return;
    }
    applyDuration(stepId, nextMinutes);
  }

  function addCapturedTask() {
    const title = capture.trim();
    if (!title || selectedDate !== today) return;
    const current = normalizeDay(state?.days[today], today);
    patchDay(today, {
      extras: [
        ...current.extras,
        { id: uid("extra"), title, minutes: 25, category: "personal" },
      ],
    });
    setCapture("");
  }

  function moveStep(step: PlanStep, toDate: string) {
    if (!state) return;
    update((prev) => ({
      ...prev,
      days: moveStepToDate(prev.days, selectedDate, toDate, step),
    }));
  }

  function placeInWindow(stepId: string, startMinutes: number) {
    if (selectedDate !== today) return;
    const current = normalizeDay(state?.days[today], today);
    patchDay(today, placeStepAt(current, stepId, timeFromMinutes(startMinutes)));
  }

  function saveCommitment(form: Commitment) {
    update((prev) => {
      const exists = prev.commitments.some((item) => item.id === form.id);
      return {
        ...prev,
        commitments: exists
          ? prev.commitments.map((item) => (item.id === form.id ? form : item))
          : [...prev.commitments, form],
      };
    });
    setCommitmentOpen(false);
    setEditing(null);
  }

  function deleteCommitment(id: string) {
    update((prev) => ({
      ...prev,
      commitments: prev.commitments.filter((item) => item.id !== id),
    }));
    setCommitmentOpen(false);
    setEditing(null);
  }

  if (!state || !today || !plan) {
    return (
      <div className="app-shell">
        <header className="masthead">
          <div className="brand">Life OS</div>
        </header>
        <main className="main" id="content">
          <header className="page-header">
            <div className="date-lockup">
              <p
                className="date-number"
                data-boot-date
                suppressHydrationWarning
                dangerouslySetInnerHTML={{ __html: "" }}
              />
              <div>
                <h1>Today</h1>
                <p>Opening today’s schedule.</p>
              </div>
            </div>
          </header>
        </main>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#content">Skip to content</a>
      <header className="masthead">
        <div className="brand">
          <svg viewBox="0 0 64 64" width="28" height="28" aria-hidden="true">
            <rect width="64" height="64" fill="#111111" />
            <rect x="6" y="24" width="18" height="16" fill="#f3f1ec" />
            <rect x="28" y="24" width="16" height="16" fill="none" stroke="#f3f1ec" strokeWidth="3" />
            <rect x="48" y="30" width="10" height="3" fill="#f3f1ec" />
          </svg>
          Life OS
        </div>
        <nav className="nav-list" aria-label="Main">
          {VIEWS.map((view) => (
            <button
              key={view.id}
              type="button"
              className="nav-button"
              aria-current={state.view === view.id ? "page" : undefined}
              onClick={() =>
                updateRef.current((prev) => ({
                  ...prev,
                  view: view.id,
                  selectedDate: view.id === "today" ? today : prev.selectedDate,
                }))
              }
            >
              {view.label}
            </button>
          ))}
        </nav>
        <p className="sidebar-note">
          {demo ? "Demo schedule. Nothing here is saved." : "Saved in this browser."}
        </p>
      </header>

      <main className="main" id="content">
        {demo ? (
          <div className="banner info" role="status">
            This demo uses a fictional schedule and a 10:15 AM clock. Open the app to keep your own schedule in this browser.
          </div>
        ) : null}
        {saveError ? <div className="banner">{saveError}</div> : null}
        {state.view === "today" ? (
          <TodayView
            today={today}
            selectedDate={selectedDate}
            viewingToday={viewingToday}
            dayMode={day.mode}
            summary={summary}
            plan={plan}
            conflicts={conflicts}
            commitments={dayCommitments}
            blueprint={state.blueprint}
            basicsDone={day.basicsDone}
            stepsDone={day.stepsDone}
            showTimeline={showTimeline}
            onToggleTimeline={() => setShowTimeline((value) => !value)}
            onSelectDate={(date) => update((prev) => ({ ...prev, selectedDate: date }))}
            onMode={setMode}
            onToggleBasic={toggleBasic}
            onToggleStep={toggleStep}
            onDuration={changeDuration}
            onMove={moveStep}
            onPlace={placeInWindow}
            onAdd={() => {
              setEditing(null);
              setCommitmentOpen(true);
            }}
            nowMinutes={nowMinutes}
            capture={capture}
            onCapture={setCapture}
            onAddCapture={addCapturedTask}
            onEdit={(item) => {
              setEditing(item);
              setCommitmentOpen(true);
            }}
          />
        ) : null}
        {state.view === "week" ? (
          <WeekView
            state={state}
            today={today}
            nowMinutes={nowMinutes}
            onSelect={(date) =>
              updateRef.current((prev) => ({ ...prev, selectedDate: date, view: "today" }))
            }
          />
        ) : null}
        {state.view === "plan" ? <PlanView state={state} onChange={update} /> : null}
        {state.view === "history" ? <HistoryView state={state} today={today} /> : null}
        {state.view === "settings" ? (
          <SettingsView
            state={state}
            today={today}
            demo={demo}
            fileRef={fileRef}
            icsRef={icsRef}
            onChange={(next) => {
              holdWritesRef.current = false;
              update(next);
            }}
            onImportError={(message) => setSaveError(message)}
          />
        ) : null}
      </main>

      <nav className="mobile-nav" aria-label="Main">
        {VIEWS.map((view) => (
          <button
            key={view.id}
            type="button"
            aria-current={state.view === view.id ? "page" : undefined}
            onClick={() =>
              updateRef.current((prev) => ({
                ...prev,
                view: view.id,
                selectedDate: view.id === "today" ? today : prev.selectedDate,
              }))
            }
          >
            {view.label}
          </button>
        ))}
      </nav>

      {undo || redoState ? (
        <div className="toast" role="status">
          <span>{undo?.message ?? "Change undone."}</span>
          {undo ? (
            <Button
              id="undo-change"
              variant="outline"
              size="sm"
              onClick={() => {
                undo.restore();
                setUndo(null);
              }}
            >
              Undo
            </Button>
          ) : null}
          {redoState ? (
            <Button
              id="redo-change"
              variant="outline"
              size="sm"
              onClick={() => {
                update(redoState);
                setRedoState(null);
              }}
            >
              Redo
            </Button>
          ) : null}
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(pendingDuration)}
        title="This change does not fit"
        description={pendingDuration?.message ?? ""}
        confirmLabel="Change duration"
        onOpenChange={(open) => {
          if (!open) setPendingDuration(null);
        }}
        onConfirm={() => {
          if (!pendingDuration) return;
          applyDuration(pendingDuration.id, pendingDuration.minutes);
          setPendingDuration(null);
        }}
      />

      <CommitmentDialog
        key={`${commitmentOpen ? "open" : "closed"}-${editing?.id ?? "new"}`}
        open={commitmentOpen}
        date={selectedDate}
        value={editing}
        readOnly={!viewingToday || Boolean(editing?.recurringId)}
        onOpenChange={setCommitmentOpen}
        onSave={saveCommitment}
        onDelete={deleteCommitment}
        onOpenPlan={() => {
          setCommitmentOpen(false);
          setEditing(null);
          updateRef.current((prev) => ({ ...prev, view: "plan" }));
        }}
      />

      <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Keyboard shortcuts</DialogTitle>
            <DialogDescription>These work when you are not typing in a field.</DialogDescription>
          </DialogHeader>
          <ul className="help-list">
            <li><kbd>N</kbd> Add a commitment</li>
            <li><kbd>1</kbd> Full day</li>
            <li><kbd>2</kbd> Minimum day</li>
            <li><kbd>T</kbd> Jump to today</li>
            <li><kbd>←</kbd> <kbd>→</kbd> Previous or next day</li>
            <li><kbd>?</kbd> This list</li>
            <li><kbd>Ctrl</kbd> <kbd>Z</kbd> Undo</li>
            <li><kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>Z</kbd> Redo</li>
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TodayView({
  today,
  selectedDate,
  viewingToday,
  dayMode,
  summary,
  plan,
  conflicts,
  commitments,
  blueprint,
  basicsDone,
  stepsDone,
  showTimeline,
  onToggleTimeline,
  onSelectDate,
  onMode,
  onToggleBasic,
  onToggleStep,
  onDuration,
  onMove,
  onPlace,
  onAdd,
  nowMinutes,
  capture,
  onCapture,
  onAddCapture,
  onEdit,
}: {
  today: string;
  selectedDate: string;
  viewingToday: boolean;
  dayMode: DayMode;
  summary: ReturnType<typeof completionSummary>;
  plan: DayPlan;
  conflicts: ReturnType<typeof detectConflicts>;
  commitments: Commitment[];
  blueprint: AppState["blueprint"];
  basicsDone: Record<string, boolean>;
  stepsDone: Record<string, boolean>;
  showTimeline: boolean;
  onToggleTimeline: () => void;
  onSelectDate: (date: string) => void;
  onMode: (mode: DayMode) => void;
  onToggleBasic: (id: string) => void;
  onToggleStep: (id: string) => void;
  onDuration: (id: string, minutes: number) => void;
  onMove: (step: PlanStep, date: string) => void;
  onPlace: (stepId: string, startMinutes: number) => void;
  onAdd: () => void;
  nowMinutes: number | null;
  capture: string;
  onCapture: (value: string) => void;
  onAddCapture: () => void;
  onEdit: (item: Commitment) => void;
}) {
  const hours = hoursBetween(blueprint.dayStart, blueprint.dayEnd);
  const windowStart = minutesFromTime(blueprint.dayStart);
  const windowEnd = minutesFromTime(blueprint.dayEnd);
  const showNow =
    viewingToday && nowMinutes != null && nowMinutes >= windowStart && nowMinutes <= windowEnd;
  const nowTop = nowMinutes == null ? 0 : ((nowMinutes - windowStart) / 60) * HOUR_HEIGHT;
  const firstUnplaced = plan.unplaced[0]?.step;
  const [selectedRibbonId, setSelectedRibbonId] = useState<string | null>(null);
  const [shiftNote, setShiftNote] = useState("");
  const [capacityNote, setCapacityNote] = useState("");
  const previousPlacement = useRef("");
  const previousMode = useRef(dayMode);
  const placementSignature = plan.placed.map((item) => `${item.step.id}@${item.start}`).join("|");
  const selectedFree = selectedRibbonId?.startsWith("free-")
    ? plan.remainingWindows.find((window) => `free-${window.start}` === selectedRibbonId)
    : undefined;

  useEffect(() => {
    const previous = previousPlacement.current;
    previousPlacement.current = placementSignature;
    if (!previous || previous === placementSignature) return;
    const before = new Map(
      previous.split("|").filter(Boolean).map((entry) => {
        const [id, start] = entry.split("@");
        return [id, start] as const;
      }),
    );
    const moved = plan.placed.find((item) => before.has(item.step.id) && before.get(item.step.id) !== item.start);
    setShiftNote(
      moved
        ? `${moved.step.title} now starts at ${formatClock(moved.start)}.`
        : "",
    );
  }, [placementSignature, plan.placed]);

  useEffect(() => {
    if (previousMode.current === dayMode) return;
    previousMode.current = dayMode;
    setCapacityNote(
      dayMode === "minimum"
        ? `Minimum day keeps ${plan.steps.map((step) => step.title).join(", ")}.`
        : `Full day places ${plan.placed.length} flexible ${plan.placed.length === 1 ? "task" : "tasks"}.`,
    );
  }, [dayMode, plan.placed.length, plan.steps]);

  useEffect(() => {
    if (!selectedRibbonId) return;
    const node = document.querySelector(`[data-schedule-id="${selectedRibbonId}"]`);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    node?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  }, [selectedRibbonId]);

  const allDayItems = commitments.filter((item) => item.allDay);
  const timedCommitments = commitments.filter((item) => !item.allDay);
  const agenda = [
    ...timedCommitments.map((item) => ({
      kind: "fixed" as const,
      start: minutesFromTime(item.start),
      item,
    })),
    ...plan.placed.map((item) => ({
      kind: "flexible" as const,
      start: item.startMinutes,
      item,
    })),
    ...plan.remainingWindows.map((window) => ({
      kind: "free" as const,
      start: window.start,
      item: window,
    })),
  ].sort((a, b) => a.start - b.start);

  return (
    <>
      <header className="page-header">
        <div className="date-lockup">
          <p className="date-number">{Number(selectedDate.slice(8))}</p>
          <div>
            <h1>{viewingToday ? "Today" : formatWeekday(selectedDate)}</h1>
            <p>
              {formatLongDate(selectedDate)}
              {viewingToday ? "" : " · Earlier days stay as saved"}
            </p>
          </div>
        </div>
        <div className="header-actions">
          <Button variant="outline" onClick={() => onSelectDate(addDays(selectedDate, -1))}>
            Previous
          </Button>
          <Button variant="outline" onClick={() => onSelectDate(today)}>
            Today
          </Button>
          <Button variant="outline" onClick={() => onSelectDate(addDays(selectedDate, 1))}>
            Next
          </Button>
        </div>
      </header>

      <div className="header-actions capacity-bar">
        <div className="mode-switch" role="group" aria-label="Day capacity">
          <button type="button" aria-pressed={dayMode === "full"} disabled={!viewingToday} onClick={() => onMode("full")}>
            Full day
          </button>
          <button type="button" aria-pressed={dayMode === "minimum"} disabled={!viewingToday} onClick={() => onMode("minimum")}>
            Minimum day
          </button>
        </div>
        <p className="meta">
          {plan.needed > plan.free
            ? `${formatDuration(plan.needed - plan.free)} over`
            : `${formatDuration(plan.free)} free`}
          {" · "}
          {formatDuration(plan.needed)} left in the plan
        </p>
        <Button onClick={onAdd} disabled={!viewingToday}>
          Add commitment
        </Button>
      </div>

      {viewingToday ? (
        <form
          className="capture-row"
          onSubmit={(event) => {
            event.preventDefault();
            onAddCapture();
          }}
        >
          <Label htmlFor="quick-capture">Add a task for today</Label>
          <div className="capture-controls">
            <Input
              id="quick-capture"
              value={capture}
              onChange={(event) => onCapture(event.target.value)}
              placeholder="Task name"
            />
            <Button type="submit" variant="outline" disabled={!capture.trim()}>
              Add task
            </Button>
          </div>
        </form>
      ) : null}

      <DayRibbon
        dayStart={blueprint.dayStart}
        dayEnd={blueprint.dayEnd}
        commitments={commitments}
        plan={plan}
        conflictIds={conflictCommitmentIds(commitments, conflicts)}
        selectedId={selectedRibbonId}
        onSelect={setSelectedRibbonId}
        nowMinutes={showNow ? nowMinutes : null}
        elapsedUntil={viewingToday ? nowMinutes : null}
      />
      {selectedFree && viewingToday && firstUnplaced && selectedFree.minutes >= firstUnplaced.minutes ? (
        <div className="ribbon-actions">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onPlace(firstUnplaced.id, selectedFree.start)}
          >
            Place {firstUnplaced.title} in this window
          </Button>
        </div>
      ) : null}
      {capacityNote ? <p className="shift-note" role="status">{capacityNote}</p> : null}
      {shiftNote ? <p className="shift-note" role="status">{shiftNote}</p> : null}

      {conflicts.length > 0 ? (
        <div className="banner" role="status">
          <strong>This day does not fit yet.</strong>
          <ul>
            {conflicts.map((conflict) => (
              <li key={conflict.id}>{conflict.message}</li>
            ))}
          </ul>
          {viewingToday ? (
            <div className="row-actions" style={{ marginTop: 10 }}>
              {conflicts
                .filter((conflict) => conflict.kind === "overlap" && conflict.commitmentId)
                .filter((conflict, index, list) => list.findIndex((item) => item.commitmentId === conflict.commitmentId) === index)
                .map((conflict) => {
                  const item = commitments.find((entry) => entry.id === conflict.commitmentId);
                  if (!item) return null;
                  return (
                    <Button key={conflict.id} variant="outline" size="sm" onClick={() => onEdit(item)}>
                      Change {item.title}
                    </Button>
                  );
                })}
              {dayMode === "full" ? (
                <Button variant="outline" size="sm" onClick={() => onMode("minimum")}>
                  Switch to minimum day
                </Button>
              ) : null}
              {firstUnplaced ? (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onDuration(firstUnplaced.id, Math.max(5, plan.longestWindow))}
                  >
                    Shorten {firstUnplaced.title}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onMove(firstUnplaced, addDays(selectedDate, 1))}
                  >
                    Move {firstUnplaced.title} to tomorrow
                  </Button>
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="today-grid">
        <section className="section">
          <div className="section-head">
            <h2>Schedule</h2>
            <div className="row-actions">
              <p>
                {commitments.length === 0
                  ? "No fixed commitments"
                  : `${commitments.length} fixed`}
              </p>
              <Button className="timeline-toggle" variant="outline" size="sm" onClick={onToggleTimeline}>
                {showTimeline ? "Show agenda" : "Show timeline"}
              </Button>
            </div>
          </div>

          {allDayItems.length > 0 ? (
            <ul className="all-day-list">
              {allDayItems.map((item) => (
                <li key={item.id}>
                  <button type="button" className={`all-day-item ${item.category}`} onClick={() => onEdit(item)}>
                    <span className="agenda-time">All day</span>
                    <span>
                      <strong>{item.title}</strong>
                      <span className="category">
                        {CATEGORY_LABEL[item.category]} · All day
                        {item.blocksTime === false ? " · Does not block time" : " · Blocks the day"}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          <ol className={`agenda ${showTimeline ? "hide-on-timeline" : ""}`}>
            {agenda.map((entry) => {
              if (entry.kind === "fixed") {
                const item = entry.item;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      data-schedule-id={item.id}
                      className={`agenda-item ${item.category}${selectedRibbonId === item.id ? " selected" : ""}`}
                      onClick={() => onEdit(item)}
                    >
                      <span className="agenda-time">{formatClock(item.start)}</span>
                      <span>
                        <strong>{item.title}</strong>
                        <span className="category">
                          {CATEGORY_LABEL[item.category]} · Fixed
                          {item.recurringId ? " · Repeats" : ""}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              }
              if (entry.kind === "flexible") {
                const item = entry.item;
                return (
                  <li
                    key={item.step.id}
                    data-schedule-id={item.step.id}
                    className={`agenda-item flexible ${item.step.category}${selectedRibbonId === item.step.id ? " selected" : ""}`}
                  >
                    <span className="agenda-time">{formatClock(item.start)}</span>
                    <span>
                      <strong>{item.step.title}</strong>
                      <span className="category">
                        {CATEGORY_LABEL[item.step.category]} · Flexible · {formatDuration(item.step.minutes)}
                      </span>
                    </span>
                  </li>
                );
              }
              return (
                <li
                  key={`free-${entry.item.start}`}
                  data-schedule-id={`free-${entry.item.start}`}
                  className={selectedRibbonId === `free-${entry.item.start}` ? "agenda-free selected" : "agenda-free"}
                >
                  <span className="agenda-time">{formatClock(timeFromMinutes(entry.item.start))}</span>
                  <span>
                    Free {formatWindow(entry.item)}
                    {viewingToday && firstUnplaced && entry.item.minutes >= firstUnplaced.minutes ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onPlace(firstUnplaced.id, entry.item.start)}
                      >
                        Place {firstUnplaced.title}
                      </Button>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ol>

          <div className={`timeline ${showTimeline ? "force-show" : ""}`}>
            {hours.map((hour) => (
              <div className="hour-row" key={hour}>
                <div className="hour-label">{formatClock(timeFromMinutes(hour * 60))}</div>
                <div className="hour-slot" />
              </div>
            ))}
            {showNow ? <div className="now-line" style={{ top: nowTop }} /> : null}
            <div className="timeline-events">
              {plan.remainingWindows.map((window) => {
                const top = ((window.start - windowStart) / 60) * HOUR_HEIGHT + 1;
                const height = Math.max(8, (window.minutes / 60) * HOUR_HEIGHT - 2);
                return (
                  <div
                    key={`window-${window.start}`}
                    className="free-window"
                    style={{ top, height }}
                  >
                    {window.minutes >= 25 ? `Free ${formatDuration(window.minutes)}` : ""}
                  </div>
                );
              })}
              {(() => {
                const blocks = [
                  ...timedCommitments.map((item) => ({ id: item.id, start: item.start, end: item.end })),
                  ...plan.placed.map((item) => ({ id: item.step.id, start: item.start, end: item.end })),
                ];
                const layout = layoutBlocks(blocks);
                return (
                  <>
                    {timedCommitments.map((item) => {
                      const start = minutesFromTime(item.start);
                      const end = minutesFromTime(item.end);
                      const placed = layout.get(item.id);
                      const columns = placed?.columns ?? 1;
                      const column = placed?.column ?? 0;
                      const top = ((start - windowStart) / 60) * HOUR_HEIGHT + 1;
                      const height = Math.max(12, ((end - start) / 60) * HOUR_HEIGHT - 2);
                      const width = `calc((100% - 16px) / ${columns})`;
                      const left = `calc(8px + ((100% - 16px) / ${columns}) * ${column})`;
                      const conflicted = conflicts.some((conflict) => conflict.id.includes(item.id));
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-schedule-id={item.id}
                          className={`block ${item.category}${conflicted ? " conflict" : ""}${selectedRibbonId === item.id ? " selected" : ""}${height < 28 ? " tight" : ""}`}
                          style={{ top, height, width, left }}
                          title={`${item.title}, ${formatClock(item.start)}–${formatClock(item.end)}`}
                          onClick={() => onEdit(item)}
                        >
                          <strong>{item.title}</strong>
                          {height >= 36 ? (
                            <span>
                              {CATEGORY_LABEL[item.category]} · Fixed · {formatClock(item.start)}–{formatClock(item.end)}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                    {plan.placed.map((item) => {
                      const placed = layout.get(item.step.id);
                      const columns = placed?.columns ?? 1;
                      const column = placed?.column ?? 0;
                      const top = ((item.startMinutes - windowStart) / 60) * HOUR_HEIGHT + 1;
                      const height = Math.max(12, ((item.endMinutes - item.startMinutes) / 60) * HOUR_HEIGHT - 2);
                      const width = `calc((100% - 16px) / ${columns})`;
                      const left = `calc(8px + ((100% - 16px) / ${columns}) * ${column})`;
                      return (
                        <div
                          key={item.step.id}
                          data-schedule-id={item.step.id}
                          className={`block flexible ${item.step.category}${selectedRibbonId === item.step.id ? " selected" : ""}${height < 28 ? " tight" : ""}`}
                          style={{ top, height, width, left }}
                          title={`${item.step.title}, ${formatClock(item.start)}–${formatClock(item.end)}`}
                        >
                          <strong>{item.step.title}</strong>
                          {height >= 36 ? (
                            <span>
                              {CATEGORY_LABEL[item.step.category]} · Flexible · {formatClock(item.start)}–{formatClock(item.end)}
                            </span>
                          ) : null}
                        </div>
                      );
                    })}
                  </>
                );
              })()}
            </div>
          </div>
        </section>

        <div>
          <section className="section" style={{ marginBottom: 22 }}>
            <div className="section-head">
              <h2>{dayMode === "full" ? "Full day plan" : "Minimum day plan"}</h2>
              <p>
                {summary.stepsTotal - summary.stepsDone === 0
                  ? "All tasks done"
                  : `${summary.stepsTotal - summary.stepsDone} still open`}
              </p>
            </div>
            <ul className="check-list">
              {plan.steps.map((step) => {
                const done = Boolean(stepsDone[step.id]);
                const placed = plan.placed.find((item) => item.step.id === step.id);
                const unplaced = plan.unplaced.find((item) => item.step.id === step.id);
                return (
                  <li
                    key={step.id}
                    data-schedule-id={step.id}
                    className={`${done ? "check-row plan-row done" : "check-row plan-row"}${selectedRibbonId === step.id ? " selected" : ""}`}
                  >
                    <Checkbox
                      checked={done}
                      disabled={!viewingToday}
                      onCheckedChange={() => onToggleStep(step.id)}
                      aria-label={step.title}
                      className="size-5"
                    />
                    <span>
                      <strong>{step.title}</strong>
                      <span className="category">
                        {CATEGORY_LABEL[step.category]} · Flexible
                        {placed ? ` · ${formatClock(placed.start)}` : ""}
                        {unplaced ? " · Does not fit" : ""}
                      </span>
                    </span>
                    <span className="plan-actions">
                      <button
                        type="button"
                        className="stepper"
                        disabled={!viewingToday}
                        aria-label={`Shorten ${step.title}`}
                        onClick={() => onDuration(step.id, step.minutes - 5)}
                      >
                        −
                      </button>
                      <span className="meta">{step.minutes} min</span>
                      <button
                        type="button"
                        className="stepper"
                        disabled={!viewingToday}
                        aria-label={`Lengthen ${step.title}`}
                        onClick={() => onDuration(step.id, step.minutes + 5)}
                      >
                        +
                      </button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!viewingToday}
                        onClick={() => onMove(step, addDays(selectedDate, 1))}
                      >
                        Move to tomorrow
                      </Button>
                      <select
                        className="move-select"
                        aria-label={`Move ${step.title} to another day`}
                        disabled={!viewingToday}
                        defaultValue=""
                        onChange={(event) => {
                          if (event.target.value) onMove(step, event.target.value);
                          event.target.value = "";
                        }}
                      >
                        <option value="">Move to day</option>
                        {Array.from({ length: 7 }, (_, index) => addDays(startOfWeek(selectedDate), index))
                          .filter((date) => date !== selectedDate)
                          .map((date) => (
                            <option key={date} value={date}>
                              {formatShortDate(date)}
                            </option>
                          ))}
                      </select>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="section">
            <div className="section-head">
              <h2>Basics</h2>
              <p>
                {summary.basicsDone} of {summary.basicsTotal}
              </p>
            </div>
            <ul className="check-list">
              {blueprint.basics.map((item) => {
                const done = Boolean(basicsDone[item.id]);
                return (
                  <li key={item.id} className={done ? "check-row done" : "check-row"}>
                    <Checkbox
                      checked={done}
                      disabled={!viewingToday}
                      onCheckedChange={() => onToggleBasic(item.id)}
                      aria-label={item.title}
                      className="size-5"
                    />
                    <span>{item.title}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}

function WeekView({
  state,
  today,
  nowMinutes,
  onSelect,
}: {
  state: AppState;
  today: string;
  nowMinutes: number | null;
  onSelect: (date: string) => void;
}) {
  const start = startOfWeek(state.selectedDate);
  const dates = Array.from({ length: 7 }, (_, index) => addDays(start, index));

  return (
    <>
      <header className="page-header">
        <div>
          <h1>Week</h1>
          <p>
            {formatShortDate(dates[0])} – {formatShortDate(dates[6])}
          </p>
        </div>
      </header>
      <div className="week-grid">
        {dates.map((date) => {
          const items = commitmentsForDate(
            state.commitments,
            state.recurring,
            date,
            weekdayIndex(date),
          );
          const day = normalizeDay(state.days[date], date);
          const plan = buildDayPlan(
            state.blueprint,
            items,
            day,
            date === today ? nowMinutes : null,
          );
          const allDayItems = items.filter((item) => item.allDay);
          const entries = [
            ...items.filter((item) => !item.allDay).map((item) => ({ kind: "fixed" as const, start: minutesFromTime(item.start), item })),
            ...plan.placed.map((item) => ({ kind: "flexible" as const, start: item.startMinutes, item })),
          ].sort((a, b) => a.start - b.start);
          return (
            <button
              key={date}
              type="button"
              className={date === state.selectedDate ? "week-day selected" : "week-day"}
              onClick={() => onSelect(date)}
            >
              <h3>
                {formatWeekday(date)} {Number(date.slice(8))}
                {date === today ? " · Today" : ""}
              </h3>
              <p className="meta">
                {day.mode === "full" ? "Full day" : "Minimum day"}
                {state.days[date] ? "" : " · Not saved yet"}
                {plan.unplaced.length > 0 ? " · Does not fit" : ""}
              </p>
              <DayRibbon
                dayStart={state.blueprint.dayStart}
                dayEnd={state.blueprint.dayEnd}
                commitments={items}
                plan={plan}
                conflictIds={new Set()}
                compact
                interactive={false}
              />
              {items.length === 0 && plan.placed.length === 0 ? (
                <p className="empty">{date === today ? "No tasks today" : "Nothing scheduled"}</p>
              ) : null}
              {allDayItems.map((item) => (
                <div key={item.id} className={`week-item ${item.category}`}>
                  <span>All day</span>
                  <span>
                    <strong>{item.title}</strong>
                    <span className="category">
                      {CATEGORY_LABEL[item.category]} · All day
                      {item.blocksTime === false ? " · Does not block time" : ""}
                    </span>
                  </span>
                </div>
              ))}
              {entries.map((entry) =>
                entry.kind === "fixed" ? (
                  <div key={entry.item.id} className={`week-item ${entry.item.category}`}>
                    <span>{formatClock(entry.item.start)}</span>
                    <span>
                      <strong>{entry.item.title}</strong>
                      <span className="category">{CATEGORY_LABEL[entry.item.category]} · Fixed</span>
                    </span>
                  </div>
                ) : (
                  <div key={entry.item.step.id} className={`week-item flexible ${entry.item.step.category}`}>
                    <span>{formatClock(entry.item.start)}</span>
                    <span>
                      <strong>{entry.item.step.title}</strong>
                      <span className="category">{CATEGORY_LABEL[entry.item.step.category]} · Flexible</span>
                    </span>
                  </div>
                ),
              )}
              {plan.placed.length === 0 ? <p className="meta">No flexible tasks placed</p> : null}
              {plan.unplaced.length > 0 ? (
                <p className="meta">{plan.unplaced.length} flexible {plan.unplaced.length === 1 ? "task does" : "tasks do"} not fit</p>
              ) : null}
            </button>
          );
        })}
      </div>
    </>
  );
}

function PlanView({
  state,
  onChange,
}: {
  state: AppState;
  onChange: (next: AppState | ((prev: AppState) => AppState)) => void;
}) {
  function updateStep(kind: "fullSteps" | "minimumSteps", id: string, patch: Partial<PlanStep>) {
    onChange((prev) => ({
      ...prev,
      blueprint: {
        ...prev.blueprint,
        [kind]: prev.blueprint[kind].map((step) => (step.id === id ? { ...step, ...patch } : step)),
      },
    }));
  }

  return (
    <>
      <header className="page-header">
        <div>
          <h1>Plan</h1>
          <p>Full day steps, minimum day steps, basics, and repeating commitments.</p>
        </div>
      </header>
      <div className="plan-columns">
        <section>
          <h2>Basics</h2>
          {state.blueprint.basics.map((item) => (
            <div className="field" key={item.id} style={{ marginBottom: 8 }}>
              <Input
                aria-label={`Basic: ${item.title}`}
                value={item.title}
                onChange={(event) =>
                  onChange((prev) => ({
                    ...prev,
                    blueprint: {
                      ...prev.blueprint,
                      basics: prev.blueprint.basics.map((basic) =>
                        basic.id === item.id ? { ...basic, title: event.target.value } : basic,
                      ),
                    },
                  }))
                }
              />
            </div>
          ))}
        </section>
        <StepEditor
          title="Full day"
          steps={state.blueprint.fullSteps}
          onChange={(id, patch) => updateStep("fullSteps", id, patch)}
          onAdd={() =>
            onChange((prev) => ({
              ...prev,
              blueprint: {
                ...prev.blueprint,
                fullSteps: [
                  ...prev.blueprint.fullSteps,
                  { id: uid("full"), title: "New step", minutes: 20, category: "personal" },
                ],
              },
            }))
          }
          onRemove={(id) =>
            onChange((prev) => ({
              ...prev,
              blueprint: {
                ...prev.blueprint,
                fullSteps: prev.blueprint.fullSteps.filter((step) => step.id !== id),
              },
            }))
          }
        />
        <StepEditor
          title="Minimum day"
          steps={state.blueprint.minimumSteps}
          onChange={(id, patch) => updateStep("minimumSteps", id, patch)}
          onAdd={() =>
            onChange((prev) => ({
              ...prev,
              blueprint: {
                ...prev.blueprint,
                minimumSteps: [
                  ...prev.blueprint.minimumSteps,
                  { id: uid("min"), title: "New step", minutes: 10, category: "personal" },
                ],
              },
            }))
          }
          onRemove={(id) =>
            onChange((prev) => ({
              ...prev,
              blueprint: {
                ...prev.blueprint,
                minimumSteps: prev.blueprint.minimumSteps.filter((step) => step.id !== id),
              },
            }))
          }
        />
      </div>
      <section style={{ marginTop: 24 }}>
        <div className="section-head">
          <h2>Repeating commitments</h2>
          <Button
            variant="outline"
            onClick={() =>
              onChange((prev) => ({
                ...prev,
                recurring: [
                  ...prev.recurring,
                  {
                    id: uid("rec"),
                    title: "New repeating item",
                    category: "home",
                    start: "18:00",
                    end: "18:30",
                    weekdays: [1, 2, 3, 4, 5],
                  },
                ],
              }))
            }
          >
            Add repeating item
          </Button>
        </div>
        {state.recurring.map((rule) => (
          <RecurringEditor
            key={rule.id}
            rule={rule}
            onChange={(next) =>
              onChange((prev) => ({
                ...prev,
                recurring: prev.recurring.map((item) => (item.id === rule.id ? next : item)),
              }))
            }
            onDelete={() =>
              onChange((prev) => ({
                ...prev,
                recurring: prev.recurring.filter((item) => item.id !== rule.id),
              }))
            }
          />
        ))}
      </section>
    </>
  );
}

function StepEditor({
  title,
  steps,
  onChange,
  onAdd,
  onRemove,
}: {
  title: string;
  steps: PlanStep[];
  onChange: (id: string, patch: Partial<PlanStep>) => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
}) {
  return (
    <section>
      <div className="section-head">
        <h2>{title}</h2>
        <Button variant="outline" size="sm" onClick={onAdd}>
          Add step
        </Button>
      </div>
      {steps.length === 0 ? <p className="empty">No steps yet.</p> : null}
      {steps.map((step) => (
        <div className="editor-row" key={step.id}>
          <Input
            aria-label={step.title}
            value={step.title}
            onChange={(event) => onChange(step.id, { title: event.target.value })}
          />
          <Input
            aria-label={`${step.title} minutes`}
            type="number"
            min={5}
            max={480}
            value={step.minutes}
            onChange={(event) => onChange(step.id, { minutes: Number(event.target.value) || 0 })}
          />
          <select
            aria-label={`${step.title} category`}
            value={step.category}
            onChange={(event) => onChange(step.id, { category: event.target.value as Category })}
          >
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {CATEGORY_LABEL[category]}
              </option>
            ))}
          </select>
          <Button
            variant="outline"
            size="sm"
            aria-label={`Remove ${step.title}`}
            onClick={() => onRemove(step.id)}
          >
            Remove
          </Button>
        </div>
      ))}
    </section>
  );
}

function RecurringEditor({
  rule,
  onChange,
  onDelete,
}: {
  rule: RecurringRule;
  onChange: (rule: RecurringRule) => void;
  onDelete: () => void;
}) {
  const labels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return (
    <div className="recurring-row">
      <Input
        aria-label={rule.title}
        value={rule.title}
        onChange={(event) => onChange({ ...rule, title: event.target.value })}
      />
      <Input
        aria-label={`${rule.title} start`}
        type="time"
        value={rule.start}
        onChange={(event) => onChange({ ...rule, start: event.target.value })}
      />
      <Input
        aria-label={`${rule.title} end`}
        type="time"
        value={rule.end}
        onChange={(event) => onChange({ ...rule, end: event.target.value })}
      />
      <select
        aria-label={`${rule.title} category`}
        value={rule.category}
        onChange={(event) => onChange({ ...rule, category: event.target.value as Category })}
      >
        {CATEGORIES.map((category) => (
          <option key={category} value={category}>
            {CATEGORY_LABEL[category]}
          </option>
        ))}
      </select>
      <Button variant="outline" aria-label={`Remove ${rule.title}`} onClick={onDelete}>
        Remove
      </Button>
      <div className="row-actions weekday-row">
        {labels.map((label, index) => {
          const active = rule.weekdays.includes(index);
          return (
            <Button
              key={label}
              size="sm"
              variant={active ? "default" : "outline"}
              aria-pressed={active}
              aria-label={`${rule.title} on ${label}`}
              onClick={() =>
                onChange({
                  ...rule,
                  weekdays: active
                    ? rule.weekdays.filter((day) => day !== index)
                    : [...rule.weekdays, index].sort(),
                })
              }
            >
              {label}
            </Button>
          );
        })}
      </div>
    </div>
  );
}

function HistoryView({ state, today }: { state: AppState; today: string }) {
  const dates = Object.keys(state.days).sort().reverse();
  return (
    <>
      <header className="page-header">
        <div>
          <h1>History</h1>
          <p>Saved days stay on this device.</p>
        </div>
        <Button
          variant="outline"
          onClick={() => downloadText(`life-os-${today.slice(0, 7)}.csv`, monthCsv(state, today), "text/csv")}
        >
          Export month CSV
        </Button>
      </header>
      {dates.length === 0 ? (
        <p className="empty">No saved days yet.</p>
      ) : (
        <table className="history-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Mode</th>
              <th>Basics</th>
              <th>Plan</th>
            </tr>
          </thead>
          <tbody>
            {dates.map((date) => {
              const summary = completionSummary(normalizeDay(state.days[date], date), state.blueprint);
              return (
                <tr key={date}>
                  <td>{formatShortDate(date)}</td>
                  <td>{state.days[date].mode === "full" ? "Full day" : "Minimum day"}</td>
                  <td>
                    {summary.basicsDone} of {summary.basicsTotal}
                  </td>
                  <td>
                    {summary.stepsDone} of {summary.stepsTotal}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}

function SettingsView({
  state,
  today,
  demo,
  fileRef,
  icsRef,
  onChange,
  onImportError,
}: {
  state: AppState;
  today: string;
  demo: boolean;
  fileRef: React.RefObject<HTMLInputElement | null>;
  icsRef: React.RefObject<HTMLInputElement | null>;
  onChange: (next: AppState | ((prev: AppState) => AppState)) => void;
  onImportError: (message: string) => void;
}) {
  const [confirm, setConfirm] = useState<"restore" | "clear" | null>(null);

  return (
    <>
      <header className="page-header">
        <div>
          <h1>Settings</h1>
          <p>Day hours, backups, and calendar files. Repeating calendar rules are not expanded on import.</p>
        </div>
      </header>
      <div className="settings-layout">
        <section className="settings-grid">
          <h2>Day hours</h2>
          <div className="field">
            <Label htmlFor="day-start">Day starts</Label>
            <Input
              id="day-start"
              type="time"
              value={state.blueprint.dayStart}
              onChange={(event) =>
                onChange((prev) => ({
                  ...prev,
                  blueprint: { ...prev.blueprint, dayStart: event.target.value },
                }))
              }
            />
          </div>
          <div className="field">
            <Label htmlFor="day-end">Day ends</Label>
            <Input
              id="day-end"
              type="time"
              value={state.blueprint.dayEnd}
              onChange={(event) =>
                onChange((prev) => ({
                  ...prev,
                  blueprint: { ...prev.blueprint, dayEnd: event.target.value },
                }))
              }
            />
          </div>
        </section>
        <section className="settings-grid">
          <h2>Backup and calendar</h2>
        <p className="meta">
          Data stays in this browser. It does not sync to another device, and clearing site data deletes it.
          Export a backup if you need a copy outside the browser.
          {state.lastBackupAt ? ` Last backup: ${new Date(state.lastBackupAt).toLocaleString()}.` : " No backup exported yet."}
        </p>
        <div className="row-actions">
          <Button
            variant="outline"
            onClick={() => {
              const stamped = { ...state, lastBackupAt: new Date().toISOString() };
              downloadText(`life-os-backup-${today}.json`, exportState(stamped), "application/json");
              onChange(stamped);
            }}
          >
            Export backup
          </Button>
          <Button variant="outline" onClick={() => fileRef.current?.click()}>
            Import backup
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            hidden
            onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              try {
                const next = importState(await file.text());
                onChange(next);
                onImportError("");
              } catch (error) {
                onImportError(error instanceof Error ? error.message : "Import failed.");
              }
              event.target.value = "";
            }}
          />
        </div>
        <div className="row-actions">
          <Button
            variant="outline"
            onClick={() =>
              downloadText(icsFilename(today), exportIcs(state.commitments), "text/calendar")
            }
          >
            Export calendar
          </Button>
          <Button variant="outline" onClick={() => icsRef.current?.click()}>
            Import calendar
          </Button>
          <input
            ref={icsRef}
            type="file"
            accept=".ics,text/calendar"
            hidden
            onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              try {
                const imported = importIcs(await file.text());
                if (imported.length === 0) {
                  onImportError("No events found in that calendar file.");
                } else {
                  onChange((prev) => {
                    const added = mergeImportedCommitments(prev.commitments, imported);
                    if (added.length === 0) {
                      onImportError("Those events are already on the calendar.");
                      return prev;
                    }
                    onImportError("");
                    return { ...prev, commitments: [...prev.commitments, ...added] };
                  });
                }
              } catch {
                onImportError("Could not read that calendar file.");
              }
              event.target.value = "";
            }}
          />
        </div>
        {demo ? null : (
          <>
            <Button variant="outline" onClick={() => setConfirm("restore")}>
              Restore sample week
            </Button>
            <Button variant="destructive" onClick={() => setConfirm("clear")}>
              Clear local data
            </Button>
          </>
        )}
        </section>
      </div>
      <ConfirmDialog
        open={confirm === "restore"}
        title="Restore sample week"
        description="This replaces the current local data with the sample week."
        confirmLabel="Restore"
        onOpenChange={(open) => setConfirm(open ? "restore" : null)}
        onConfirm={() => onChange(createSampleState(today))}
      />
      <ConfirmDialog
        open={confirm === "clear"}
        title="Clear local data"
        description="This removes commitments, repeating items, and saved days from this browser."
        confirmLabel="Clear"
        destructive
        onOpenChange={(open) => setConfirm(open ? "clear" : null)}
        onConfirm={() =>
          onChange({
            ...createSampleState(today),
            commitments: [],
            recurring: [],
            days: {},
          })
        }
      />
    </>
  );
}

function CommitmentDialog({
  open,
  date,
  value,
  readOnly,
  onOpenChange,
  onSave,
  onDelete,
  onOpenPlan,
}: {
  open: boolean;
  date: string;
  value: Commitment | null;
  readOnly: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (commitment: Commitment) => void;
  onDelete: (id: string) => void;
  onOpenPlan: () => void;
}) {
  const [title, setTitle] = useState(value?.title ?? "");
  const [category, setCategory] = useState<Category>(value?.category ?? "work");
  const [start, setStart] = useState(value?.start ?? "09:00");
  const [end, setEnd] = useState(value?.end ?? "10:00");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{value ? "Edit commitment" : "Add commitment"}</DialogTitle>
          <DialogDescription>
            {value?.recurringId
              ? "Repeating items are edited in Plan."
              : readOnly
                ? "Past days stay as they were."
                : `This stays on ${formatLongDate(date)}.`}
          </DialogDescription>
        </DialogHeader>
        <div className="form-grid">
          <div className="field">
            <Label htmlFor="commitment-title">Title</Label>
            <Input id="commitment-title" value={title} disabled={readOnly} onChange={(event) => setTitle(event.target.value)} />
          </div>
          <div className="field">
            <Label htmlFor="commitment-category">Category</Label>
            <select
              id="commitment-category"
              value={category}
              disabled={readOnly}
              onChange={(event) => setCategory(event.target.value as Category)}
            >
              {CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {CATEGORY_LABEL[item]}
                </option>
              ))}
            </select>
          </div>
          {value?.allDay ? (
            <p className="meta">
              All day
              {value.blocksTime === false ? " · Does not block time" : " · Blocks the day"}
            </p>
          ) : (
            <>
              <div className="field">
                <Label htmlFor="commitment-start">Starts</Label>
                <Input id="commitment-start" type="time" value={start} disabled={readOnly} onChange={(event) => setStart(event.target.value)} />
              </div>
              <div className="field">
                <Label htmlFor="commitment-end">Ends</Label>
                <Input id="commitment-end" type="time" value={end} disabled={readOnly} onChange={(event) => setEnd(event.target.value)} />
              </div>
            </>
          )}
        </div>
        <DialogFooter>
          {value?.recurringId ? (
            <Button variant="outline" onClick={onOpenPlan}>
              Edit in Plan
            </Button>
          ) : null}
          {value && !readOnly ? (
            <Button variant="destructive" onClick={() => onDelete(value.id)}>
              Delete
            </Button>
          ) : null}
          {readOnly ? null : (
            <Button
              disabled={!title.trim()}
              onClick={() =>
                onSave({
                  id: value?.id ?? uid("c"),
                  title: title.trim(),
                  category,
                  date: value?.date ?? date,
                  start: value?.allDay ? value.start : start,
                  end: value?.allDay ? value.end : end,
                  allDay: value?.allDay,
                  blocksTime: value?.blocksTime,
                  uid: value?.uid,
                  tzid: value?.tzid,
                  recurringId: value?.recurringId,
                })
              }
            >
              Save
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
