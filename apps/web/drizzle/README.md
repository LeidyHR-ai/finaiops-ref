# Database Migrations

Drizzle generates migrations into this directory. The schema lives in `src/lib/postgres/schema/`.

## Commands

- `pnpm db:generate` — generate a new migration from schema changes
- `pnpm db:migrate` — apply pending migrations (production / CI)
- `pnpm db:push` — sync schema directly without migration files (dev only)
- `pnpm db:studio` — open Drizzle Studio in the browser

## Postgres extensions required

The schema uses `uuid_generate_v7()` for sortable UUIDs (better btree perf than v4).

The first migration tries to create the `pg_uuidv7` extension. If your Azure Postgres Flexible Server doesn't have `pg_uuidv7` enabled (it requires being on the allowlist), swap to UUID v4:

1. Edit `drizzle/0000_*.sql`: replace `CREATE EXTENSION IF NOT EXISTS "pg_uuidv7";` with `CREATE EXTENSION IF NOT EXISTS "uuid-ossp";`
2. Edit every `src/lib/postgres/schema/*.ts`: replace `uuid_generate_v7()` with `uuid_generate_v4()`
3. Re-run `pnpm db:generate` and verify the SQL.

## Local development

Use a Docker Postgres for local dev:

```bash
docker run -d --name finaiops-pg \
  -e POSTGRES_PASSWORD=devpassword \
  -e POSTGRES_DB=finaiops_dev \
  -p 5432:5432 postgres:16

DATABASE_URL='postgres://postgres:devpassword@localhost:5432/finaiops_dev' pnpm db:push
```

For tests, `testcontainers` spins up an ephemeral Postgres per integration test suite.
