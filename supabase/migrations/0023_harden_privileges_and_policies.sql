-- Hardening found by an adversarial review on 2026-12-28.
--
-- Three things were wrong, and none of them were exploitable from the public
-- API today. All three were one small change away from being serious.
--
-- 1. profiles had no explicit WITH CHECK on self-update.
--
--    profile_self_update was written as `for update using (id = auth.uid())`
--    with no WITH CHECK. PostgreSQL falls back to the USING expression for the
--    new row, which is `id = auth.uid()` and says nothing about company_id.
--
--    What actually stopped a person moving their own profile into another
--    company was a side effect: PostgreSQL also applied profile_read's USING
--    (`company_id = current_company_id()`) to the new row. Verified against the
--    live database - with profile_read present the update is refused, and with
--    it dropped the same update succeeds. So the tenant boundary held, but it
--    was held by an interaction between two policies rather than by a rule that
--    says what it means. Anyone loosening profile_read for a legitimate reason
--    would have silently opened cross-tenant writes.
--
--    Say it out loud instead. A person may edit their own name and email. They
--    may not change which company they belong to: that happens through
--    accept_invitation or an admin, never through a self-update.
--
-- 2. TRUNCATE is not covered by row level security.
--
--    PostgreSQL applies RLS to SELECT, INSERT, UPDATE and DELETE. It does not
--    apply it to TRUNCATE, which checks only the table privilege. Supabase
--    grants every table in public to anon and authenticated by default, so
--    anon - the role holding the publishable key that ships in the browser
--    bundle - held TRUNCATE on every table. Proven on a scratch table with a
--    policy of `using (false)`: anon read 0 rows and then truncated it.
--
--    PostgREST does not expose TRUNCATE, so this was not reachable through the
--    public API. It is still the wrong thing to be holding: any SQL injection,
--    any future direct-connection path, any mistake in a new function, and the
--    whole database goes with one statement. Remove it.
--
-- 3. Every function in public was executable by anon.
--
--    Supabase's default privileges grant EXECUTE on every new function in
--    public to anon, authenticated and service_role. Nothing the browser needs
--    is anon-only: every entry point checks auth.uid() or can_edit_case() and
--    refuses for an anonymous caller. Remove the grant so an anonymous caller
--    cannot even reach the check.

-- 1. The tenant boundary, stated explicitly.
drop policy profile_self_update on public.profiles;
create policy profile_self_update on public.profiles
  for update
  using (id = auth.uid())
  with check (id = auth.uid() and company_id = public.current_company_id());

-- The same gap existed on the other three UPDATE policies that had no WITH
-- CHECK. Each one happens to be covered by its own SELECT policy today, for the
-- same accidental reason as above. Make each one explicit.
drop policy case_update on public.cases;
create policy case_update on public.cases
  for update
  using (company_id = public.current_company_id() and public.can_edit_case(id))
  with check (company_id = public.current_company_id() and public.can_edit_case(id));

drop policy company_admin_update on public.companies;
create policy company_admin_update on public.companies
  for update
  using (id = public.current_company_id() and public.is_admin())
  with check (id = public.current_company_id() and public.is_admin());

drop policy notification_write on public.notifications;
create policy notification_write on public.notifications
  for update
  using (company_id = public.current_company_id() and user_id = auth.uid())
  with check (company_id = public.current_company_id() and user_id = auth.uid());

-- 2. No role outside the database owner may truncate, reference or create
--    triggers on application tables.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate, references, trigger on tables from anon, authenticated;

-- 3. Anonymous callers cannot execute application functions at all.
revoke execute on all functions in schema public from anon;
alter default privileges in schema public revoke execute on functions from anon;

-- 4. The case-files bucket had no size limit, so the only thing stopping a
--    multi-gigabyte upload was a check in the browser that any crafted request
--    could skip. Match the client's own 10 MB limit on the server side.
update storage.buckets
   set file_size_limit = 10485760
 where id = 'case-files';
