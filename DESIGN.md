# Design

Life OS is a black and warm off-white day planner. The day ribbon is the main picture of the schedule. Fixed commitments are solid blocks, flexible tasks are outlined blocks, and free windows are dashed gaps. A salmon mark is reserved for conflicts and the current time.

## Type

Instrument Sans is self-hosted from `src/fonts/instrument/InstrumentSans-Variable.ttf`. The SIL Open Font License notice is in `public/licenses/InstrumentSans-OFL.txt`.

- Wordmark: 22px / 650
- Day number: 84px / 620 on desktop, 56px on smaller screens
- Page heading: 42px / 620
- Section heading: 17px / 600
- Task title: 15px / 450–500
- Navigation: 14px / 500
- Supporting text: 13px / 400
- Times and durations: tabular figures

## Color

| Token | Value | Use |
| --- | --- | --- |
| Canvas | `#111111` | App ground |
| Surface | `#1A1A1A` | Dialogs and menus |
| Hover | `#242424` | Hover |
| Border | `#3A3A3A` | Rules and control edges |
| Primary text | `#F3F1EC` | Titles and task names |
| Secondary text | `#B7B3AB` | Supporting copy |
| Conflict and now | `#F0A39A` | Overlaps, capacity warnings, and the current-time mark |

Category is named in text. Fixed, Flexible, and Free are also named, and the ribbon repeats that distinction with fill, outline, and a dashed gap.

## Day ribbon

The ribbon spans the planning hours from Settings. It is drawn from the same schedule the timeline uses. On today, the elapsed part of the day is shaded and unfinished flexible tasks are placed only in the remaining windows. Selecting a segment names the item and its time, and marks the matching row in the schedule. Lengthening a task can move a later flexible task; the status line names that task and its new start. If the change would leave a task unplaced, Life OS asks before applying it. Switching to Minimum day names the tasks that remain.

Arrow keys move the ribbon selection when the ribbon has focus. Elsewhere, the arrow keys still change the day.

## Motion

Ribbon segments move when the schedule changes. The movement is a short CSS transition. Reduced-motion preferences collapse that transition.

## Navigation

Desktop uses a masthead. Smaller screens use a bottom bar. Today keeps the schedule and the flexible plan side by side on a wide screen, and stacks them below 980px.
