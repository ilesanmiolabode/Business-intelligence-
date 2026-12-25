-- Writing actions and moving a case along.
--
-- record_ledger_entry, approve_action and mark_received already take the case
-- from the caller and work out the company themselves, so the browser never
-- sends a company id it could get wrong. propose_action and set_case_stage now
-- work the same way.
--
-- propose_action inserts an action only for someone who may edit the case, and
-- always records the proposer as the signed-in person, so a person cannot
-- propose work in someone else's name.
--
-- set_case_stage moves a case and writes the history row in one step, so a
-- stage change can never happen without a record of it.

create function public.propose_action(
  p_case uuid,
  p_title text,
  p_detail text default '',
  p_amount numeric default 0,
  p_currency text default 'NGN',
  p_finding uuid default null
)
returns actions
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_company uuid;
  v_action actions;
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
  returning * into v_action;

  return v_action;
end;
$$;

create function public.set_case_stage(p_case uuid, p_stage case_stage, p_reason text default '')
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_company uuid;
  v_from case_stage;
begin
  if not public.can_edit_case(p_case) then
    raise exception 'You do not have permission to change the stage of this case.';
  end if;

  select company_id, stage into v_company, v_from
  from public.cases where id = p_case for update;

  if v_company is null then
    raise exception 'That case was not found.';
  end if;

  update public.cases set stage = p_stage, updated_at = now() where id = p_case;

  insert into public.case_stages_history (company_id, case_id, from_stage, to_stage, reason, changed_by)
  values (v_company, p_case, v_from, p_stage, coalesce(p_reason, ''), auth.uid());
end;
$$;

grant execute on function public.propose_action(uuid, text, text, numeric, text, uuid) to authenticated;
grant execute on function public.set_case_stage(uuid, case_stage, text) to authenticated;
