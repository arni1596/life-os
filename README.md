# Life OS

A local-first daily planner that fits flexible tasks around fixed commitments and adapts when the day changes.

![Life OS Today view with the day ribbon and schedule](public/screenshots/today-desktop.png)

Life OS keeps the day in this browser. Choose a full day or a minimum day, leave fixed commitments where they are, and place unfinished flexible tasks into the windows that are still free.

## Full day and minimum day

**Full day** places the longer task list: a walk, a focused work block, study, one admin task, and a kitchen reset.

**Minimum day** keeps the smaller list: drink water and stretch, do one required task, and clear one surface.

On today, unfinished flexible tasks are placed only in the planning hours that remain after the current local time. Future days use the full planning hours. A day that no longer fits stays visible, with the conflict named and the next correction next to it.

## Day ribbon

The day ribbon is drawn from the same schedule as the timeline. It marks fixed commitments, flexible tasks, free windows, elapsed time, the current time, and overlaps. Selecting a wide segment names that item. Narrow screens list the same segments under the ribbon.

## Privacy and offline use

The schedule stays in this browser, in `localStorage` and IndexedDB. There is no account, sync service, or server copy. The fictional `/demo` route uses a 10:15 AM clock and does not write to the saved schedule.

After the first online visit, the service worker can reload the app offline. Browser storage is not a permanent archive. Export a backup if the schedule needs to live outside this browser.

## Demo

A fictional overloaded day is available at `/demo`. The recording in [public/media/life-os-demo.mp4](public/media/life-os-demo.mp4) shows that day, a ribbon selection, a duration change that no longer fits, minimum day, and the correction that clears the remaining fixed overlaps.

## Scheduling

`src/lib/schedule.ts` is the source of truth for placement, the ribbon, and conflict checks.

1. Expand the fixed commitments for the selected local date, including repeating items.
2. Start today at the later of the planning start and the current local time.
3. Subtract fixed commitments from the planning hours.
4. Keep a saved flexible placement only when that window still fits.
5. Place each remaining unfinished task in the earliest free window that can hold it.
6. Report overlaps, tasks that do not fit, and a day whose flexible work is longer than the free time.

The same inputs produce the same plan. Historical days are read from their saved records and are not rewritten from the current clock.

## Architecture

```mermaid
flowchart LR
  UI[Today, Week, Plan] --> Scheduler[schedule.ts]
  Scheduler --> Ribbon[Day ribbon]
  Scheduler --> Timeline[Timeline and agenda]
  UI --> Store[localStorage and IndexedDB]
  UI --> Calendar[ICS import and export]
```

- `src/components/life-os-app.tsx` holds the client UI and local state.
- `src/lib/schedule.ts` expands repeating items, finds free windows, places flexible tasks, and detects conflicts.
- `src/lib/storage.ts` and `src/lib/db.ts` keep `lifeos_state_v4` in the browser.
- `src/lib/ics.ts` imports and exports calendar events. All-day events stay date-valued. Transparent events stay visible and do not block time. Repeating `RRULE` values are not expanded.
- Dates use the local calendar day, written as `YYYY-MM-DD`.

## Screenshots

![Today on desktop](public/screenshots/today-desktop.png)

![Today on mobile](public/screenshots/today-mobile.png)

![Fictional demo day](public/screenshots/demo-desktop.png)

![Fictional demo day on mobile](public/screenshots/demo-mobile.png)

![Week](public/screenshots/week-desktop.png)

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Next.js.

```bash
npm test
npm run lint
npm run typecheck
npm run build
npx playwright install
npx playwright test
```

`npm run build` writes a static export to `out/`.

## Limitations

- Data stays in this browser and can be cleared with site data.
- There is no account, sync, or automatic backup.
- Imported repeating calendar rules are stored only as the dated occurrence in the file.
- Flexible tasks are moved with controls. Drag-to-reschedule is not included.
- After the first online visit, the service worker can reload the app offline. It does not sync or back up the schedule.
- Installation depends on the browser. Safari on iPhone uses Add to Home Screen rather than a desktop install prompt.
- If the saved schedule cannot be read, Life OS opens a sample week and does not overwrite the damaged copy until a backup is imported or the sample week is restored.

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

## License

MIT. See [LICENSE](LICENSE). Instrument Sans is licensed under the SIL Open Font License. See [public/licenses/InstrumentSans-OFL.txt](public/licenses/InstrumentSans-OFL.txt).
