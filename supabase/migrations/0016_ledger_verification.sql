-- The Decision Ledger is verified by the database, not the browser.
--
-- Each entry's hash covers the hash of the entry before it plus the entry's
-- own payload, rendered by Postgres. The browser cannot reproduce that
-- rendering, so a browser-side check of a real ledger would report a broken
-- chain that is not broken - a false alarm about tampering.
--
-- verify_ledger() already recomputed the chain, but it was written before the
-- rest of the schema checked access, and it checked nothing: any signed-in
-- person could probe any case's ledger. It now refuses, the same way
-- record_ledger_entry() does.
--
-- ledger_check() is the verdict the interface shows: whether the chain holds,
-- how many entries were walked, and which entry first failed.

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
  if not public.can_read_case(p_case) then
    raise exception 'You do not have permission to check this ledger.';
  end if;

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

create function public.ledger_check(p_case uuid)
returns table (
  ok boolean,
  entries integer,
  broken_at integer,
  message text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_row record;
  v_prev text := repeat('0', 64);
  v_expected text;
  v_count integer := 0;
  v_broken integer := null;
begin
  if not public.can_read_case(p_case) then
    return query select false, 0, null::integer,
      'You do not have permission to check this ledger.'::text;
    return;
  end if;

  for v_row in
    select sequence, payload, prev_hash, hash
    from public.ledger_entries
    where case_id = p_case
    order by sequence
  loop
    v_count := v_count + 1;
    v_expected := encode(
      extensions.digest(convert_to(v_row.prev_hash || E'\n' || v_row.payload::text, 'UTF8'), 'sha256'),
      'hex'
    );

    -- Report the first entry that does not match. Later entries are still
    -- walked against the hash that is stored, so one break does not cascade
    -- into a false alarm about every entry after it.
    if v_broken is null and (v_row.prev_hash <> v_prev or v_row.hash <> v_expected) then
      v_broken := v_row.sequence;
    end if;

    v_prev := v_row.hash;
  end loop;

  if v_broken is not null then
    return query select false, v_count, v_broken,
      format('Entry %s does not match the record before it. The Decision Ledger may have been changed.', v_broken);
    return;
  end if;

  return query select true, v_count, null::integer,
    case when v_count = 0 then 'No decisions recorded yet.'
         else format('All %s entries match, in order.', v_count) end;
end;
$$;

grant execute on function public.ledger_check(uuid) to authenticated;
grant execute on function public.verify_ledger(uuid) to authenticated;
