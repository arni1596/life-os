export type Category = "work" | "school" | "home" | "personal";

export type DayMode = "full" | "minimum";

export type ViewId = "today" | "week" | "plan" | "history" | "settings";

export type PlanStep = {
  id: string;
  title: string;
  minutes: number;
  category: Category;
};

export type BasicItem = {
  id: string;
  title: string;
};

export type Commitment = {
  id: string;
  title: string;
  category: Category;
  date: string;
  start: string;
  end: string;
  recurringId?: string;
  allDay?: boolean;
  blocksTime?: boolean;
  uid?: string;
  tzid?: string;
};

export type RecurringRule = {
  id: string;
  title: string;
  category: Category;
  start: string;
  end: string;
  weekdays: number[];
};

export type DayRecord = {
  date: string;
  mode: DayMode;
  basicsDone: Record<string, boolean>;
  stepsDone: Record<string, boolean>;
  placements: Record<string, string>;
  movedOut: string[];
  extras: PlanStep[];
  durationOverrides: Record<string, number>;
};

export type Blueprint = {
  basics: BasicItem[];
  fullSteps: PlanStep[];
  minimumSteps: PlanStep[];
  dayStart: string;
  dayEnd: string;
};

export type AppState = {
  version: 4;
  blueprint: Blueprint;
  commitments: Commitment[];
  recurring: RecurringRule[];
  days: Record<string, DayRecord>;
  selectedDate: string;
  view: ViewId;
  lastBackupAt?: string;
};

export type ConflictKind = "overlap" | "capacity" | "outside-hours" | "window";

export type Conflict = {
  id: string;
  kind: ConflictKind;
  message: string;
  stepId?: string;
  commitmentId?: string;
};

export type FreeWindow = {
  start: number;
  end: number;
  minutes: number;
};

export type PlacedStep = {
  step: PlanStep;
  start: string;
  end: string;
  startMinutes: number;
  endMinutes: number;
};

export type UnplacedStep = {
  step: PlanStep;
  reason: string;
  longestWindow: number;
};

export type DayPlan = {
  steps: PlanStep[];
  remaining: PlanStep[];
  placed: PlacedStep[];
  unplaced: UnplacedStep[];
  windows: FreeWindow[];
  remainingWindows: FreeWindow[];
  needed: number;
  free: number;
  longestWindow: number;
};
