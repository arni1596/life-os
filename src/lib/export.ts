import { monthPrefix } from "./dates";
import { completionSummary, normalizeDay } from "./schedule";
import type { AppState } from "./types";

function csvCell(value: string | number) {
  const cell = String(value ?? "");
  if (cell.includes(",") || cell.includes('"') || cell.includes("\n")) {
    return `"${cell.replaceAll('"', '""')}"`;
  }
  return cell;
}

export function monthCsv(state: AppState, today: string) {
  const month = monthPrefix(today);
  const rows = [["date", "mode", "basics_done", "basics_total", "steps_done", "steps_total"].join(",")];
  const dates = Object.keys(state.days)
    .filter((date) => date.startsWith(month))
    .sort();

  for (const date of dates) {
    const day = normalizeDay(state.days[date], date);
    const summary = completionSummary(day, state.blueprint);
    rows.push(
      [
        date,
        day.mode,
        summary.basicsDone,
        summary.basicsTotal,
        summary.stepsDone,
        summary.stepsTotal,
      ]
        .map(csvCell)
        .join(","),
    );
  }

  return rows.join("\n");
}

export function downloadText(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
