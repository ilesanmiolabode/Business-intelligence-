-- 0025: the audit trail records what happened.
--
-- Before this, `audit_events` was written by nobody. The table existed, RLS
-- protected it, and /admin/audit displayed it — but across the whole life of the
-- project it held five rows, all `company.created`. No policy allowed an INSERT,
-- no function wrote a row, and the application wrote none. The screen was
-- rendering an in-browser demo array, and the end-to-end test passed by
-- asserting against that same array rather than against the database.
--
-- An audit trail that records nothing is worse than having none, because it
-- looks like one. Approvals, receipts and stage changes are precisely the events
-- that have to be attributable after the fact: who authorised the spend, who
-- confirmed the money arrived, who moved the case to closed.
--
-- Every row is written inside the same transaction as the action it records, so
-- the action and its record commit or fail together. There is no path where the
-- action happens and the record is silently skipped.
--
-- `record_export` is the one event that has to start in the browser, because
-- taking a report out of the system is a browser action. It derives the company
-- from the case and refuses a case the caller cannot read, so a caller cannot
-- write an entry into another company's trail.

-- ---------------------------------------------------------------- approvals

create or replace function public.approve_action(p_action uuid, p_decision text, p_reason text default '')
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

  insert into public.audit_events (company_id, actor_id, action, entity, entity_id, detail)
  values (v_action.company_id, auth.uid(), 'action.' || p_decision, 'action', v_action.id::text,
          jsonb_build_object('case_id', v_action.case_id, 'title', v_action.title,
                             'amount', v_action.amount, 'currency', v_action.currency,
                             'reason', coalesce(p_reason, '')));
end;
$$;

-- ---------------------------------------------------------------- receipts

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

  insert into public.audit_events (company_id, actor_id, action, entity, entity_id, detail)
  values (v_action.company_id, auth.uid(), 'action.received', 'action', v_action.id::text,
          jsonb_build_object('case_id', v_action.case_id, 'title', v_action.title,
                             'amount', coalesce(p_amount, 0), 'currency', v_action.currency,
                             'evidence', coalesce(p_evidence, '')));
end;
$$;

-- ------------------------------------------------------------ case stages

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

  insert into public.audit_events (company_id, actor_id, action, entity, entity_id, detail)
  values (v_company, auth.uid(), 'case.stage_changed', 'case', p_case::text,
          jsonb_build_object('from', v_from, 'to', p_stage, 'reason', coalesce(p_reason, '')));
end;
$$;

-- ---------------------------------------------------------------- exports

create or replace function public.record_export(p_case uuid, p_kind text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_company uuid;
begin
  if p_kind not in ('csv', 'print') then
    raise exception 'Unknown export kind.';
  end if;

  select company_id into v_company from public.cases where id = p_case;
  if v_company is null then
    raise exception 'That case was not found.';
  end if;
  if not public.can_read_case(p_case) then
    raise exception 'You do not have permission to export this case.';
  end if;

  insert into public.audit_events (company_id, actor_id, action, entity, entity_id, detail)
  values (v_company, auth.uid(), 'case.exported', 'case', p_case::text,
          jsonb_build_object('kind', p_kind));
end;
$$;

-- ---------------------------------------------------------------- privileges
--
-- 0024 revoked EXECUTE from PUBLIC so that anon could not call application
-- functions at all. `create or replace` preserves an existing ACL, but a
-- newly created function gets PostgreSQL's default grant, which includes
-- PUBLIC — so `record_export` came back with `=X/postgres` on its ACL and anon
-- could execute it again. This was caught by checking the live ACL rather than
-- assuming the earlier migration still held.
--
-- Revoke it here, on all four functions, so the file is correct on its own and
-- a fresh database ends up in the same state as this one.

revoke execute on function public.approve_action(uuid, text, text) from public;
revoke execute on function public.mark_received(uuid, numeric, text) from public;
revoke execute on function public.set_case_stage(uuid, case_stage, text) from public;
revoke execute on function public.record_export(uuid, text) from public;

grant execute on function public.record_export(uuid, text) to authenticated;
