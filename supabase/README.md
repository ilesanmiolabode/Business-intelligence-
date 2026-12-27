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
  broken sequence, or nothing when the chain is intact, and `ledger_check(case_id)`
  returns the same verdict with a count and a plain sentence for the interface.
  Both refuse a caller who may not read the case. Updates and deletes raise an
  exception, and the audit trail does the same.
- **One trigger function per table.** Nothing is shared between tables with
  different columns.

## Tests

`tests/cross_company_access.sql` checks the promise the whole product rests on:
one company must never see or change another company's work.

```bash
psql "$DATABASE_URL" -f supabase/tests/cross_company_access.sql
```

It runs 23 checks, each as a real signed-in person with row level security
applied, and prints PASS or FAIL per check plus a summary. It creates its own
fixtures with fixed ids, cleans up after itself, and is safe to run again.

It covers two layers, because they fail differently:

1. **Row level security** — the policies on every table. An admin of company B
   must see zero rows in company A's cases, findings, actions, ledger, files and
   rows.
2. **The `security definer` functions** — `record_ledger_entry`, `approve_action`
   and `mark_received` bypass the policies by design, so they check access
   themselves. A hole here is invisible to the policies and to the browser tests.

The second layer is not theoretical. `can_read_case()` and `can_edit_case()`
used to ask "is this person an admin?", where `is_admin()` means "an admin of
that person's own company" — so any company's admin could read and edit every
other company's cases through those functions. The policies masked it, because
each one also requires `company_id = current_company_id()`. Migration 0017
fixed it, and these checks are the guard against it coming back.

The suite also covers separation of duties (a proposer cannot approve their own
work; an approver cannot confirm the money arrived) and the ledger chain (a
tampered entry is detected, and only that entry is flagged).

Two things worth knowing if you edit it:

- **A check that cannot fail is worthless.** Do not test a permission with
  `select case when <permission> then 1/0 else null end` inside a "must be
  refused" helper. PostgreSQL folds constant expressions at plan time, so `1/0`
  is evaluated whether or not the `CASE` takes that branch: the check raises
  either way and passes against the very bug it was written to catch. Use
  `_expect_false`, which asserts the returned boolean.
- **Positive controls matter.** The suite asserts that legitimate access still
  works, not only that illegitimate access is refused. Without those, a suite
  that refuses everything would pass.

## Writing actions and moving a case

Four functions take a case or action id and work out the company themselves, so
the browser never sends a company id it could get wrong:

| Function | What it writes |
| --- | --- |
| `propose_action(case, title, detail, amount, currency, finding)` | an `actions` row, `proposed_by` = the signed-in person |
| `approve_action(action, decision, reason)` | an `approvals` row and the action's new status |
| `mark_received(action, amount, evidence)` | a `receipts` row and the action's new status |
| `set_case_stage(case, stage, reason)` | the case's stage and a `case_stages_history` row |

Each refuses when the caller may not edit the case, and each refuses the
separation-of-duties case that matters: a proposer cannot approve their own
work, and an approver cannot confirm the money arrived.

`propose_action` returns the new action's id (migration 0019), not the whole
row, so a caller cannot read columns it has no business seeing.

`set_case_stage` writes nothing when the case is already in the stage asked for
(migration 0020). Otherwise the history fills with `approval -> approval` rows
that look like a mistake to anyone auditing the case.

## Uploading a file

`save_uploaded_file` writes a `data_files` row, every `data_rows` row and every
`data_cleaning_log` row in one call, so a half-saved upload cannot happen.
`undo_cleaning_change` marks a change undone rather than deleting it.

Each row carries both the values as they arrived (`raw`) and the values after
cleaning (`values_parsed`), so a cleaned figure can still be traced back to the
spreadsheet.

The `health` column is a coarse flag: `healthy` or `needs_review`. The detailed
health figures are worked out from the rows and the cleaning log when the case is
read, so they cannot drift out of step with the data.

## Keeping the original file

The rows read out of a spreadsheet are not the spreadsheet. The original bytes go
to a private `case-files` bucket, and `data_files.storage_path` records where, so
the file a person uploaded can be downloaded again after a refresh, after
signing out, and months later.

The order matters: the bytes are uploaded first, and the rows are saved only
afterwards. If the file cannot be stored, nothing is saved. A file record
pointing at bytes that were never written would be worse than no record.

### Why not Google Drive

Pushing files to a person's Google Drive would have been the obvious way to "not
lose the file". It was rejected, for reasons that matter in a business
investigation:

- It needs OAuth consent and then a long-lived refresh token — a credential to
  somebody's whole Drive, not just to one file. That is another secret to
  protect, rotate and revoke.
- Files would land in a person's personal Drive, outside the company's control.
  When that person leaves, the evidence leaves with them.
- Access would be decided by Drive's sharing rules rather than by the company
  isolation every other table here already enforces. Two systems deciding who
  may see what is how access leaks.

Supabase Storage is already in the project: the same signed-in session decides
who may touch a file, through the same company-scoped helpers the database tables
use.

### How a path decides who may read it

Every object lives at `case_id / file_uuid`.

The first folder is the case. The policies read it with
`public.case_of_storage_path()` and ask `can_read_case()` or `can_edit_case()` —
the same helpers the row level security policies on `data_files` already use. So
a file is readable by exactly the people who can read the case, and writable by
exactly the people who can edit it. One rule, in one place, for both the rows and
the original.

A malformed path has no case in it, so the helper answers null and both helpers
answer false. Anything that does not fit the shape is refused rather than
guessed at.

`save_uploaded_file` also refuses a `storage_path` that does not sit under the
case the file is being saved into, so a caller cannot record a file in one case
while pointing its download at another case's object.

Downloads are signed links that last five minutes. The bucket is private, so
nothing is published to the internet.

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

Supabase Auth is live, and the browser now reads and writes real company records
through `src/lib/data.ts`: the case list, one case's workspace (findings,
actions, receipts, files, rows, cleaning changes, comments), and the Decision
Ledger. Sample mode is untouched and still labelled "Sample", so the product can
be walked without an account.

Still to wire:

- The daily backup job. Originals are kept, but nothing copies them off the
  project yet, so a project-level loss would take them with it.
- Case activity. There is no case-activity table: `audit_events` records company
  and invitation events only, so the Activity tab has no real source yet.

The browser never filters by company. Row level security does that, and the
tests above are what keep it honest.
