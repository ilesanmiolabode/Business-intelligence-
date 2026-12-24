-- Per-case access and separation of duties, enforced in the database.

create function public.case_access(p_case uuid)
returns access_level
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((
    select cm.access
    from public.case_members cm
    where cm.case_id = p_case
      and cm.user_id = auth.uid()
    order by array_position(
      array['approve','edit','comment','view','none']::access_level[],
      cm.access
    )
    limit 1
  ), 'none'::access_level)
$$;

create function public.can_read_case(p_case uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_admin() or public.case_access(p_case) <> 'none'::access_level
$$;

create function public.can_edit_case(p_case uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_admin() or public.case_access(p_case) = any (array['edit','approve']::access_level[])
$$;

create function public.approve_action(p_action uuid, p_decision text, p_reason text default '')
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
  if v_action.proposed_by = auth.uid() then
    raise exception 'You cannot approve work you proposed yourself.';
  end if;
  if not public.can_edit_case(v_action.case_id) then
    raise exception 'You do not have permission to approve in this case.';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Unknown decision.';
  end if;

  insert into public.approvals (company_id, action_id, approver_id, decision, reason)
  values (v_action.company_id, v_action.id, auth.uid(), p_decision, coalesce(p_reason, ''));

  update public.actions
  set status = case when p_decision = 'approved' then 'approved'::action_status else 'rejected'::action_status end,
      approved_by = auth.uid(),
      updated_at = now()
  where id = v_action.id;
end;
$$;

create function public.mark_received(p_action uuid, p_amount numeric, p_evidence text default '')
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
