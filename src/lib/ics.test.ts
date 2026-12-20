import { describe, expect, it } from "vitest";
import { exportIcs, importIcs, mergeImportedCommitments } from "./ics";
import { busyMinutes } from "./schedule";

describe("ics", () => {
  it("round-trips a timed commitment", () => {
    const ics = exportIcs([
      {
        id: "seminar",
        title: "Seminar, room 2",
        category: "school",
        date: "2026-12-22",
        start: "14:00",
        end: "15:30",
      },
    ]);
    const imported = importIcs(ics);
    expect(imported).toHaveLength(1);
    expect(imported[0]?.title).toBe("Seminar, room 2");
    expect(imported[0]?.date).toBe("2026-12-22");
    expect(imported[0]?.start).toBe("14:00");
    expect(imported[0]?.end).toBe("15:30");
    expect(imported[0]?.category).toBe("school");
    expect(imported[0]?.allDay).toBeUndefined();
  });

  it("keeps an all-day event date-valued and blocks the planning day", () => {
    const imported = importIcs(`BEGIN:VCALENDAR
BEGIN:VEVENT
UID:holiday-1
DTSTART;VALUE=DATE:20261222
DTEND;VALUE=DATE:20261223
SUMMARY:Holiday
END:VEVENT
END:VCALENDAR`);
    expect(imported).toHaveLength(1);
    expect(imported[0]?.title).toBe("Holiday");
    expect(imported[0]?.date).toBe("2026-12-22");
    expect(imported[0]?.allDay).toBe(true);
    expect(imported[0]?.blocksTime).toBe(true);
    expect(imported[0]?.start).not.toBe("07:00");
    expect(imported[0]?.end).not.toBe("22:00");
    expect(busyMinutes(imported, "07:00", "22:00")).toBe(15 * 60);
  });

  it("treats a transparent all-day event as informational", () => {
    const imported = importIcs(`BEGIN:VCALENDAR
BEGIN:VEVENT
DTSTART:20261222
DTEND:20261223
TRANSP:TRANSPARENT
SUMMARY:Birthday
END:VEVENT
END:VCALENDAR`);
    expect(imported[0]?.allDay).toBe(true);
    expect(imported[0]?.blocksTime).toBe(false);
    expect(busyMinutes(imported, "07:00", "22:00")).toBe(0);
  });

  it("expands a multi-day all-day event with an exclusive end date", () => {
    const imported = importIcs(`BEGIN:VCALENDAR
BEGIN:VEVENT
UID:trip
DTSTART;VALUE=DATE:20261222
DTEND;VALUE=DATE:20261225
SUMMARY:Trip
END:VEVENT
END:VCALENDAR`);
    expect(imported.map((item) => item.date)).toEqual(["2026-12-22", "2026-12-23", "2026-12-24"]);
  });

  it("splits a timed event that crosses midnight", () => {
    const imported = importIcs(`BEGIN:VCALENDAR
BEGIN:VEVENT
DTSTART:20261222T220000
DTEND:20261223T010000
SUMMARY:Late shift
END:VEVENT
END:VCALENDAR`);
    expect(imported).toHaveLength(2);
    expect(imported[0]).toMatchObject({ date: "2026-12-22", start: "22:00", end: "24:00" });
    expect(imported[1]).toMatchObject({ date: "2026-12-23", start: "00:00", end: "01:00" });
  });

  it("does not place a midnight end onto the next date", () => {
    const imported = importIcs(`BEGIN:VCALENDAR
BEGIN:VEVENT
DTSTART:20261222T220000
DTEND:20261223T000000
SUMMARY:Until midnight
END:VEVENT
END:VCALENDAR`);
    expect(imported).toHaveLength(1);
    expect(imported[0]?.date).toBe("2026-12-22");
    expect(imported[0]?.end).toBe("24:00");
  });

  it("converts a UTC timestamp into local time", () => {
    const imported = importIcs(`BEGIN:VCALENDAR
BEGIN:VEVENT
DTSTART:20261222T180000Z
DTEND:20261222T190000Z
SUMMARY:Call
END:VEVENT
END:VCALENDAR`);
    const start = new Date("2026-12-22T18:00:00Z");
    const end = new Date("2026-12-22T19:00:00Z");
    const clock = (value: Date) =>
      `${String(value.getHours()).padStart(2, "0")}:${String(value.getMinutes()).padStart(2, "0")}`;
    expect(imported[0]?.date).toBe(
      `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`,
    );
    expect(imported[0]?.start).toBe(clock(start));
    expect(imported[0]?.end).toBe(clock(end));
    expect(imported[0]?.tzid).toBe("UTC");
  });

  it("skips events that are already on the calendar", () => {
    const ics = `BEGIN:VCALENDAR
BEGIN:VEVENT
UID:same-event
DTSTART:20261222T090000
DTEND:20261222T100000
SUMMARY:Standup
END:VEVENT
END:VCALENDAR`;
    const first = importIcs(ics);
    const again = mergeImportedCommitments(first, importIcs(ics));
    expect(first).toHaveLength(1);
    expect(again).toHaveLength(0);
  });
});
