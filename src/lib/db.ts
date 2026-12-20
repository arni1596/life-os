import Dexie, { type Table } from "dexie";
import { createSampleState } from "./sample";
import { toDateKey } from "./dates";
import { readStoredState, saveState } from "./storage";
import type { AppState } from "./types";

type StoredState = {
  id: string;
  value: AppState;
};

class LifeOsDatabase extends Dexie {
  kv!: Table<StoredState, string>;

  constructor() {
    super("life-os");
    this.version(1).stores({ kv: "id" });
  }
}

const db = typeof window === "undefined" ? null : new LifeOsDatabase();

export function loadLocalState(): { state: AppState; corrupt: boolean } | null {
  if (typeof window === "undefined") return null;
  const local = readStoredState();
  if (local.status === "ok") return { state: local.state, corrupt: false };
  if (local.status === "corrupt") return { state: createSampleState(toDateKey(new Date())), corrupt: true };
  return null;
}

export async function loadPersistedState(): Promise<{ state: AppState; corrupt: boolean }> {
  const local = typeof window === "undefined" ? { status: "empty" as const } : readStoredState();
  let indexed: AppState | null = null;
  if (db) {
    try {
      const row = await db.kv.get("state");
      if (row?.value?.version === 4) indexed = row.value;
    } catch {
      indexed = null;
    }
  }

  if (local.status === "ok") {
    if (db && !indexed) {
      try {
        await db.kv.put({ id: "state", value: local.state });
      } catch {
        // Local storage still holds the schedule.
      }
    }
    return { state: local.state, corrupt: false };
  }

  if (indexed) return { state: indexed, corrupt: false };

  if (local.status === "corrupt") {
    return { state: createSampleState(toDateKey(new Date())), corrupt: true };
  }

  const sample = createSampleState(toDateKey(new Date()));
  if (db) {
    try {
      await db.kv.put({ id: "state", value: sample });
    } catch {
      // The sample week can still open without IndexedDB.
    }
  }
  return { state: sample, corrupt: false };
}

export async function savePersistedState(state: AppState) {
  const localOk = saveState(state);
  if (!db) return localOk;
  try {
    await db.kv.put({ id: "state", value: state });
    return true;
  } catch {
    return localOk;
  }
}
