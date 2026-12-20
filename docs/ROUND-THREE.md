# Round three

The second-round planner worked, but it still read as a dark dashboard. This round kept the scheduling engine and changed the visual system.

## Directions compared

Each concept used the fictional demo schedule for Sunday, 20 December 2026.

| Direction | Type | What the screenshots showed |
| --- | --- | --- |
| Editorial | Newsreader and Source Sans 3 | Strongest date hierarchy. Open rules. Week reads as a set of columns rather than cards. |
| Swiss | IBM Plex Sans | Clearest times. Week is orderly. Large times wrap on a phone, and the red conflict text dominates the page. |
| Stationery | Libre Baskerville and Source Sans 3 | Calm and readable. The white panels start to look like cards again, and the date is quieter than the editorial setting. |

The editorial direction was selected for that round. A warm cream ground was tried and then replaced with a cool paper `#f3f4f2`, because the cream read as a default surface rather than a deliberate one. Deep Ocean later replaced that paper direction. See `docs/DEEP-OCEAN.md`.

## Libraries

No competitor code was copied. Life Console is AGPL-3.0 and already offers a daily time budget and automatic placement. OpenTodo is AGPL-3.0. Openweek and DayChart have no license. ChronOs and Planly are MIT. dnd-kit is MIT and was not added: the schedule is now a list, and moving a task still uses the existing buttons and keyboard controls.

## Remaining weaknesses

- Plan is still a form. Weekday buttons are heavier than the rest of the page.
- There is no drag-to-reschedule.
- Repeats are weekday rules. All-day calendar imports occupy 7:00 AM to 10:00 PM.
- Browser storage does not sync and can be cleared.
- The demo follows the date passed into the concept pages, and the app itself follows the browser's local date.
