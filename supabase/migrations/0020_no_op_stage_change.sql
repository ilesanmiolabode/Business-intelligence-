-- Moving a case to the stage it is already in is not a change.
--
-- set_case_stage wrote a history row every time it ran, so confirming the stage
-- a case was already in produced "approval -> approval" rows. The history is
-- meant to record how a case moved; rows like that make it harder to read and
-- look like a mistake to anyone auditing the case.

create or replace function public.set_case_stage(p_case uuid, p_stage case_stage, p_reason text default '')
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

  if v_from = p_stage then
    return;
  end if;

  update public.cases set stage = p_stage, updated_at = now() where id = p_case;

  insert into public.case_stages_history (company_id, case_id, from_stage, to_stage, reason, changed_by)
  values (v_company, p_case, v_from, p_stage, coalesce(p_reason, ''), auth.uid());
end;
$$;

grant execute on function public.set_case_stage(uuid, case_stage, text) to authenticated;
