import { describe, expect, it } from "vitest";
import { addDays, toDateKey } from "./dates";
import { defaultBlueprint } from "./sample";
import {
  buildDayPlan,
  busyMinutes,
  commitmentsForDate,
  detectConflicts,
  emptyDay,
  expandRecurring,
  freeMinutes,
  freeWindows,
  layoutBlocks,
  moveStepToDate,
  planMinutes,
} from "./schedule";
import type { Commitment, RecurringRule } from "./types";

const work: Commitment = {
  id: "work",
  title: "Client work",
  category: "work",
  date: "2026-12-21",
  start: "09:00",
  end: "12:00",
};

const overlap: Commitment = {
  id: "overlap",
  title: "Standup",
  category: "work",
  date: "2026-12-21",
  start: "11:30",
  end: "12:15",
};

describe("schedule", () => {
  it("counts overlapping busy time once", () => {
    expect(busyMinutes([work, overlap], "07:00", "22:00")).toBe(195);
  });

  it("reports remaining free minutes after commitments", () => {
    expect(freeMinutes(defaultBlueprint, [work])).toBe(720);
  });

  it("lets a transparent commitment leave the day free", () => {
    const note: Commitment = { ...work, id: "note", blocksTime: false };
    expect(freeMinutes(defaultBlueprint, [note])).toBe(900);
  });

  it("blocks the planning day for an opaque all-day commitment", () => {
    const holiday: Commitment = {
      id: "holiday",
      title: "Holiday",
      category: "personal",
      date: "2026-12-21",
      start: "00:00",
      end: "00:00",
      allDay: true,
      blocksTime: true,
    };
    expect(freeMinutes(defaultBlueprint, [holiday])).toBe(0);
  });

  it("lists fragmented free windows around commitments", () => {
    const windows = freeWindows([work], "07:00", "22:00");
    expect(windows).toEqual([
      { start: 7 * 60, end: 9 * 60, minutes: 120 },
      { start: 12 * 60, end: 22 * 60, minutes: 600 },
    ]);
  });

  it("flags overlapping commitments", () => {
    const conflicts = detectConflicts(defaultBlueprint, [work, overlap], emptyDay("2026-12-21"));
    expect(conflicts.some((item) => item.kind === "overlap")).toBe(true);
  });

  it("flags a plan that does not fit the free day", () => {
    const packed: Commitment[] = [
      {
        id: "all-day",
        title: "On site",
        category: "work",
        date: "2026-12-21",
        start: "07:00",
        end: "21:30",
      },
    ];
    const conflicts = detectConflicts(defaultBlueprint, packed, emptyDay("2026-12-21"));
    expect(conflicts.some((item) => item.kind === "capacity")).toBe(true);
    expect(planMinutes(defaultBlueprint.fullSteps)).toBe(150);
  });

  it("explains when a step is longer than every free window", () => {
    const fragments: Commitment[] = [
      { id: "a", title: "Block A", category: "work", date: "2026-12-21", start: "07:00", end: "12:00" },
      { id: "b", title: "Block B", category: "work", date: "2026-12-21", start: "12:20", end: "22:00" },
    ];
    const day = emptyDay("2026-12-21");
    day.stepsDone["full-walk"] = true;
    const plan = buildDayPlan(defaultBlueprint, fragments, day);
    expect(plan.free).toBe(20);
    expect(plan.longestWindow).toBe(20);
    expect(plan.unplaced.some((item) => item.step.id === "full-work")).toBe(true);
    expect(plan.unplaced.find((item) => item.step.id === "full-work")?.reason).toContain(
      "longest free window",
    );
  });

  it("does not count completed steps against remaining capacity", () => {
    const day = emptyDay("2026-12-21");
    day.stepsDone["full-work"] = true;
    const plan = buildDayPlan(defaultBlueprint, [work], day);
    expect(plan.needed).toBe(100);
    expect(plan.placed.some((item) => item.step.id === "full-work")).toBe(false);
  });

  it("places remaining steps into the first free window that fits", () => {
    const plan = buildDayPlan(defaultBlueprint, [work], emptyDay("2026-12-21"));
    expect(plan.placed[0]?.start).toBe("07:00");
    expect(plan.unplaced).toHaveLength(0);
    expect(plan.remainingWindows[0]?.start).toBe(8 * 60 + 50);
  });

  it("keeps a saved placement when the window still fits", () => {
    const day = emptyDay("2026-12-21");
    day.placements["full-walk"] = "13:00";
    const plan = buildDayPlan(defaultBlueprint, [work], day);
    expect(plan.placed.find((item) => item.step.id === "full-walk")?.start).toBe("13:00");
  });

  it("moves a flexible step onto another day", () => {
    const days = moveStepToDate(
      { "2026-12-21": emptyDay("2026-12-21") },
      "2026-12-21",
      "2026-12-22",
      defaultBlueprint.fullSteps[1],
    );
    expect(days["2026-12-21"]?.movedOut).toContain("full-work");
    expect(days["2026-12-22"]?.extras[0]?.id).toBe("full-work");
  });

  it("places overlapping commitments in separate columns", () => {
    const placed = layoutBlocks([work, overlap]);
    expect(placed.get("work")?.column).not.toBe(placed.get("overlap")?.column);
    expect(placed.get("work")?.columns).toBe(2);
  });

  it("keeps a later non-overlapping block in a single column", () => {
    const lunch: Commitment = {
      id: "lunch",
      title: "Lunch",
      category: "personal",
      date: "2026-12-21",
      start: "12:15",
      end: "12:50",
    };
    const placed = layoutBlocks([work, overlap, lunch]);
    expect(placed.get("lunch")?.columns).toBe(1);
  });

  it("places flexible steps only inside free windows", () => {
    const plan = buildDayPlan(defaultBlueprint, [work], emptyDay("2026-12-21"));
    for (const item of plan.placed) {
      expect(item.startMinutes >= 12 * 60 || item.endMinutes <= 9 * 60).toBe(true);
    }
  });

  it("names the later commitment when two fixed items overlap", () => {
    const conflicts = detectConflicts(defaultBlueprint, [work, overlap], emptyDay("2026-12-21"));
    const overlapConflict = conflicts.find((item) => item.kind === "overlap");
    expect(overlapConflict?.commitmentId).toBe("overlap");
  });

  it("expands recurring rules onto matching weekdays", () => {
    const rules: RecurringRule[] = [
      {
        id: "seminar",
        title: "Seminar",
        category: "school",
        start: "14:00",
        end: "15:30",
        weekdays: [2],
      },
    ];
    const generated = expandRecurring(rules, "2026-12-22", 2, []);
    expect(generated).toHaveLength(1);
    expect(generated[0]?.title).toBe("Seminar");
    expect(commitmentsForDate([], rules, "2026-12-23", 3)).toHaveLength(0);
  });

  it("does not place unfinished work into elapsed hours", () => {
    const plan = buildDayPlan(defaultBlueprint, [work], emptyDay("2026-12-21"), 10 * 60);
    expect(plan.placed.every((item) => item.startMinutes >= 10 * 60)).toBe(true);
    expect(plan.placed[0]?.start).toBe("12:00");
    expect(plan.windows.every((window) => window.start >= 10 * 60)).toBe(true);
  });

  it("keeps a future day on its configured planning hours", () => {
    const plan = buildDayPlan(defaultBlueprint, [work], emptyDay("2026-12-21"));
    expect(plan.placed[0]?.start).toBe("07:00");
  });

  it("leaves no free window after planning hours", () => {
    const plan = buildDayPlan(defaultBlueprint, [], emptyDay("2026-12-21"), 22 * 60);
    expect(plan.free).toBe(0);
    expect(plan.placed).toHaveLength(0);
    expect(plan.unplaced).toHaveLength(defaultBlueprint.fullSteps.length);
  });

  it("starts the remaining day at the current time during an ongoing commitment", () => {
    const plan = buildDayPlan(defaultBlueprint, [work], emptyDay("2026-12-21"), 10 * 60);
    expect(plan.placed.every((item) => item.endMinutes <= 9 * 60 || item.startMinutes >= 12 * 60)).toBe(true);
  });

  it("moves a saved morning placement when that hour has elapsed", () => {
    const day = emptyDay("2026-12-21");
    day.placements["full-walk"] = "07:00";
    const plan = buildDayPlan(defaultBlueprint, [], day, 8 * 60);
    expect(plan.placed.find((item) => item.step.id === "full-walk")?.startMinutes).toBeGreaterThanOrEqual(8 * 60);
  });

  it("keeps completed tasks out of the remaining plan", () => {
    const day = emptyDay("2026-12-21");
    day.stepsDone["full-walk"] = true;
    const plan = buildDayPlan(defaultBlueprint, [], day, 9 * 60);
    expect(plan.placed.some((item) => item.step.id === "full-walk")).toBe(false);
    expect(plan.remaining.some((item) => item.id === "full-walk")).toBe(false);
  });

  it("returns the same remaining-day plan for the same inputs", () => {
    const first = buildDayPlan(defaultBlueprint, [work], emptyDay("2026-12-21"), 11 * 60 + 15);
    const second = buildDayPlan(defaultBlueprint, [work], emptyDay("2026-12-21"), 11 * 60 + 15);
    expect(second).toEqual(first);
  });

  it("keeps remaining-day placements inside free windows and off fixed time", () => {
    const now = 10 * 60 + 15;
    const plan = buildDayPlan(defaultBlueprint, [work, overlap], emptyDay("2026-12-21"), now);
    const ids = new Set<string>();
    for (const item of plan.placed) {
      expect(ids.has(item.step.id)).toBe(false);
      ids.add(item.step.id);
      expect(item.endMinutes - item.startMinutes).toBe(item.step.minutes);
      expect(item.startMinutes).toBeGreaterThanOrEqual(now);
      expect(item.startMinutes >= 12 * 60 + 15 || item.endMinutes <= 9 * 60).toBe(true);
    }
    for (const item of plan.unplaced) ids.add(item.step.id);
    expect(ids.size).toBe(plan.remaining.length);
    expect(plan.placed.length + plan.unplaced.length).toBe(plan.remaining.length);
  });

  it("starts remaining windows after the current time and keeps later fragments", () => {
    const windows = freeWindows([work], "07:00", "22:00", [], 10 * 60);
    expect(windows).toEqual([{ start: 12 * 60, end: 22 * 60, minutes: 600 }]);
    expect(freeWindows([work], "07:00", "22:00", [], 6 * 60)[0]?.start).toBe(7 * 60);
  });

  it("keeps local date keys across a daylight-saving weekend", () => {
    expect(addDays("2026-03-07", 1)).toBe("2026-03-08");
    expect(addDays("2026-03-08", 1)).toBe("2026-03-09");
    expect(addDays("2026-10-31", 1)).toBe("2026-11-01");
    expect(addDays("2026-11-01", 1)).toBe("2026-11-02");
    expect(toDateKey(new Date(2026, 2, 8, 0, 30))).toBe("2026-03-08");
    expect(toDateKey(new Date(2026, 10, 1, 1, 30))).toBe("2026-11-01");
  });
});
