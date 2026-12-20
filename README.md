# Life OS

## What it does

A local-first planner that places flexible work around fixed commitments and adapts to the time remaining today. Shows conflicts and offers a smaller minimum-day plan.

## Quickstart

```sh
npm ci
npm run dev
npm test && npm run lint && npm run typecheck && npm run build
```

## Architecture & trade-offs

`src/lib/schedule.ts` places tasks in free windows and derives the timeline and ribbon from the same schedule. IndexedDB and localStorage keep data in the browser, with export backups and offline reload. Imported recurrence rules are not expanded; transparent calendar events do not block time. Historical plans stay unchanged. [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [License](LICENSE).

## Live demo / proof

[Recorded demo](public/media/life-os-demo.mp4) · [Desktop screenshot](public/screenshots/today-desktop.png). Open `/demo` locally for a fictional schedule; install Playwright browsers and run `npm run test:e2e` for browser checks.
