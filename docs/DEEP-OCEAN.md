# Deep Ocean

Deep Ocean is the current visual direction. Earlier paper and serif studies are historical and are not the product interface.

## Sources

- Linear informed navigation density, quiet surfaces, and restrained actions.
- Things 3 informed task readability and completion controls.
- Openweek informed the week as one planning surface rather than seven cards.
- Radix Colors informed the split between canvas, navigation, surface, hover, border, text, and semantic color.
- Instrument Sans is the interface typeface. Geist Sans was compared once and not adopted.
- Life Console remains a scheduling reference. Its code was not copied.
- RFC 5545 is the calendar import reference.

## Library decisions

| Resource | Decision |
| --- | --- |
| dnd-kit | Not added. Move controls already change day, keep duration and category, and support undo. A drag layer would still have to call the scheduler and reject fixed commitments. |
| React Aria | Not added. Existing controls, dialogs, and keyboard shortcuts cover the current flows. |
| Sonner | Not added. The existing undo notice is enough. |
| vite-plugin-pwa | Not added. It targets Vite. The app keeps its manifest and service worker. |
| Playwright | Used for browser, accessibility, and visual checks. |
| Instrument Sans | Self-hosted variable font with the OFL notice. |

## Calendar support

Supported: date-valued all-day events, exclusive `DTEND`, multi-day all-day spans, timed events that cross midnight, `DURATION`, UTC timestamps, `TZID` conversion, `TRANSP:TRANSPARENT`, and duplicate detection by UID and date.

Not expanded: `RRULE`, `RDATE`, and `EXDATE`. A repeating file imports the occurrence named by `DTSTART`.

An opaque all-day event blocks the planning hours. A transparent all-day event stays on the schedule and does not reduce free time.
