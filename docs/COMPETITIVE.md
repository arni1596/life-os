# Product and library notes

Life OS is a local day planner. Automatic placement into free time is not unique. Life Console already uses daily time budgets and automatic placement. Sunsama, Openweek, and other planners also schedule tasks around a day.

This note records the capabilities reviewed for the current release. No competitor branding, assets, or interface was copied.

## Products reviewed

| Product | Capability studied | What Life OS kept |
| --- | --- | --- |
| Sunsama | Remaining-day scheduling, buffers, splitting, conflict resolution | Today places unfinished work only after the current local time. Conflicts name the overlap or the missing window and offer a concrete next action. Buffers and splitting were not added. |
| Things 3 | Task editing, quick capture, keyboard use | Quick capture adds a 25-minute task. Keyboard shortcuts cover capture-adjacent actions, day changes, and undo. |
| Flighty | Timeline status, elapsed time, current position | The day ribbon marks elapsed time and the current time from the same schedule as the timeline. |
| Raycast | Speed, keyboard actions, search | Shortcuts stay on the planner. A separate command palette was not added. |
| Todoist | Inbox, future work, rapid creation | Unplaced tasks stay visible. Moving a task to another day is already available. A separate inbox was not added. |
| Craft | Typography, editing, visual consistency | The planner keeps one sans-serif family, a masthead, and the same controls across Today, Week, Plan, History, and Settings. |
| Openweek | Weekly composition, direct manipulation | Week shows each day in time order with a compact ribbon. Dragging was not added. Move controls keep the scheduler in charge. |
| Life Console | Daily time budgets, automatic placement | Full day and Minimum day set the flexible load. Fixed commitments stay in place. |

## Recurring requests and complaints

Public discussions in productivity and Mac app communities keep returning to the same points: a day that looks planned but does not fit, calendar events that should stay fixed, local data that disappears after a browser reset, and mobile layouts that shrink a desktop timeline until it is hard to use. Life OS answers those with remaining-day placement, fixed commitments, backup export, and a mobile agenda plus a ribbon index.

## Libraries evaluated

| Library | License | Decision |
| --- | --- | --- |
| dnd-kit | MIT | Not added. Move, shorten, and place actions already work with keyboard and touch, and dragging would still have to obey the scheduler. |
| rrule | BSD-3-Clause | Not added. Repeats are weekday rules expanded by the local schedule module. Imported `RRULE` values are stored only as the dated occurrence in the file. |
| ical.js | MPL-2.0 | Not added. The local ICS reader already handles all-day dates, exclusive end dates, transparency, and timezone conversion for the supported subset. |
| chrono | MIT | Not added. Natural-language entry was deferred so remaining-day scheduling could ship first. |
| cmdk | MIT | Not added. The existing shortcuts and navigation cover the current actions. |
| Dexie | Apache-2.0 | Already used. IndexedDB keeps the same document as localStorage. |
| fast-check | MIT | Not added. Scheduler invariants are covered with deterministic tests. |
| web-vitals | Apache-2.0 | Not added to the app. Production measurements use a laboratory Lighthouse run. |
| Lighthouse CI | Apache-2.0 | Used for local audits. Not added as an app dependency. |
| Playwright | Apache-2.0 | Already used for Chromium, Firefox, and WebKit checks. |
| OpenSSF Scorecard | Apache-2.0 | Suitable for a public GitHub repository after publication. Not added to the app. |
| Changesets | MIT | Not added. This repository is one application, not a published package set. |

No new runtime dependency was installed for this release.
