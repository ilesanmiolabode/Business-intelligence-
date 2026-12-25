-- ============================================================================
-- Cross-company access tests
--
-- Company isolation is the product's most important promise: one company must
-- never see or change another company's work. This suite checks that promise
-- from the outside, the way an attacker would.
--
-- It covers two different layers, because they fail differently:
--
--   1. Row level security. The policies on every table.
--   2. The security definer functions. record_ledger_entry, approve_action and
--      mark_received bypass the policies by design, so they check access
--      themselves. A hole here is invisible to the policies and to the browser
--      tests, which is exactly how the cross-company hole in can_read_case()
--      and can_edit_case() survived until migration 0017.
--
-- Every check runs as a real signed-in person, by setting the role and the JWT
-- subject the way Supabase Auth does. A check that cannot fail is worthless, so
-- each refusal test asserts that an exception was actually raised, and each
-- row-count test asserts an exact number.
--
-- Run it with:
--
--   psql "$DATABASE_URL" -f supabase/tests/cross_company_access.sql
--
-- It creates its own fixtures with fixed ids, cleans up after itself, and is
-- safe to run again. It prints one row per check and a summary.
-- ============================================================================

-- ---------------------------------------------------------------- harness

drop table if exists public._test_results;
create table public._test_results (
  name text not null,
  ok boolean not null,
  detail text not null default ''
);

drop function if exists public._test_record(text, boolean, text);
create function public._test_record(p_name text, p_ok boolean, p_detail text default '')
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public._test_results (name, ok, detail) values (p_name, p_ok, coalesce(p_detail, ''));
end;
$$;

-- Runs p_sql as p_user, with row level security applied, and records whether
-- it was refused. Used for anything that must be denied.
drop function if exists public._expect_refused(text, uuid, text);
create function public._expect_refused(p_name text, p_user uuid, p_sql text)
returns void
language plpgsql
set search_path = public, pg_temp
as $$
begin
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_user::text, 'role', 'authenticated')::text,
    false
  );
  execute 'set role authenticated';
  begin
    execute p_sql;
    perform public._test_record(p_name, false, 'was allowed, but should have been refused');
  exception when others then
    perform public._test_record(p_name, true, 'refused: ' || sqlerrm);
  end;
  execute 'reset role';
end;
$$;

-- Runs p_sql as p_user and records whether it was allowed. Used for the
-- positive controls: without these, a suite that refuses everything passes.
drop function if exists public._expect_allowed(text, uuid, text);
create function public._expect_allowed(p_name text, p_user uuid, p_sql text)
returns void
language plpgsql
set search_path = public, pg_temp
as $$
begin
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_user::text, 'role', 'authenticated')::text,
    false
  );
  execute 'set role authenticated';
  begin
    execute p_sql;
    perform public._test_record(p_name, true, '');
  exception when others then
    perform public._test_record(p_name, false, 'refused, but should have been allowed: ' || sqlerrm);
  end;
  execute 'reset role';
end;
$$;

-- Runs a query as p_user that returns a boolean, and records whether it was
-- false. Used for the access helpers, which answer a question rather than
-- raising an error.
--
-- Do not test these with a trick like "select case when <permission> then 1/0
-- else null end" inside _expect_refused. PostgreSQL folds constant expressions
-- at plan time, so 1/0 is evaluated whether or not the CASE takes that branch:
-- the check raises either way and passes against the very bug it was written
-- to catch. A check that cannot fail is worthless.
drop function if exists public._expect_false(text, uuid, text);
create function public._expect_false(p_name text, p_user uuid, p_sql text)
returns void
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_value boolean;
begin
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_user::text, 'role', 'authenticated')::text,
    false
  );
  execute 'set role authenticated';
  begin
    execute p_sql into v_value;
    perform public._test_record(
      p_name, v_value is not true, format('returned %s, expected false', v_value)
    );
  exception when others then
    perform public._test_record(p_name, false, 'failed: ' || sqlerrm);
  end;
  execute 'reset role';
end;
$$;

-- Runs a count query as p_user and records whether it returned exactly
-- p_expected rows. This is how the policies themselves are checked.
drop function if exists public._expect_count(text, uuid, text, int);
create function public._expect_count(p_name text, p_user uuid, p_sql text, p_expected int)
returns void
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_actual int;
begin
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_user::text, 'role', 'authenticated')::text,
    false
  );
  execute 'set role authenticated';
  begin
    execute p_sql into v_actual;
    perform public._test_record(
      p_name, v_actual = p_expected, format('saw %s rows, expected %s', v_actual, p_expected)
    );
  exception when others then
    perform public._test_record(p_name, false, 'failed: ' || sqlerrm);
  end;
  execute 'reset role';
end;
$$;

-- ---------------------------------------------------------------- fixtures

-- Two companies. Company A has an admin, an analyst and an executive, plus a
-- case with a finding and an action the analyst proposed. Company B has only an
-- admin, and no relationship to A at all.
--
--   a...001  admin of A, owner of the case
--   a...002  analyst of A, edit access, proposed the action
--   a...003  executive of A, approve access, approved the action
--   b...001  admin of B
--
-- The separation of duties checks need the proposer and the approver to be
-- different people, which is why A has three.

do $fixtures$
declare
  v_company_a uuid;
  v_stray uuid;
  v_stray_company uuid;
begin
  -- Clean up from a previous run, if one failed part way through. Deleting a
  -- company cascades to its audit rows, which the append-only trigger blocks,
  -- so both triggers are disabled for the whole setup and put back at the end.
  alter table public.audit_events disable trigger audit_events_no_delete_trigger;
  alter table public.ledger_entries disable trigger ledger_entries_no_delete_trigger;

  delete from public.companies where id in (
    select company_id from public.profiles where id in (
      'a0000000-0000-0000-0000-000000000001',
      'a0000000-0000-0000-0000-000000000002',
      'a0000000-0000-0000-0000-000000000003',
      'b0000000-0000-0000-0000-000000000001'
    )
  );
  delete from auth.users where id in (
    'a0000000-0000-0000-0000-000000000001',
    'a0000000-0000-0000-0000-000000000002',
    'a0000000-0000-0000-0000-000000000003',
    'b0000000-0000-0000-0000-000000000001'
  );

  -- Signing up creates the company, the profile and the Admin role together.
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
  values
    ('a0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a-admin@test.invalid', crypt('x', gen_salt('bf')), now(), now()),
    ('a0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a-analyst@test.invalid', crypt('x', gen_salt('bf')), now(), now()),
    ('a0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a-exec@test.invalid', crypt('x', gen_salt('bf')), now(), now()),
    ('b0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b-admin@test.invalid', crypt('x', gen_salt('bf')), now(), now())
  on conflict (id) do nothing;

  select company_id into v_company_a from public.profiles where id = 'a0000000-0000-0000-0000-000000000001';

  -- Move A's other two people into A's company, and give them their real roles.
  -- Their own signup companies are then empty, so they are removed. The stray
  -- id has to be captured before the profile moves, or it is already gone.
  foreach v_stray in array array[
    'a0000000-0000-0000-0000-000000000002',
    'a0000000-0000-0000-0000-000000000003'
  ] loop
    select company_id into v_stray_company from public.profiles where id = v_stray;
    update public.profiles set company_id = v_company_a where id = v_stray;
    update public.user_roles set company_id = v_company_a where user_id = v_stray;
    if v_stray_company is distinct from v_company_a then
      delete from public.companies where id = v_stray_company;
    end if;
  end loop;

  alter table public.ledger_entries enable trigger ledger_entries_no_delete_trigger;
  alter table public.audit_events enable trigger audit_events_no_delete_trigger;

  update public.user_roles set role = 'analyst'
    where user_id = 'a0000000-0000-0000-0000-000000000002' and company_id = v_company_a;
  update public.user_roles set role = 'executive'
    where user_id = 'a0000000-0000-0000-0000-000000000003' and company_id = v_company_a;

  -- A case in A, with the three of them as members.
  insert into public.cases (id, company_id, name, summary, sector, currency, stage, owner_id)
  values ('c0000000-0000-0000-0000-000000000001', v_company_a,
          'Access Test Case', 'Fixture for the cross-company access tests.',
          'technology_services', 'NGN', 'findings', 'a0000000-0000-0000-0000-000000000001')
  on conflict (id) do nothing;

  insert into public.case_members (company_id, case_id, user_id, access)
  values
    (v_company_a, 'c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'approve'),
    (v_company_a, 'c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002', 'edit'),
    (v_company_a, 'c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000003', 'approve')
  on conflict (case_id, user_id) do nothing;

  -- A finding and an action the analyst proposed.
  insert into public.findings (id, company_id, case_id, title, rule_id, explanation, amount, currency, confidence, status)
  values ('d0000000-0000-0000-0000-000000000001', v_company_a, 'c0000000-0000-0000-0000-000000000001',
          'Work delivered and not invoiced', 'unbilled_work', 'Fixture finding.', 1000, 'NGN', 'high', 'open')
  on conflict (id) do nothing;

  insert into public.actions (id, company_id, case_id, finding_id, title, detail, amount, currency, status, proposed_by)
  values ('e0000000-0000-0000-0000-000000000001', v_company_a, 'c0000000-0000-0000-0000-000000000001',
          'd0000000-0000-0000-0000-000000000001', 'Raise an invoice', 'Fixture action.', 1000, 'NGN',
          'proposed', 'a0000000-0000-0000-0000-000000000002')
  on conflict (id) do nothing;

  -- A file and a row, so the data tables have something to leak.
  insert into public.data_files (id, company_id, case_id, name, kind, size_bytes, row_count, health, uploaded_by)
  values ('f0000000-0000-0000-0000-000000000001', v_company_a, 'c0000000-0000-0000-0000-000000000001',
          'fixture.csv', 'csv', 100, 1, 'healthy', 'a0000000-0000-0000-0000-000000000002')
  on conflict (id) do nothing;

  insert into public.data_rows (company_id, case_id, file_id, row_number, raw, values_parsed)
  values (v_company_a, 'c0000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001',
          1, '{}'::jsonb, '{"invoice":"INV-1"}'::jsonb)
  on conflict (file_id, row_number) do nothing;

  -- One ledger entry, written by A's admin.
  perform set_config('request.jwt.claims',
    '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}', false);
  perform public.record_ledger_entry('c0000000-0000-0000-0000-000000000001', 'Opened the case',
    '{"decision":"Opened the case","evidence":"","amounts":{"identified":0,"approved":0,"received":0},"outcome":"Case opened."}'::jsonb);

  -- A's executive approves the analyst's action, so the receipt checks have an
  -- approved action to work with.
  perform set_config('request.jwt.claims',
    '{"sub":"a0000000-0000-0000-0000-000000000003","role":"authenticated"}', false);
  perform public.approve_action('e0000000-0000-0000-0000-000000000001', 'approved', 'Checked the delivery note.');
end
$fixtures$;

-- ---------------------------------------------------------------- checks

-- 1. The access helpers, which every policy and every security definer
--    function depends on.
select public._expect_allowed(
  'A admin can read A case',
  'a0000000-0000-0000-0000-000000000001',
  'select public.can_read_case(''c0000000-0000-0000-0000-000000000001'')'
);
select public._expect_allowed(
  'A admin can edit A case',
  'a0000000-0000-0000-0000-000000000001',
  'select public.can_edit_case(''c0000000-0000-0000-0000-000000000001'')'
);
-- The regression that migration 0017 fixed: an admin of B used to be told they
-- could read and edit A's case, because is_admin() only means "an admin of my
-- own company".
select public._expect_false(
  'B admin cannot read A case',
  'b0000000-0000-0000-0000-000000000001',
  'select public.can_read_case(''c0000000-0000-0000-0000-000000000001'')'
);
select public._expect_false(
  'B admin cannot edit A case',
  'b0000000-0000-0000-0000-000000000001',
  'select public.can_edit_case(''c0000000-0000-0000-0000-000000000001'')'
);

-- 2. Row level security. B's admin must see nothing at all in A's company.
select public._expect_count('B admin sees no cases',
  'b0000000-0000-0000-0000-000000000001',
  'select count(*) from public.cases', 0);
select public._expect_count('B admin sees no findings',
  'b0000000-0000-0000-0000-000000000001',
  'select count(*) from public.findings', 0);
select public._expect_count('B admin sees no actions',
  'b0000000-0000-0000-0000-000000000001',
  'select count(*) from public.actions', 0);
select public._expect_count('B admin sees no ledger entries',
  'b0000000-0000-0000-0000-000000000001',
  'select count(*) from public.ledger_entries', 0);
select public._expect_count('B admin sees no data files',
  'b0000000-0000-0000-0000-000000000001',
  'select count(*) from public.data_files', 0);
select public._expect_count('B admin sees no data rows',
  'b0000000-0000-0000-0000-000000000001',
  'select count(*) from public.data_rows', 0);
-- Positive control: A's admin does see their own case.
select public._expect_count('A admin sees their own case',
  'a0000000-0000-0000-0000-000000000001',
  'select count(*) from public.cases where id = ''c0000000-0000-0000-0000-000000000001''', 1);

-- 3. The security definer functions. These bypass the policies, so they check
--    access themselves. This is where the hole was.
select public._expect_refused(
  'B admin cannot write to A ledger',
  'b0000000-0000-0000-0000-000000000001',
  'select public.record_ledger_entry(''c0000000-0000-0000-0000-000000000001'',
     ''Cross-company attempt'',
     ''{"decision":"attempt","evidence":"","amounts":{"identified":0,"approved":0,"received":0},"outcome":""}''::jsonb)'
);
select public._expect_refused(
  'B admin cannot approve A action',
  'b0000000-0000-0000-0000-000000000001',
  'select public.approve_action(''e0000000-0000-0000-0000-000000000001'', ''approved'', '''')'
);
select public._expect_refused(
  'B admin cannot mark A money received',
  'b0000000-0000-0000-0000-000000000001',
  'select public.mark_received(''e0000000-0000-0000-0000-000000000001'', 1, '''')'
);
select public._expect_refused(
  'B admin cannot check A ledger',
  'b0000000-0000-0000-0000-000000000001',
  'select public.verify_ledger(''c0000000-0000-0000-0000-000000000001'')'
);

-- 4. Legitimate access still works. Without these, a suite that refuses
--    everything would pass.
select public._expect_allowed(
  'A admin can write to A ledger',
  'a0000000-0000-0000-0000-000000000001',
  'select public.record_ledger_entry(''c0000000-0000-0000-0000-000000000001'',
     ''Recorded by A admin'',
     ''{"decision":"Recorded by A admin","evidence":"","amounts":{"identified":0,"approved":0,"received":0},"outcome":""}''::jsonb)'
);
select public._expect_allowed(
  'A admin can check A ledger',
  'a0000000-0000-0000-0000-000000000001',
  'select public.verify_ledger(''c0000000-0000-0000-0000-000000000001'')'
);
-- A's analyst has edit access, so they may record a decision too.
select public._expect_allowed(
  'A analyst can write to A ledger',
  'a0000000-0000-0000-0000-000000000002',
  'select public.record_ledger_entry(''c0000000-0000-0000-0000-000000000001'',
     ''Recorded by A analyst'',
     ''{"decision":"Recorded by A analyst","evidence":"","amounts":{"identified":0,"approved":0,"received":0},"outcome":""}''::jsonb)'
);

-- 5. Separation of duties, inside one company. The person who proposed the work
--    cannot approve it, and the person who approved it cannot confirm the money
--    arrived.
select public._expect_refused(
  'Proposer cannot approve own action',
  'a0000000-0000-0000-0000-000000000002',
  'select public.approve_action(''e0000000-0000-0000-0000-000000000001'', ''approved'', '''')'
);
select public._expect_refused(
  'Approver cannot confirm receipt',
  'a0000000-0000-0000-0000-000000000003',
  'select public.mark_received(''e0000000-0000-0000-0000-000000000001'', 600, ''Bank line 14'')'
);
-- Positive control: someone who is neither the proposer nor the approver may.
select public._expect_allowed(
  'A third person can confirm receipt',
  'a0000000-0000-0000-0000-000000000001',
  'select public.mark_received(''e0000000-0000-0000-0000-000000000001'', 600, ''Bank line 14'')'
);

-- 6. The ledger chain. A tampered entry must be caught, and only that entry.
do $chain$
declare
  v_before record;
  v_after record;
begin
  -- ledger_check asks who is asking, so the check has to run as someone who may
  -- read the case. As a superuser with no identity it would refuse, and the
  -- test would be measuring the refusal rather than the chain.
  perform set_config('request.jwt.claims',
    '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}', false);

  select * into v_before from public.ledger_check('c0000000-0000-0000-0000-000000000001');
  perform public._test_record('Ledger chain intact before tampering', v_before.ok,
    format('%s entries, broken at %s', v_before.entries, v_before.broken_at));

  -- Change what an entry says without touching its hash.
  alter table public.ledger_entries disable trigger ledger_entries_no_update_trigger;
  update public.ledger_entries
    set payload = payload || '{"outcome":"tampered"}'::jsonb
    where case_id = 'c0000000-0000-0000-0000-000000000001' and sequence = 1;
  alter table public.ledger_entries enable trigger ledger_entries_no_update_trigger;

  select * into v_after from public.ledger_check('c0000000-0000-0000-0000-000000000001');
  perform public._test_record(
    'Tampered entry is detected',
    (not v_after.ok) and v_after.broken_at = 1,
    format('ok=%s, broken at %s', v_after.ok, v_after.broken_at)
  );
end
$chain$;

-- ---------------------------------------------------------------- cleanup

-- Remove the fixtures. Deleting a company cascades to everything under it, but
-- the append-only triggers block that cascade, so they are disabled for the
-- delete and put straight back.
alter table public.audit_events disable trigger audit_events_no_delete_trigger;
alter table public.ledger_entries disable trigger ledger_entries_no_delete_trigger;

delete from public.companies where id in (
  select company_id from public.profiles where id in (
    'a0000000-0000-0000-0000-000000000001',
    'a0000000-0000-0000-0000-000000000002',
    'a0000000-0000-0000-0000-000000000003',
    'b0000000-0000-0000-0000-000000000001'
  )
);

alter table public.ledger_entries enable trigger ledger_entries_no_delete_trigger;
alter table public.audit_events enable trigger audit_events_no_delete_trigger;

delete from auth.users where id in (
  'a0000000-0000-0000-0000-000000000001',
  'a0000000-0000-0000-0000-000000000002',
  'a0000000-0000-0000-0000-000000000003',
  'b0000000-0000-0000-0000-000000000001'
);

drop function if exists public._expect_refused(text, uuid, text);
drop function if exists public._expect_allowed(text, uuid, text);
drop function if exists public._expect_false(text, uuid, text);
drop function if exists public._expect_count(text, uuid, text, int);
drop function if exists public._test_record(text, boolean, text);

-- ---------------------------------------------------------------- results
--
-- Printed last so a tool that shows only the final statement still reports the
-- outcome. `_test_results` is left in place and emptied by the next run.

select
  case when ok then 'PASS' else 'FAIL' end as result,
  name,
  detail
from public._test_results
order by ok, name;

select
  count(*) as total,
  count(*) filter (where ok) as passed,
  count(*) filter (where not ok) as failed,
  case when count(*) filter (where not ok) = 0
       then 'ALL CHECKS PASSED'
       else 'FAILURES - DO NOT SHIP' end as verdict
from public._test_results;
