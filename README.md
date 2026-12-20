# ReliefGrid — Disaster Relief & Resource Distribution Management System
A college-level PostgreSQL DBMS project built with Next.js App Router, TypeScript, Tailwind CSS, Prisma, JWT/bcrypt, Zod, Recharts, Leaflet/OpenStreetMap and Lucide. It is a working local project, not a hosted emergency service.

## Run locally on Windows, Linux or macOS
Install Node.js 22+ (LTS recommended), npm, and PostgreSQL 16+ (or Docker Desktop). Extract the ZIP, then open a terminal inside drrdms.

1. Install dependencies:
   ```bash
   npm ci
   ```
2. Copy .env.example to .env (Windows PowerShell: `Copy-Item .env.example .env`; Linux/macOS: `cp .env.example .env`). Set AUTH_SECRET to a unique, random value at least 32 characters long (e.g. `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).
3. Start PostgreSQL: `docker compose up -d`. Wait until healthy using `docker compose ps`. Alternatively create a database named relief and a PostgreSQL user yourself and update DATABASE_URL. If your PostgreSQL port is already used, adjust the Docker port mapping and DATABASE_URL.
4. Apply schema, views, procedures, triggers and seed in a fresh database: `npm run db:setup`. The seed command refuses to run twice.
5. Start: `npm run dev`, then visit http://localhost:3000.
6. Production build: `npm run build`, then `npm start`.
7. Tests: `npm test` (temporary in-memory PostgreSQL via PGlite, no running database required).

To reset a **disposable demo** database: `docker compose down -v` permanently deletes its volume and data. Restart and rerun db:setup. Never do this with real records.

## Demo logins
All use password **ReliefDemo123!** and are fictional.

| Role | Email |
|---|---|
| Administrator | admin@example.test |
| Relief Coordinator | coordinator@example.test |
| NGO Representative | ngo@example.test |
| Volunteer | volunteer@example.test |
| Affected Citizen | citizen@example.test |

The login page includes role shortcuts. Do not use shared demo credentials or the provided Docker password for a live deployment.

## Viva demonstration (recommended order)
1. Sign in as admin and inspect the ER diagram and column constraints in Database Explorer. Explain 1NF, 2NF, 3NF using docs/NORMALIZATION.md.
2. Run SQL query 03 for low stock and query 04 for overcrowded camps. Show INNER, LEFT, RIGHT and FULL JOIN with queries 06, 07, 10, 14. Show aggregates, HAVING, subqueries, rank, views and query runtime.
3. In Resource Requests, create a request with area ID 1 and disaster ID 1. Add resource ID 1 with a quantity larger than available warehouse stock. Select Under Review, then Approved. Allocate warehouse ID 1. Show distribution items, reduced stock, and inventory history; attempt another allocation if stock is exhausted to show rollback.
4. Dispatch the allocation with a transport description and confirm delivery; examine the request status and delivered quantities. Stock-in more supply and allocate the remainder if necessary.
5. Create a material donation, verify it once, then inspect the ledger. Verify again via API to demonstrate refusal.
6. Sign in as citizen; only your requests and associated distributions are visible. Try the administrator explorer endpoint to show it rejects access. Sign in as volunteer and update own assignment.
7. Execute sql/ddl_dml_demo.sql in psql or pgAdmin for CREATE, ALTER, INSERT, UPDATE, DELETE, DROP (temporary sandbox table).

## Project structure
- app/: dashboard, login, API handlers
- components/: charts, map, records, database explorer, reusable UI
- lib/: Prisma client, JWT authentication, authorization and schema metadata
- prisma/: full relational model and initial migration
- sql/: canonical SQL, seed, 20 reports, views, triggers, procedures, DDL/DML and role grant exercises
- docs/: ERD, DFD, normalization, API, test report
- tests/: SQL invariants and rollback tests
- compose.yaml: local PostgreSQL service

## Implementation notes
The SQL files are canonical because Prisma cannot express every CHECK, stored procedure, or trigger. The initial migration concatenates schema.sql, triggers.sql, procedures.sql, and views.sql. Do not use prisma db push as a substitute. Prisma uses parameterized raw SQL for business workflows and the DBMS lab; dynamic SQL identifiers are allowlisted by table metadata. The provided reusable UI is ShadCN-style Tailwind implementation rather than generated ShadCN primitives.

The demo is a classroom project, not production-hardened: no external identity provider, password-reset email, MFA, rate limiting, background notifications, or fine-grained inventory lots. Low stock is visible in reports rather than push notifications. Maps need internet access for OpenStreetMap tiles. Account creation, editing and password replacement are supported; account deactivation must be handled by a DB administrator. See normalization notes for allocation and delivery assumptions. Optional sql/access_control.sql demonstrates separate PostgreSQL roles; the normal local setup runs under the database owner and enforces application role scope in the backend. Use a separate least-privilege login and set COOKIE_SECURE=true behind HTTPS for deployment.

## Data integrity and privacy
All seed records are fictional Indian disaster scenarios, not live incident reports. No phone numbers, identity documents, or real beneficiary information are stored. Password hashes are generated by seed.mjs; the raw seed.sql includes a bcrypt hash for the fictional shared demonstration password. Run the script for a freshly salted hash.
