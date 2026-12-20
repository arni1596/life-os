import { addDays, minutesFromTime, pad, timeFromMinutes, toDateKey } from "./dates";
import type { Category, Commitment } from "./types";

const CATEGORY_FROM_ICS: Record<string, Category> = {
  WORK: "work",
  SCHOOL: "school",
  HOME: "home",
  PERSONAL: "personal",
};

type Stamp = {
  date: string;
  time: string;
  allDay: boolean;
  tzid?: string;
};

function unfold(ics: string) {
  return ics.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "");
}

function unescapeText(value: string) {
  return value
    .replace(/\\n/gi, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\");
}

function escapeText(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

function property(block: string, name: string) {
  const line = block.split("\n").find((item) => item.startsWith(`${name}:`) || item.startsWith(`${name};`));
  if (!line) return null;
  const split = line.indexOf(":");
  const head = line.slice(0, split);
  const value = line.slice(split + 1).trim();
  const params = Object.fromEntries(
    head
      .split(";")
      .slice(1)
      .map((part) => {
        const eq = part.indexOf("=");
        return eq === -1 ? [part, ""] : [part.slice(0, eq).toUpperCase(), part.slice(eq + 1)];
      }),
  );
  return { value, params };
}

function zoneParts(ms: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(ms));
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: read("hour"),
    minute: read("minute"),
  };
}

function zonedWallTimeToLocal(date: string, time: string, timeZone: string) {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  let guess = Date.UTC(year, month - 1, day, hour, minute);
  for (let i = 0; i < 4; i += 1) {
    const shown = zoneParts(guess, timeZone);
    const shownMs = Date.UTC(shown.year, shown.month - 1, shown.day, shown.hour, shown.minute);
    const wantedMs = Date.UTC(year, month - 1, day, hour, minute);
    guess += wantedMs - shownMs;
  }
  const local = new Date(guess);
  return {
    date: toDateKey(local),
    time: `${pad(local.getHours())}:${pad(local.getMinutes())}`,
  };
}

function parseStamp(raw: string, params: Record<string, string>): Stamp | null {
  const compact = raw.replace(/[-:]/g, "");
  const match = compact.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?)?(Z)?$/);
  if (!match) return null;
  const [, year, month, day, hour = "00", minute = "00", , zulu] = match;
  const date = `${year}-${month}-${day}`;
  const time = `${hour}:${minute}`;
  const allDay = params.VALUE === "DATE" || !raw.includes("T");
  if (allDay) return { date, time: "00:00", allDay: true };

  if (zulu) {
    const local = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute)));
    return {
      date: toDateKey(local),
      time: `${pad(local.getHours())}:${pad(local.getMinutes())}`,
      allDay: false,
      tzid: "UTC",
    };
  }

  const tzid = params.TZID;
  if (tzid) {
    try {
      const local = zonedWallTimeToLocal(date, time, tzid);
      return { ...local, allDay: false, tzid };
    } catch {
      return { date, time, allDay: false, tzid };
    }
  }

  return { date, time, allDay: false };
}

function parseDuration(value: string) {
  const match = value.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/);
  if (!match) return null;
  const days = Number(match[1] ?? 0);
  const hours = Number(match[2] ?? 0);
  const minutes = Number(match[3] ?? 0);
  return days * 24 * 60 + hours * 60 + minutes;
}

function addMinutes(date: string, time: string, minutes: number) {
  const total = minutesFromTime(time) + minutes;
  const dayDelta = Math.floor(total / (24 * 60));
  const rest = ((total % (24 * 60)) + 24 * 60) % (24 * 60);
  return { date: addDays(date, dayDelta), time: timeFromMinutes(rest) };
}

function datesUntil(start: string, endExclusive: string) {
  const dates: string[] = [];
  let cursor = start;
  for (let i = 0; i < 366 && cursor < endExclusive; i += 1) {
    dates.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return dates;
}

function categoryOf(block: string): Category {
  const raw = property(block, "CATEGORIES")?.value.split(",")[0]?.toUpperCase() ?? "";
  return CATEGORY_FROM_ICS[raw] ?? "personal";
}

export function commitmentKey(item: Commitment) {
  if (item.uid) return `uid:${item.uid}:${item.date}`;
  return `local:${item.title}:${item.date}:${item.start}:${item.end}:${item.allDay ? "all" : "timed"}`;
}

export function mergeImportedCommitments(existing: Commitment[], imported: Commitment[]) {
  const seen = new Set(existing.map(commitmentKey));
  const added: Commitment[] = [];
  for (const item of imported) {
    const key = commitmentKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    added.push(item);
  }
  return added;
}

export function exportIcs(commitments: Commitment[]) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Life OS//EN",
    "CALSCALE:GREGORIAN",
  ];
  for (const item of commitments) {
    lines.push("BEGIN:VEVENT", `UID:${item.uid ?? `${item.id}@life-os.local`}`);
    if (item.allDay) {
      lines.push(
        `DTSTART;VALUE=DATE:${item.date.replaceAll("-", "")}`,
        `DTEND;VALUE=DATE:${addDays(item.date, 1).replaceAll("-", "")}`,
      );
    } else {
      const start = item.date.replaceAll("-", "") + "T" + item.start.replace(":", "") + "00";
      const end = item.date.replaceAll("-", "") + "T" + item.end.replace(":", "") + "00";
      lines.push(`DTSTART:${start}`, `DTEND:${end}`);
    }
    lines.push(`SUMMARY:${escapeText(item.title)}`, `CATEGORIES:${item.category.toUpperCase()}`);
    if (item.blocksTime === false) lines.push("TRANSP:TRANSPARENT");
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export function importIcs(raw: string): Commitment[] {
  const text = unfold(raw);
  const blocks = text.split("BEGIN:VEVENT").slice(1);
  const commitments: Commitment[] = [];

  for (const block of blocks) {
    const body = block.split("END:VEVENT")[0] ?? "";
    const startProp = property(body, "DTSTART");
    if (!startProp) continue;
    const start = parseStamp(startProp.value, startProp.params);
    if (!start) continue;

    const endProp = property(body, "DTEND");
    const durationProp = property(body, "DURATION");
    let end = endProp ? parseStamp(endProp.value, endProp.params) : null;
    if (!end && durationProp) {
      const minutes = parseDuration(durationProp.value);
      if (minutes !== null) {
        if (start.allDay) {
          end = { date: addDays(start.date, Math.max(1, Math.round(minutes / (24 * 60)))), time: "00:00", allDay: true };
        } else {
          const shifted = addMinutes(start.date, start.time, minutes);
          end = { ...shifted, allDay: false };
        }
      }
    }
    if (!end) {
      end = start.allDay
        ? { date: addDays(start.date, 1), time: "00:00", allDay: true }
        : { date: start.date, time: timeFromMinutes(minutesFromTime(start.time) + 60), allDay: false };
    }

    const title = unescapeText(property(body, "SUMMARY")?.value || "Imported event");
    const uid = property(body, "UID")?.value;
    const transparent = (property(body, "TRANSP")?.value ?? "OPAQUE").toUpperCase() === "TRANSPARENT";
    const category = categoryOf(body);
    const baseId = uid ? `ics-${uid}` : `ics-${commitments.length + 1}`;

    if (start.allDay) {
      const endDate = end.date > start.date ? end.date : addDays(start.date, 1);
      for (const date of datesUntil(start.date, endDate)) {
        commitments.push({
          id: `${baseId}-${date}-all-day`,
          title,
          category,
          date,
          start: "00:00",
          end: "00:00",
          allDay: true,
          blocksTime: !transparent,
          uid,
          tzid: start.tzid,
        });
      }
      continue;
    }

    let cursorDate = start.date;
    let cursorTime = start.time;
    let guard = 0;
    while (guard < 366 && (cursorDate < end.date || (cursorDate === end.date && cursorTime < end.time))) {
      const lastDay = cursorDate === end.date;
      const sliceEnd = lastDay ? end.time : "24:00";
      if (sliceEnd > cursorTime || (!lastDay && cursorTime < "24:00")) {
        commitments.push({
          id: `${baseId}-${cursorDate}-${cursorTime.replace(":", "")}`,
          title,
          category,
          date: cursorDate,
          start: cursorTime,
          end: sliceEnd === "24:00" ? "24:00" : sliceEnd,
          blocksTime: !transparent,
          uid,
          tzid: start.tzid,
        });
      }
      if (lastDay) break;
      cursorDate = addDays(cursorDate, 1);
      cursorTime = "00:00";
      guard += 1;
    }
  }

  return commitments;
}

export function icsFilename(today: string) {
  return `life-os-${today}.ics`;
}

export function stampNow() {
  const now = new Date();
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}T${pad(now.getHours())}${pad(now.getMinutes())}00`;
}
