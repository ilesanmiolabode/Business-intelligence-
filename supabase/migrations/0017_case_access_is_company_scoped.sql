-- Company isolation for the case access helpers.
--
-- can_read_case() and can_edit_case() asked "is this person an admin?" and
-- "does this person hold access on this case?". is_admin() means "an admin of
-- the person's own company", so an admin of one company was told they could
-- read and edit every other company's cases.
--
-- The row level security policies were not affected, because each one also
-- requires company_id = current_company_id(). But the security definer
-- functions that call these helpers directly - record_ledger_entry,
-- approve_action, mark_received, ledger_check - were. Verified against the
-- live database: an admin of one company wrote a Decision Ledger entry into
-- another company's case, and read that case's ledger verdict.
--
-- The helpers now also require the case to belong to the person's own company.
-- This cannot remove legitimate access: every policy already required the same
-- thing, so a same-company person gets exactly the answer they got before.

create or replace function public.can_read_case(p_case uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.cases c
    where c.id = p_case
      and c.company_id = public.current_company_id()
  ) and (public.is_admin() or public.case_access(p_case) <> 'none'::access_level)
$$;

create or replace function public.can_edit_case(p_case uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.cases c
    where c.id = p_case
      and c.company_id = public.current_company_id()
  ) and (public.is_admin() or public.case_access(p_case) = any (array['edit','approve']::access_level[]))
$$;
