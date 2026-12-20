# Security

Life OS stores the schedule in this browser. It does not use an account, a server database, or cloud sync.

## Reporting

If you find a security problem, open a private report with the repository owner. Include the page, the browser, and the steps that reproduce it. Do not include a real personal schedule in the report.

## Scope

- Backup files are read in the browser. A file that is not a Life OS backup is rejected.
- The fictional `/demo` route does not write to local storage or IndexedDB.
- The service worker caches the app shell for offline reload. It does not upload schedule data.
