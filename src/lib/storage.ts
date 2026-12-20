import { toDateKey } from "./dates";
import { createSampleState, defaultBlueprint } from "./sample";
import { emptyDay, normalizeDay } from "./schedule";
import type { AppState, Blueprint, Commitment, DayMode, RecurringRule } from "./types";

export const STORAGE_KEY = "lifeos_state_v4";
export const LEGACY_STORAGE_KEY = "lifeos_state_v3";

function isMode(value: unknown): value is DayMode {
  return value === "full" || value === "minimum";
}

function sanitizeBlueprint(value: unknown): Blueprint {
  if (!value || typeof value !== "object") return defaultBlueprint;
  const candidate = value as Partial<Blueprint>;
  return {
    dayStart: typeof candidate.dayStart === "string" ? candidate.dayStart : defaultBlueprint.dayStart,
    dayEnd: typeof candidate.dayEnd === "string" ? candidate.dayEnd : defaultBlueprint.dayEnd,
    basics: Array.isArray(candidate.basics) ? candidate.basics : defaultBlueprint.basics,
    fullSteps: Array.isArray(candidate.fullSteps) ? candidate.fullSteps : defaultBlueprint.fullSteps,
    minimumSteps: Array.isArray(candidate.minimumSteps)
      ? candidate.minimumSteps
      : defaultBlueprint.minimumSteps,
  };
}

function sanitizeDays(value: unknown) {
  if (!value || typeof value !== "object") return {};
  const days: AppState["days"] = {};
  for (const [date, record] of Object.entries(value as Record<string, unknown>)) {
    days[date] = normalizeDay(record as AppState["days"][string], date);
  }
  return days;
}

export function migrateState(parsed: Omit<Partial<AppState>, "version" | "days"> & { version?: number; days?: unknown }): AppState {
  const today = toDateKey(new Date());
  return {
    version: 4,
    blueprint: sanitizeBlueprint(parsed.blueprint),
    commitments: Array.isArray(parsed.commitments) ? (parsed.commitments as Commitment[]) : [],
    recurring: Array.isArray(parsed.recurring) ? (parsed.recurring as RecurringRule[]) : [],
    days: sanitizeDays(parsed.days),
    selectedDate: typeof parsed.selectedDate === "string" ? parsed.selectedDate : today,
    view: parsed.view ?? "today",
    lastBackupAt: typeof parsed.lastBackupAt === "string" ? parsed.lastBackupAt : undefined,
  };
}

export type StoredRead =
  | { status: "empty" }
  | { status: "ok"; state: AppState }
  | { status: "corrupt" };

export function readStoredState(): StoredRead {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return { status: "empty" };
    const parsed = JSON.parse(raw) as Omit<Partial<AppState>, "version" | "days"> & { version?: number; days?: unknown };
    if (!parsed || typeof parsed !== "object" || (parsed.version !== 3 && parsed.version !== 4)) {
      return { status: "corrupt" };
    }
    return { status: "ok", state: migrateState(parsed) };
  } catch {
    return { status: "corrupt" };
  }
}

export function loadState(): AppState {
  const stored = readStoredState();
  if (stored.status === "ok") return stored.state;
  return createSampleState(toDateKey(new Date()));
}

export function saveState(state: AppState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function exportState(state: AppState) {
  return JSON.stringify({ ...state, lastBackupAt: new Date().toISOString() }, null, 2);
}

export function importState(raw: string): AppState {
  let parsed: Omit<Partial<AppState>, "version" | "days"> & { version?: number; days?: unknown };
  try {
    parsed = JSON.parse(raw) as Omit<Partial<AppState>, "version" | "days"> & { version?: number; days?: unknown };
  } catch {
    throw new Error("This file is not a Life OS backup.");
  }
  if (!parsed || typeof parsed !== "object" || (parsed.version !== 3 && parsed.version !== 4)) {
    throw new Error("This file is not a Life OS backup.");
  }
  return migrateState(parsed);
}

export function migrateLegacyMode(value: unknown): DayMode {
  if (value === "bad") return "minimum";
  if (isMode(value)) return value;
  return "full";
}

export function ensureDayRecord(state: AppState, date: string) {
  return state.days[date] ?? emptyDay(date);
}
