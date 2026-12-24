-- The Decision Ledger: append only, hash linked, one trigger per table.

create table ledger_entries (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  case_id uuid not null references cases (id) on delete cascade,
  sequence integer not null,
  action text not null,
  actor_id uuid references auth.users (id) on delete set null,
  payload jsonb not null default '{}'::jsonb,
  prev_hash text not null,
  hash text not null,
  created_at timestamptz not null default now(),
  unique (case_id, sequence)
);

create index ledger_entries_case_idx on ledger_entries (case_id, sequence);

-- Each table gets its own trigger function. Never share one across tables
-- with different columns.
create function public.ledger_entries_chain()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_prev text;
  v_seq integer;
begin
  perform pg_advisory_xact_lock(hashtext('ledger:' || new.case_id::text));

  select coalesce(max(sequence), 0) + 1 into v_seq
  from public.ledger_entries
  where case_id = new.case_id;

  select hash into v_prev
  from public.ledger_entries
  where case_id = new.case_id
  order by sequence desc
  limit 1;

  new.sequence := v_seq;
  new.prev_hash := coalesce(v_prev, repeat('0', 64));
  new.hash := encode(
    digest(new.prev_hash || E'\n' || new.payload::text, 'sha256'),
    'hex'
  );
  new.created_at := now();
  return new;
end;
$$;

create trigger ledger_entries_before_insert
  before insert on ledger_entries
  for each row execute function public.ledger_entries_chain();

create function public.ledger_entries_no_update()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  raise exception 'Ledger entries cannot be changed.';
end;
$$;

create trigger ledger_entries_no_update_trigger
  before update on ledger_entries
  for each row execute function public.ledger_entries_no_update();

create function public.ledger_entries_no_delete()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  raise exception 'Ledger entries cannot be deleted.';
end;
$$;

create trigger ledger_entries_no_delete_trigger
  before delete on ledger_entries
  for each row execute function public.ledger_entries_no_delete();

create function public.audit_events_no_update()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  raise exception 'Audit entries cannot be changed.';
end;
$$;

create trigger audit_events_no_update_trigger
  before update on audit_events
  for each row execute function public.audit_events_no_update();

create function public.audit_events_no_delete()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  raise exception 'Audit entries cannot be deleted.';
end;
$$;

create trigger audit_events_no_delete_trigger
  before delete on audit_events
  for each row execute function public.audit_events_no_delete();

-- Verify the whole chain for a case. Returns the first broken sequence.
create function public.verify_ledger(p_case uuid)
returns integer
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_row record;
  v_prev text := repeat('0', 64);
  v_expected text;
begin
  for v_row in
    select sequence, payload, prev_hash, hash
    from public.ledger_entries
    where case_id = p_case
    order by sequence
  loop
    if v_row.prev_hash <> v_prev then
      return v_row.sequence;
    end if;
    v_expected := encode(digest(v_row.prev_hash || E'\n' || v_row.payload::text, 'sha256'), 'hex');
    if v_row.hash <> v_expected then
      return v_row.sequence;
    end if;
    v_prev := v_row.hash;
  end loop;
  return null;
end;
$$;

alter table ledger_entries enable row level security;

create policy ledger_read on ledger_entries for select
  using (company_id = public.current_company_id() and public.can_read_case(case_id));
