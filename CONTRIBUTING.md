# Contributing

Life OS is a local-first day planner. Keep changes small, working, and easy to review.

## Setup

```bash
npm install
npm run dev
```

## Checks

```bash
npm test
npm run lint
npm run typecheck
npm run build
npx playwright test
```

## Guidelines

- Keep labels plain: Today, Week, Plan, History, Settings.
- Do not add fake integrations, decorative analytics, or controls that do nothing.
- Store dates as local `YYYY-MM-DD` keys. Do not use UTC ISO dates for calendar days.
- Prefer existing libraries for dialogs, dates, and form controls.
- Add or update tests when schedule, conflict, or export behavior changes.
