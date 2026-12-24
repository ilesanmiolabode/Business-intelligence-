-- The rule is: the person who approved the money cannot also confirm it
-- arrived. The proposer may confirm receipt, exactly as the app allows.

create or replace function public.mark_received(p_action uuid, p_amount numeric, p_evidence text default '')
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_action actions;
begin
  select * into v_action from public.actions where id = p_action for update;
  if not found then
    raise exception 'That action was not found.';
  end if;
  if v_action.status <> 'approved'::action_status then
    raise exception 'Money can only be marked received after approval.';
  end if;
  if v_action.approved_by = auth.uid() then
    raise exception 'You cannot confirm receipt of money you approved yourself.';
  end if;
  if not public.can_edit_case(v_action.case_id) then
    raise exception 'You do not have permission to record receipts in this case.';
  end if;

  insert into public.receipts (company_id, action_id, received_by, amount, currency, evidence)
  values (v_action.company_id, v_action.id, auth.uid(), coalesce(p_amount, 0), v_action.currency, coalesce(p_evidence, ''));

  update public.actions
  set status = 'received'::action_status, received_by = auth.uid(), updated_at = now()
  where id = v_action.id;
end;
$$;
