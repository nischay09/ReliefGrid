# Test plan
Automated: run npm test. Tests exercise seed counts, all 20 queries, nonnegative stock, foreign keys, partial allocation, unique replay rejection, empty-stock rollback, donation verification and exact movement ledger reconciliation.
Manual: log in with each role; exercise master-data CRUD, review/approve a new request, allocate/dispatch/deliver, create and verify a donation, transfer stock, assign a volunteer and update task, search/sort/page records, toggle color theme, inspect map and SQL explorer. Confirm roles cannot access other users' data or admin endpoints.
Concurrency test: with a fresh approved request, open two PostgreSQL sessions; BEGIN and CALL allocate_resources(request, warehouse, unique-key-1, actor); in session 2 CALL for the same request and another key; commit session 1. Session 2 should re-evaluate remaining demand and fail if no outstanding demand/stock, or allocate only the remaining amount. Inspect request_fulfillment and inventory_transactions. Never run against a real operation database.

## Verified in the build environment
- Prisma schema validated and client generated.
- PostgreSQL 17: the initial Prisma migration applied and the sample dataset seeded successfully.
- PGlite PostgreSQL engine: all six automated tests passed, including all 20 SQL reports.
- Next.js production build passed TypeScript checking.
- Real PostgreSQL / HTTP smoke script passed five role logins, live dashboard, all 20 explorer queries, filter, authorization and row scope, citizen request submission, coordinator review and approval, allocation with duplicate rejection, dispatch and delivery.
- To repeat HTTP checks: start the app on a disposable seeded database and run `node scripts/smoke.mjs`. The script intentionally creates new test records.
- Manual visual/browser testing, map tile availability, and simultaneous multi-session concurrency were not independently verified in this environment.
