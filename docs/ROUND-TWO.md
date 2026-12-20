# Round two evaluation

Scores are comparative judgments from this review, not a ranking against a measured market sample.

| Area | Score | Evidence |
| --- | --- | --- |
| Visual identity | 7.5 | Ink ground and muted green replace the earlier charcoal and steel. Still a dark planner, not a marketing page. |
| Planning usefulness | 8.0 | Full day and Minimum day now place flexible tasks into free windows and keep fixed commitments in place. |
| Capacity handling | 8.0 | Remaining time, longest window, and completed-task exclusion are calculated. Amazing Marvin already offers capacity estimation. |
| Conflict resolution | 7.5 | A day that does not fit offers Minimum day, shorten, move to tomorrow, and a direct edit for the later overlapping commitment. |
| Scheduling interaction | 7.0 | Duration steppers, place-in-window, move-to-tomorrow, and overlap edit work. There is no drag-to-reschedule. |
| Mobile design | 7.5 | Mobile Today uses an agenda. The timeline is optional. Plan controls sit below the schedule. |
| Accessibility | 8.0 | Category names, keyboard shortcuts, dialogs, and axe found no serious Today violations. Lighthouse accessibility was 100 on the production build. |
| Privacy | 8.5 | No account. Data stays in the browser. Settings say it does not sync and can be cleared with site data. |
| Reliability | 7.5 | 17 unit tests, 5 Playwright workflows, production build. Browser storage is not a permanent backup. |
| Public presentation | 7.5 | README, demo route, screenshots, changelog, CI workflow, and deployment config. Nothing is published. |

## Limitations

- Repeats are weekday rules, not full iCalendar recurrence.
- ICS import keeps timed events on a single day and skips all-day events.
- IndexedDB and localStorage can both be cleared by the browser.
- The demo uses the current local date, so the fictional schedule follows today rather than a fixed Saturday.
- Drag-and-drop was evaluated and left out. The same moves are available from buttons and the keyboard.

## Tests run

- `npm test`: 20 passed
- `npx playwright test`: 5 passed
- `npm run lint`: 0 errors, 1 existing hook warning
- `npm run build`: succeeded
- Lighthouse on the production build at `/`: performance 95, accessibility 100, best practices 100
