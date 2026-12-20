import { formatClock, formatDuration, minutesFromTime, timeFromMinutes } from "./dates";
import type {
  Blueprint,
  Commitment,
  Conflict,
  DayMode,
  DayPlan,
  DayRecord,
  FreeWindow,
  PlanStep,
  PlacedStep,
  RecurringRule,
  UnplacedStep,
} from "./types";

export function stepsForMode(blueprint: Blueprint, mode: DayMode): PlanStep[] {
  return mode === "full" ? blueprint.fullSteps : blueprint.minimumSteps;
}

export function planMinutes(steps: PlanStep[]) {
  return steps.reduce((total, step) => total + Math.max(0, step.minutes), 0);
}

export function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number) {
  return aStart < bEnd && bStart < aEnd;
}

export function busyRanges(commitments: Commitment[], dayStart: string, dayEnd: string) {
  const windowStart = minutesFromTime(dayStart);
  const windowEnd = minutesFromTime(dayEnd);
  const ranges = commitments
    .filter((item) => item.blocksTime !== false)
    .map((item) => ({
      start: item.allDay ? windowStart : Math.max(windowStart, minutesFromTime(item.start)),
      end: item.allDay ? windowEnd : Math.min(windowEnd, minutesFromTime(item.end)),
    }))
    .filter((range) => range.end > range.start)
    .sort((a, b) => a.start - b.start);

  const merged: { start: number; end: number }[] = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (!last || range.start > last.end) {
      merged.push({ ...range });
    } else {
      last.end = Math.max(last.end, range.end);
    }
  }
  return merged;
}

export function busyMinutes(commitments: Commitment[], dayStart: string, dayEnd: string) {
  return busyRanges(commitments, dayStart, dayEnd).reduce(
    (total, range) => total + (range.end - range.start),
    0,
  );
}

export function planningStart(dayStart: string, nowMinutes?: number | null) {
  const start = minutesFromTime(dayStart);
  if (nowMinutes == null) return start;
  return Math.max(start, nowMinutes);
}

export function freeWindows(
  commitments: Commitment[],
  dayStart: string,
  dayEnd: string,
  occupied: { start: number; end: number }[] = [],
  nowMinutes?: number | null,
): FreeWindow[] {
  const windowStart = planningStart(dayStart, nowMinutes);
  const windowEnd = minutesFromTime(dayEnd);
  if (windowEnd <= windowStart) return [];
  const blocked = [
    ...busyRanges(commitments, timeFromMinutes(windowStart), dayEnd),
    ...occupied.filter((range) => range.end > range.start),
  ].sort((a, b) => a.start - b.start);

  const merged: { start: number; end: number }[] = [];
  for (const range of blocked) {
    const start = Math.max(windowStart, range.start);
    const end = Math.min(windowEnd, range.end);
    if (end <= start) continue;
    const last = merged[merged.length - 1];
    if (!last || start > last.end) merged.push({ start, end });
    else last.end = Math.max(last.end, end);
  }

  const windows: FreeWindow[] = [];
  let cursor = windowStart;
  for (const range of merged) {
    if (range.start > cursor) {
      windows.push({ start: cursor, end: range.start, minutes: range.start - cursor });
    }
    cursor = Math.max(cursor, range.end);
  }
  if (windowEnd > cursor) {
    windows.push({ start: cursor, end: windowEnd, minutes: windowEnd - cursor });
  }
  return windows;
}

export function freeMinutes(
  blueprint: Blueprint,
  commitments: Commitment[],
  nowMinutes?: number | null,
) {
  const start = planningStart(blueprint.dayStart, nowMinutes);
  const end = minutesFromTime(blueprint.dayEnd);
  if (end <= start) return 0;
  return Math.max(0, end - start - busyMinutes(commitments, timeFromMinutes(start), blueprint.dayEnd));
}

export function longestWindow(windows: FreeWindow[]) {
  return windows.reduce((longest, window) => Math.max(longest, window.minutes), 0);
}

export function expandRecurring(
  rules: RecurringRule[],
  date: string,
  weekday: number,
  existing: Commitment[],
) {
  const generated: Commitment[] = [];
  for (const rule of rules) {
    if (!rule.weekdays.includes(weekday)) continue;
    const already = existing.some(
      (item) => item.recurringId === rule.id && item.date === date,
    );
    if (already) continue;
    generated.push({
      id: `${rule.id}:${date}`,
      title: rule.title,
      category: rule.category,
      date,
      start: rule.start,
      end: rule.end,
      recurringId: rule.id,
    });
  }
  return generated;
}

export function commitmentsForDate(
  commitments: Commitment[],
  recurring: RecurringRule[],
  date: string,
  weekday: number,
) {
  const dated = commitments.filter((item) => item.date === date);
  return [...dated, ...expandRecurring(recurring, date, weekday, dated)].sort((a, b) => {
    if (Boolean(a.allDay) !== Boolean(b.allDay)) return a.allDay ? -1 : 1;
    return a.start.localeCompare(b.start);
  });
}

export type TimedBlock = {
  id: string;
  start: string;
  end: string;
};

export function layoutBlocks(blocks: TimedBlock[]) {
  const sorted = [...blocks].sort((a, b) => {
    const start = minutesFromTime(a.start) - minutesFromTime(b.start);
    if (start !== 0) return start;
    return minutesFromTime(b.end) - minutesFromTime(a.end);
  });
  const columns: TimedBlock[][] = [];
  const placement = new Map<string, { column: number; columns: number }>();

  for (const item of sorted) {
    const start = minutesFromTime(item.start);
    let column = columns.findIndex(
      (group) => group.every((existing) => minutesFromTime(existing.end) <= start),
    );
    if (column === -1) {
      column = columns.length;
      columns.push([]);
    }
    columns[column].push(item);
    placement.set(item.id, { column, columns: 1 });
  }

  for (const item of sorted) {
    const start = minutesFromTime(item.start);
    const end = minutesFromTime(item.end);
    const overlapping = sorted.filter((other) =>
      overlaps(start, end, minutesFromTime(other.start), minutesFromTime(other.end)),
    );
    const used = new Set(overlapping.map((other) => placement.get(other.id)?.column ?? 0));
    const current = placement.get(item.id);
    if (current) current.columns = Math.max(used.size, 1);
  }

  return placement;
}

export function emptyDay(date: string, mode: DayMode = "full"): DayRecord {
  return {
    date,
    mode,
    basicsDone: {},
    stepsDone: {},
    placements: {},
    movedOut: [],
    extras: [],
    durationOverrides: {},
  };
}

export function normalizeDay(day: Partial<DayRecord> | undefined, date: string): DayRecord {
  const base = emptyDay(date, day?.mode === "minimum" ? "minimum" : "full");
  if (!day) return base;
  return {
    ...base,
    ...day,
    date,
    mode: day.mode === "minimum" ? "minimum" : "full",
    basicsDone: day.basicsDone ?? {},
    stepsDone: day.stepsDone ?? {},
    placements: day.placements ?? {},
    movedOut: Array.isArray(day.movedOut) ? day.movedOut : [],
    extras: Array.isArray(day.extras) ? day.extras : [],
    durationOverrides: day.durationOverrides ?? {},
  };
}

export function stepsForDay(blueprint: Blueprint, day: DayRecord): PlanStep[] {
  const extras = day.extras.filter(
    (step) => !stepsForMode(blueprint, day.mode).some((item) => item.id === step.id),
  );
  return [...stepsForMode(blueprint, day.mode), ...extras]
    .filter((step) => !day.movedOut.includes(step.id))
    .map((step) => ({
      ...step,
      minutes: day.durationOverrides[step.id] ?? step.minutes,
    }));
}

function windowFits(window: FreeWindow, start: number, minutes: number) {
  return start >= window.start && start + minutes <= window.end;
}

function firstFit(windows: FreeWindow[], minutes: number) {
  for (const window of windows) {
    if (window.minutes >= minutes) {
      return window.start;
    }
  }
  return null;
}

function subtractPlacement(windows: FreeWindow[], start: number, end: number): FreeWindow[] {
  const next: FreeWindow[] = [];
  for (const window of windows) {
    if (end <= window.start || start >= window.end) {
      next.push(window);
      continue;
    }
    if (start > window.start) {
      next.push({ start: window.start, end: start, minutes: start - window.start });
    }
    if (end < window.end) {
      next.push({ start: end, end: window.end, minutes: window.end - end });
    }
  }
  return next;
}

export function buildDayPlan(
  blueprint: Blueprint,
  commitments: Commitment[],
  day: DayRecord,
  nowMinutes?: number | null,
): DayPlan {
  const steps = stepsForDay(blueprint, day);
  const remaining = steps.filter((step) => !day.stepsDone[step.id]);
  let windows = freeWindows(commitments, blueprint.dayStart, blueprint.dayEnd, [], nowMinutes);
  const placed: PlacedStep[] = [];
  const unplaced: UnplacedStep[] = [];

  for (const step of remaining) {
    const saved = day.placements[step.id];
    const savedStart = saved ? minutesFromTime(saved) : null;
    const savedWindow =
      savedStart === null
        ? undefined
        : windows.find((window) => windowFits(window, savedStart, step.minutes));
    const start = savedWindow && savedStart !== null ? savedStart : firstFit(windows, step.minutes);

    if (start === null) {
      const longest = longestWindow(windows);
      unplaced.push({
        step,
        longestWindow: longest,
        reason:
          longest === 0
            ? `${step.title} needs ${formatDuration(step.minutes)}. No free window remains.`
            : `${step.title} needs ${formatDuration(step.minutes)}. The longest free window is ${formatDuration(longest)}.`,
      });
      continue;
    }

    const end = start + step.minutes;
    placed.push({
      step,
      start: timeFromMinutes(start),
      end: timeFromMinutes(end),
      startMinutes: start,
      endMinutes: end,
    });
    windows = subtractPlacement(windows, start, end);
  }

  const openWindows = freeWindows(commitments, blueprint.dayStart, blueprint.dayEnd, [], nowMinutes);
  const remainingWindows = freeWindows(
    commitments,
    blueprint.dayStart,
    blueprint.dayEnd,
    placed.map((item) => ({ start: item.startMinutes, end: item.endMinutes })),
    nowMinutes,
  );
  return {
    steps,
    remaining,
    placed,
    unplaced,
    windows: openWindows,
    remainingWindows,
    needed: planMinutes(remaining),
    free: freeMinutes(blueprint, commitments, nowMinutes),
    longestWindow: longestWindow(openWindows),
  };
}

export function detectConflicts(
  blueprint: Blueprint,
  commitments: Commitment[],
  day: DayRecord,
  nowMinutes?: number | null,
): Conflict[] {
  const conflicts: Conflict[] = [];
  const dayStart = minutesFromTime(blueprint.dayStart);
  const dayEnd = minutesFromTime(blueprint.dayEnd);

  for (let i = 0; i < commitments.length; i += 1) {
    const current = commitments[i];
    if (current.allDay) continue;

    const start = minutesFromTime(current.start);
    const end = minutesFromTime(current.end);

    if (end <= start) {
      conflicts.push({
        id: `invalid-${current.id}`,
        kind: "outside-hours",
        message: `${current.title} ends before it starts.`,
      });
      continue;
    }

    if (start < dayStart || end > dayEnd) {
      conflicts.push({
        id: `hours-${current.id}`,
        kind: "outside-hours",
        message: `${current.title} sits outside the day hours.`,
      });
    }

    for (let j = i + 1; j < commitments.length; j += 1) {
      const other = commitments[j];
      if (other.allDay) continue;
      if (
        overlaps(
          start,
          end,
          minutesFromTime(other.start),
          minutesFromTime(other.end),
        )
      ) {
        const later =
          minutesFromTime(other.start) >= start ? other : current;
        conflicts.push({
          id: `overlap-${current.id}-${other.id}`,
          kind: "overlap",
          commitmentId: later.id,
          message: `${current.title} overlaps ${other.title}.`,
        });
      }
    }
  }

  const plan = buildDayPlan(blueprint, commitments, day, nowMinutes);
  if (plan.needed > plan.free) {
    conflicts.push({
      id: "capacity",
      kind: "capacity",
      message: `This plan needs ${formatDuration(plan.needed)} and the day has ${formatDuration(plan.free)} free.`,
    });
  }

  for (const item of plan.unplaced) {
    conflicts.push({
      id: `window-${item.step.id}`,
      kind: "window",
      stepId: item.step.id,
      message: item.reason,
    });
  }

  return conflicts;
}

export function countDone(record: Record<string, boolean> | undefined) {
  return Object.values(record ?? {}).filter(Boolean).length;
}

export function completionSummary(day: DayRecord, blueprint: Blueprint) {
  const steps = stepsForDay(blueprint, day);
  const basicsDone = blueprint.basics.filter((item) => day.basicsDone[item.id]).length;
  const stepsDone = steps.filter((item) => day.stepsDone[item.id]).length;
  return {
    basicsDone,
    basicsTotal: blueprint.basics.length,
    stepsDone,
    stepsTotal: steps.length,
  };
}

export function formatWindow(window: FreeWindow) {
  return `${formatClock(timeFromMinutes(window.start))}–${formatClock(timeFromMinutes(window.end))} · ${formatDuration(window.minutes)}`;
}

export function placeStepAt(
  day: DayRecord,
  stepId: string,
  start: string,
): DayRecord {
  return {
    ...day,
    placements: { ...day.placements, [stepId]: start },
  };
}

export function moveStepToDate(
  days: Record<string, DayRecord>,
  fromDate: string,
  toDate: string,
  step: PlanStep,
): Record<string, DayRecord> {
  const from = normalizeDay(days[fromDate], fromDate);
  const to = normalizeDay(days[toDate], toDate);
  const alreadyExtra = from.extras.some((item) => item.id === step.id);
  return {
    ...days,
    [fromDate]: {
      ...from,
      extras: from.extras.filter((item) => item.id !== step.id),
      movedOut: alreadyExtra ? from.movedOut : [...new Set([...from.movedOut, step.id])],
      placements: Object.fromEntries(
        Object.entries(from.placements).filter(([id]) => id !== step.id),
      ),
    },
    [toDate]: {
      ...to,
      extras: to.extras.some((item) => item.id === step.id) ? to.extras : [...to.extras, step],
      movedOut: to.movedOut.filter((id) => id !== step.id),
    },
  };
}
