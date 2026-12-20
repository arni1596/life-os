"use client";

import { useEffect, useRef, useState } from "react";
import { formatClock, formatDuration, minutesFromTime, timeFromMinutes } from "@/lib/dates";
import type { Commitment, DayPlan, FreeWindow } from "@/lib/types";

type RibbonSegment = {
  id: string;
  kind: "is-fixed" | "flexible" | "free" | "conflict";
  title: string;
  start: number;
  end: number;
};

export function DayRibbon({
  dayStart,
  dayEnd,
  commitments,
  plan,
  conflictIds,
  selectedId,
  onSelect,
  nowMinutes,
  elapsedUntil,
  interactive = true,
  compact = false,
}: {
  dayStart: string;
  dayEnd: string;
  commitments: Commitment[];
  plan: DayPlan;
  conflictIds: Set<string>;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  nowMinutes?: number | null;
  elapsedUntil?: number | null;
  interactive?: boolean;
  compact?: boolean;
}) {
  const start = minutesFromTime(dayStart);
  const end = minutesFromTime(dayEnd);
  const span = Math.max(1, end - start);
  const trackRef = useRef<HTMLDivElement>(null);
  const [trackWidth, setTrackWidth] = useState(0);

  useEffect(() => {
    const node = trackRef.current;
    if (!node) return;
    const update = () => setTrackWidth(node.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const segments: RibbonSegment[] = [
    ...commitments
      .filter((item) => !item.allDay)
      .map((item) => ({
        id: item.id,
        kind: conflictIds.has(item.id) ? ("conflict" as const) : ("is-fixed" as const),
        title: item.title,
        start: minutesFromTime(item.start),
        end: minutesFromTime(item.end),
      })),
    ...plan.placed.map((item) => ({
      id: item.step.id,
      kind: "flexible" as const,
      title: item.step.title,
      start: item.startMinutes,
      end: item.endMinutes,
    })),
    ...plan.remainingWindows.map((window: FreeWindow) => ({
      id: `free-${window.start}`,
      kind: "free" as const,
      title: `Free ${formatDuration(window.minutes)}`,
      start: window.start,
      end: window.end,
    })),
  ].sort((a, b) => a.start - b.start || a.end - b.end);
  const laneEnds: number[] = [];
  const lanes = new Map<string, number>();
  for (const segment of segments) {
    if (segment.kind === "free") {
      lanes.set(segment.id, 0);
      continue;
    }
    let lane = laneEnds.findIndex((end) => end <= segment.start);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(segment.end);
    } else {
      laneEnds[lane] = segment.end;
    }
    lanes.set(segment.id, lane);
  }
  const laneCount = Math.max(1, laneEnds.length);

  const selected = segments.find((segment) => segment.id === selectedId);
  const labeled = segments.filter((segment) => segment.kind !== "free");
  const nowLeft =
    nowMinutes != null && nowMinutes >= start && nowMinutes <= end
      ? ((nowMinutes - start) / span) * 100
      : null;
  const elapsedWidth =
    elapsedUntil != null && elapsedUntil > start
      ? ((Math.min(elapsedUntil, end) - start) / span) * 100
      : 0;

  function moveSelection(direction: -1 | 1) {
    if (!onSelect || segments.length === 0) return;
    const index = Math.max(
      0,
      segments.findIndex((segment) => segment.id === selectedId),
    );
    const next = segments[(index + direction + segments.length) % segments.length];
    onSelect(next.id);
  }

  return (
    <section className={compact ? "day-ribbon compact" : "day-ribbon"} aria-label={compact ? undefined : "Day ribbon"}>
      {compact ? null : (
        <div className="day-ribbon-scale">
          <span>{formatClock(dayStart)}</span>
          <span>{formatClock(timeFromMinutes(Math.round((start + end) / 2)))}</span>
          <span>{formatClock(dayEnd)}</span>
        </div>
      )}
      <div
        ref={trackRef}
        className={laneCount > 1 ? "day-ribbon-track stacked" : "day-ribbon-track"}
        tabIndex={interactive ? 0 : undefined}
        onKeyDown={
          interactive
            ? (event) => {
                if (event.key === "ArrowRight") {
                  event.preventDefault();
                  event.stopPropagation();
                  moveSelection(1);
                }
                if (event.key === "ArrowLeft") {
                  event.preventDefault();
                  event.stopPropagation();
                  moveSelection(-1);
                }
              }
            : undefined
        }
      >
        {elapsedWidth > 0 ? <span className="ribbon-elapsed" style={{ width: `${elapsedWidth}%` }} /> : null}
        {Array.from({ length: Math.floor(span / 60) + 1 }, (_, index) => (
          <span
            key={`tick-${index}`}
            className="ribbon-tick"
            style={{ left: `${((index * 60) / span) * 100}%` }}
          />
        ))}
        {segments.map((segment) => {
          const left = ((Math.max(segment.start, start) - start) / span) * 100;
          const width = ((Math.min(segment.end, end) - Math.max(segment.start, start)) / span) * 100;
          if (width <= 0) return null;
          const lane = lanes.get(segment.id) ?? 0;
          const className = `ribbon-segment ${segment.kind}${selectedId === segment.id ? " selected" : ""}${laneCount > 1 && segment.kind !== "free" ? ` lane-${lane}` : ""}`;
          const style = { left: `${left}%`, width: `${width}%` };
          const pixelWidth = trackWidth > 0 ? (width / 100) * trackWidth : 0;
          const label = pixelWidth >= 72 ? <span className="ribbon-label">{segment.title}</span> : null;
          if (!interactive || pixelWidth < 24) {
            return (
              <span key={segment.id} className={className} style={style} aria-hidden="true">
                {label}
              </span>
            );
          }
          return (
            <button
              key={segment.id}
              type="button"
              className={className}
              style={style}
              aria-pressed={selectedId === segment.id}
              aria-label={`${segment.title}, ${formatClock(timeFromMinutes(segment.start))} to ${formatClock(timeFromMinutes(segment.end))}`}
              title={`${segment.title} · ${formatClock(timeFromMinutes(segment.start))}–${formatClock(timeFromMinutes(segment.end))}`}
              onClick={() => onSelect?.(segment.id)}
            >
              {label}
            </button>
          );
        })}
        {nowLeft != null ? <span className="ribbon-now" style={{ left: `${nowLeft}%` }} /> : null}
      </div>
      {compact ? null : (
        <>
          <p className="day-ribbon-readout">
            {selected
              ? `${selected.title} · ${formatClock(timeFromMinutes(selected.start))}–${formatClock(timeFromMinutes(selected.end))}`
              : `${formatDuration(plan.free)} free across ${plan.windows.length} ${plan.windows.length === 1 ? "window" : "windows"}`}
          </p>
          <ul className="ribbon-legend">
            <li>
              <span className="swatch is-fixed" /> Fixed
            </li>
            <li>
              <span className="swatch flexible" /> Flexible
            </li>
            <li>
              <span className="swatch free" /> Free
            </li>
            {elapsedWidth > 0 ? (
              <li>
                <span className="swatch elapsed" /> Elapsed
              </li>
            ) : null}
            {segments.some((segment) => segment.kind === "conflict") ? (
              <li>
                <span className="swatch conflict" /> Conflict
              </li>
            ) : null}
          </ul>
          <ol className="ribbon-index">
            {labeled.map((segment) => (
              <li key={`index-${segment.id}`}>
                <button
                  type="button"
                  aria-pressed={selectedId === segment.id}
                  onClick={() => onSelect?.(segment.id)}
                >
                  <span>{formatClock(timeFromMinutes(segment.start))}</span>
                  <span>{segment.title}</span>
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
