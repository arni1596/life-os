# Release

Life OS publishes from the public `main` branch.

## Checks

A release candidate must pass:

```bash
npm test
npm run lint
npm run typecheck
npm run build
npx playwright test
```

The static export must serve `/` and `/demo/` over HTTPS. The service worker scope must stay on the published app path. The fictional demo must not change a saved personal schedule.

## Version

Update `package.json` and `CHANGELOG.md`, then tag the verified commit as `v1.0.0` or the next release version.

## Hosting

The production build is a static export. GitHub Pages publishes that export from `.github/workflows/pages.yml`. The project site is served under `/life-os/`, so the Pages build sets `LIFE_OS_BASE_PATH=/life-os`.

Cloudflare Pages can host the same `out/` directory. It is not required for this release.
