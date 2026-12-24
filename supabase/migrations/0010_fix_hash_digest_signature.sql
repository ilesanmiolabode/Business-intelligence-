-- pgcrypto has two digest() overloads, so name the algorithm as text
-- explicitly instead of letting PostgreSQL guess.
-- (Superseded by 0011, 0012 and 0013, which fix the remaining two problems.)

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
    digest(new.prev_hash || E'\n' || new.payload::text, 'sha256'::text),
    'hex'
  );
  new.created_at := now();
  return new;
end;
$$;
