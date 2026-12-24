# Database

The database is Supabase Postgres. Migrations live in `migrations/` and are
applied in order by filename.

Project: `decision-layer` (ref `xjcdbakydaywtgdteptc`), region `eu-west-1`.

## Apply the migrations

From the Supabase dashboard, open **SQL Editor** and run each file in order, or
use the CLI:

```bash
supabase link --project-ref xjcdbakydaywtgdteptc
supabase db push
```

## What the schema guarantees

- **Every table carries `company_id` and has row level security enabled.**
  Verified: 28 tables, 28 with RLS, 52 policies.
- **Roles live in `user_roles`**, never on the profile and never in the browser.
- **Permissions are checked in the database**, not only in the app. The helpers
  `current_company_id`, `has_role`, `is_admin`, `case_access`, `can_read_case`
  and `can_edit_case` are `security definer` with a fixed `search_path`.
- **Separation of duties is enforced by functions**, not by convention:
  `approve_action` refuses a proposer approving their own work, and
  `mark_received` refuses the person who approved the money from confirming it
  arrived.
- **The Decision Ledger is append only and hash linked.** Each row stores the
  previous row's hash and its own. `verify_ledger(case_id)` returns the first
  broken sequence, or nothing when the chain is intact. Updates and deletes
  raise an exception, and the audit trail does the same.
- **One trigger function per table.** Nothing is shared between tables with
  different columns.

## Keeping the project awake

A free Supabase project pauses after a week with no activity. Two things stop
that happening:

1. `db_heartbeat` records a check every day.
2. The `decision-layer-daily-heartbeat` cron job (migration 0007) runs at
   03:00 UTC and writes a row.

`database_health()` returns the last check, how many hours ago it ran, how many
checks have been recorded, and a plain-language verdict. A check older than 36
hours means the daily job has stopped.

## Test data

The database is empty apart from the keep-alive row. No sample cases are
written to it: sample data stays in the browser and is always labelled "Sample".

## What is still to be wired

The database is complete and tested. The browser app still runs on the
labelled sample data, so no real company records are written yet. The remaining
work is the store layer: reading and writing cases through Supabase with
`@supabase/supabase-js` (see `src/lib/supabase.ts`), replacing the sample store
one screen at a time. Signing in with Supabase Auth, the signup step that
creates a company and an Admin together, invitations, private file storage with
expiring links, and the daily backup job all belong to that step.
