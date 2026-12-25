-- propose_action returns the new action's id, not the whole row.
--
-- 0018 declared the return type as the actions table, so a caller that only
-- wants the id got a composite row back and had to cast it. Returning the id
-- is what the browser actually needs, and it does not hand back columns the
-- caller has no business reading.
--
-- PostgreSQL will not change a function's return type in place, so the
-- function is dropped and recreated. Nothing depends on it yet.

drop function public.propose_action(uuid, text, text, numeric, text, uuid);

create function public.propose_action(
  p_case uuid,
  p_title text,
  p_detail text default '',
  p_amount numeric default 0,
  p_currency text default 'NGN',
  p_finding uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_company uuid;
  v_action_id uuid;
begin
  if not public.can_edit_case(p_case) then
    raise exception 'You do not have permission to propose actions in this case.';
  end if;

  select company_id into v_company from public.cases where id = p_case;
  if v_company is null then
    raise exception 'That case was not found.';
  end if;

  if char_length(coalesce(trim(p_title), '')) = 0 then
    raise exception 'Give the action a title.';
  end if;

  insert into public.actions
    (company_id, case_id, finding_id, title, detail, amount, currency, status, proposed_by)
  values
    (v_company, p_case, p_finding, trim(p_title), coalesce(p_detail, ''),
     coalesce(p_amount, 0), coalesce(nullif(trim(p_currency), ''), 'NGN'),
     'proposed', auth.uid())
  returning id into v_action_id;

  return v_action_id;
end;
$$;

grant execute on function public.propose_action(uuid, text, text, numeric, text, uuid) to authenticated;
