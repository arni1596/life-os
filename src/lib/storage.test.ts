import { describe, expect, it } from "vitest";
import { createSampleState } from "./sample";
import { importState, migrateState, readStoredState } from "./storage";

describe("storage", () => {
  it("migrates a version 3 backup and keeps empty lists empty", () => {
    const sample = createSampleState("2026-12-19");
    const migrated = migrateState({
      version: 3,
      blueprint: { ...sample.blueprint, fullSteps: [] },
      commitments: sample.commitments,
      recurring: sample.recurring,
      days: {
        "2026-12-19": {
          date: "2026-12-19",
          mode: "full",
          basicsDone: {},
          stepsDone: {},
        },
      } as unknown as undefined,
      selectedDate: "2026-12-19",
      view: "today",
    });
    expect(migrated.version).toBe(4);
    expect(migrated.blueprint.fullSteps).toEqual([]);
    expect(migrated.days["2026-12-19"]?.placements).toEqual({});
  });

  it("restores a current backup without dropping placements", () => {
    const sample = createSampleState("2026-12-19");
    sample.days["2026-12-19"]!.placements["full-walk"] = "13:00";
    const restored = importState(JSON.stringify(sample));
    expect(restored.days["2026-12-19"]?.placements["full-walk"]).toBe("13:00");
    expect(restored.commitments.length).toBe(sample.commitments.length);
  });

  it("rejects a file that is not a Life OS backup", () => {
    expect(() => importState("{\"hello\":true}")).toThrow("Life OS backup");
  });

  it("rejects a corrupted backup file", () => {
    expect(() => importState("{")).toThrow("Life OS backup");
  });

  it("reports a corrupted saved schedule instead of treating it as empty", () => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
      },
    });
    store.set("lifeos_state_v4", "{");
    expect(readStoredState()).toEqual({ status: "corrupt" });
  });
});
