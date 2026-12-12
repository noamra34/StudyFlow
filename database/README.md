# StudyFlow demo catalog

This sample catalog is not an official HIT catalog.

Use Node.js 24.18.0 from the project configuration. In `database/`, run
`npm ci`. Set `DATABASE_URL` in the ignored `.env` for the intended development
database with the Sprint 1 schema already applied. The role needs read and
insert access to the catalog tables under RLS. Keep `prod-ca-2021.crt` in place.

Run `npm run test:connection` to check the tables. When ready to write to
that database, run `npm run seed`.

The seed adds missing rows in one transaction. A demo code already used
with a different title aborts the transaction. Existing rows are never updated
or deleted. Starting empty, expect 2 degrees, 7 study years, 9 courses and
10 assignments. Linear Algebra shares DEMO-102. Study materials are untouched.
