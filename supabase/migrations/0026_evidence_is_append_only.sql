-- 0026: the evidence chain is append-only, and receipts are bounded.
--
-- Three holes, all reproduced against the live database before this file was
-- written. Each was reachable by any case member with edit or approve access.
--
-- 1. The evidence could be rewritten or destroyed. `file_write`, `rows_write`,
--    `clean_write`, `finding_write` and `evidence_write` were `for all`
--    policies gated only on can_edit_case, so a member could UPDATE or DELETE
--    the rows the case rests on. Proven: a member rewrote `data_rows.values_parsed`
--    to a forged value, reassigned `data_files.uploaded_by` to frame a
--    colleague, rewrote `data_cleaning_log.made_by`, and then deleted the
--    source file — which cascaded away every row and every cleaning change.
--    None of it appeared in the audit trail, because there was nothing to
--    record: the write itself was permitted.
--
--    This is the record of what the data said and who handled it. It has to be
--    append-only, or the audit trail built in 0025 is recording the history of
--    a document anyone could edit afterwards.
--
--    The application never updates or deletes these tables directly — the only
--    direct write in the whole client is a `case_members` insert. Every other
--    write goes through a SECURITY DEFINER function owned by postgres, which
--    bypasses RLS. So narrowing these policies to INSERT costs the product
--    nothing.
--
-- 2. A receipt amount was whatever the caller typed. `mark_received` inserted
--    `p_amount` with no bounds at all. Proven: a ₦2,500,000 approval recorded a
--    ₦1 receipt, and a ₦3,000,000 approval recorded a receipt of −₦5,000,000.
--    A negative receipt offsets real spend, so this is not a rounding issue.
--
--    The UI does let a person type the amount received, so partial receipts are
--    intended and forcing equality with the approval would break them. The
--    correct invariant is a bound: a receipt must be positive, and the receipts
--    for an action must not exceed what was approved.
--
-- 3. `propose_action` did not check that the finding it was given belongs to
--    the case. Proven: an action in one case was linked to a finding belonging
--    to a different case. The link is what ties a spend to its evidence, so it
--    has to be scoped.

-- ------------------------------------------------- 1. evidence is append-only

drop policy if exists file_write on public.data_files;
create policy file_insert on public.data_files
  for insert to authenticated
  with check ((company_id = current_company_id()) and can_edit_case(case_id));

drop policy if exists rows_write on public.data_rows;
create policy rows_insert on public.data_rows
  for insert to authenticated
  with check ((company_id = current_company_id()) and can_edit_case(case_id));

drop policy if exists clean_write on public.data_cleaning_log;
create policy clean_insert on public.data_cleaning_log
  for insert to authenticated
  with check ((company_id = current_company_id()) and can_edit_case(case_id));

drop policy if exists finding_write on public.findings;
create policy finding_insert on public.findings
  for insert to authenticated
  with check ((company_id = current_company_id()) and can_edit_case(case_id));

drop policy if exists evidence_write on public.finding_evidence;
create policy evidence_insert on public.finding_evidence
  for insert to authenticated
  with check ((company_id = current_company_id()) and (exists (
    select 1 from public.findings f
    where f.id = finding_evidence.finding_id and can_edit_case(f.case_id))));

-- Belt and braces: with no UPDATE or DELETE policy the statements are denied
-- anyway, but the table privilege should not be held either. The functions that
-- legitimately write these tables run as postgres and are unaffected.
revoke update, delete, truncate on public.data_files from authenticated;
revoke update, delete, truncate on public.data_rows from authenticated;
revoke update, delete, truncate on public.data_cleaning_log from authenticated;
revoke update, delete, truncate on public.findings from authenticated;
revoke update, delete, truncate on public.finding_evidence from authenticated;

-- ------------------------------------------------------ 2. receipts are bounded

create or replace function public.mark_received(p_action uuid, p_amount numeric, p_evidence text default '')
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_action actions;
  v_received numeric;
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

  -- A receipt is money that actually arrived. It cannot be zero, it cannot be
  -- negative (a negative receipt would offset real spend), and the receipts for
  -- this action cannot add up to more than was approved.
  if coalesce(p_amount, 0) <= 0 then
    raise exception 'The amount received must be greater than zero.';
  end if;

  select coalesce(sum(amount), 0) into v_received
  from public.receipts where action_id = v_action.id;

  if v_received + p_amount > v_action.amount then
    raise exception 'The amount received cannot be more than the amount approved.';
  end if;

  insert into public.receipts (company_id, action_id, received_by, amount, currency, evidence)
  values (v_action.company_id, v_action.id, auth.uid(), p_amount, v_action.currency, coalesce(p_evidence, ''));

  update public.actions
  set status = 'received'::action_status, received_by = auth.uid(), updated_at = now()
  where id = v_action.id;

  insert into public.audit_events (company_id, actor_id, action, entity, entity_id, detail)
  values (v_action.company_id, auth.uid(), 'action.received', 'action', v_action.id::text,
          jsonb_build_object('case_id', v_action.case_id, 'title', v_action.title,
                             'amount', p_amount, 'currency', v_action.currency,
                             'evidence', coalesce(p_evidence, '')));
end;
$$;

-- ------------------------------------------- 3. a finding must belong to the case

create or replace function public.propose_action(p_case uuid, p_title text, p_detail text default '', p_amount numeric default 0, p_currency text default 'NGN', p_finding uuid default null)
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

  -- The finding is what ties the spend to its evidence, so it has to be a
  -- finding of this case in this company. Without this check an action could
  -- cite a finding from an unrelated case, and the chain would look intact
  -- while pointing at the wrong evidence.
  if p_finding is not null then
    if not exists (
      select 1 from public.findings f
      where f.id = p_finding and f.case_id = p_case and f.company_id = v_company
    ) then
      raise exception 'That finding does not belong to this case.';
    end if;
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

-- 0024 revoked EXECUTE from PUBLIC; a function recreated here keeps its ACL, but
-- state it explicitly so this file is correct on its own (see 0025).
revoke execute on function public.mark_received(uuid, numeric, text) from public;
revoke execute on function public.propose_action(uuid, text, text, numeric, text, uuid) from public;

grant execute on function public.mark_received(uuid, numeric, text) to authenticated;
grant execute on function public.propose_action(uuid, text, text, numeric, text, uuid) to authenticated;
