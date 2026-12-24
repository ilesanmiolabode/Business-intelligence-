-- Ledger entries are appended through this function, never written directly.
-- It checks that the caller may work on the case, then lets the trigger
-- assign the sequence, the previous hash and the new hash.

create function public.record_ledger_entry(p_case uuid, p_action text, p_payload jsonb default '{}'::jsonb)
returns ledger_entries
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_company uuid;
  v_entry ledger_entries;
begin
  if not public.can_edit_case(p_case) then
    raise exception 'You do not have permission to record decisions in this case.';
  end if;

  select company_id into v_company from public.cases where id = p_case;
  if v_company is null then
    raise exception 'That case was not found.';
  end if;

  insert into public.ledger_entries (company_id, case_id, action, actor_id, payload)
  values (v_company, p_case, p_action, auth.uid(), coalesce(p_payload, '{}'::jsonb))
  returning * into v_entry;

  return v_entry;
end;
$$;
