# Changelog

## 1.0.0

- The first HTML includes today's date so the day number can paint before the planner finishes loading.
- Instrument Sans is served as WOFF2.
- The production build is a static export that can be hosted on GitHub Pages, including direct navigation to the fictional demo.

## 0.7.0

- Today schedules unfinished flexible tasks into the remaining planning windows after the current local time.
- The day ribbon marks elapsed time and the current time. Historical days keep their saved schedule.
- Wide ribbon segments show their names. Narrow screens list the same segments under the ribbon. Overlapping commitments stack without changing their time span.
- Added quick task capture, undo and redo, and a confirmation when a duration change would leave a task unplaced.
- A damaged saved schedule is no longer overwritten until a backup is imported or the sample week is restored.

## 0.6.0

- Rebuilt the planner around a black and off-white identity, a masthead, and a day ribbon drawn from the schedule.
- Selecting a ribbon segment names the item and marks it in the day. Changing a duration names the later task that moved.
- Week columns show a compact ribbon for each day. Settings separates day hours from backup and calendar files.

## 0.5.0

- Applied the Deep Ocean palette, self-hosted Instrument Sans, and a schedule-first Today layout.
- Kept all-day calendar events date-valued, with exclusive end dates, transparency, multi-day spans, timezone conversion, and duplicate import checks.
- Added move-to-day controls, visual regression snapshots, and an all-day import check.

## 0.4.0

- Rebuilt the planner as an open paper schedule with Newsreader dates and Source Sans 3 text.
- Made the day list the main schedule on desktop and mobile, with the timeline behind a control.
- Imported all-day calendar events as the planning day.
- Cleared the keyboard-effect hook warning.

## 0.3.0

- Place flexible Full day and Minimum day tasks into the remaining free windows.
- Explain when a task does not fit, and offer switch-to-minimum, shorten, move-to-tomorrow, or a direct edit of an overlapping commitment.
- List Week items in time order, with fixed and flexible labels.
- Show fixed commitments and flexible tasks with category names, not color alone.
- Use a mobile agenda, a taller week layout, and in-app confirmation dialogs.
- Add ICS import and export, IndexedDB backup alongside localStorage, and a fictional `/demo`.
- Document browser storage limits. Local data does not sync across devices.

## 0.2.0

- Rebuilt Life OS around a capacity-aware day: Full day or Minimum day, plus the commitments already on the calendar.
- Added a day timeline, overlap and capacity conflict checks, repeating commitments, week view, and JSON backup.
- Replaced the previous dashboard layout, marketing copy, and UTC date keys.
- Added schedule tests and local-first import/export.
