-- pgcrypto lives in the extensions schema on this project, so call its
-- functions by name rather than relying on the search path.

create or replace function public.ledger_entries_chain()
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
    extensions.digest(convert_to(new.prev_hash || E'\n' || new.payload::text, 'UTF8'), 'sha256'),
    'hex'
  );
  new.created_at := now();
  return new;
end;
$$;

create or replace function public.verify_ledger(p_case uuid)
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
    v_expected := encode(
      extensions.digest(convert_to(v_row.prev_hash || E'\n' || v_row.payload::text, 'UTF8'), 'sha256'),
      'hex'
    );
    if v_row.hash <> v_expected then
      return v_row.sequence;
    end if;
    v_prev := v_row.hash;
  end loop;
  return null;
end;
$$;
