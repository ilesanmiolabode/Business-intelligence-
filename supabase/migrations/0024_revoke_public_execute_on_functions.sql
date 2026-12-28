-- 0023 revoked EXECUTE on application functions from anon. The grant on the
-- function ACL did go away, but anon could still execute every function.
--
-- The reason is the `public` pseudo-role. PostgreSQL grants EXECUTE on every
-- new function to PUBLIC by default, and every role is implicitly a member of
-- PUBLIC. So the ACL read `=X/postgres` - PUBLIC has execute - and anon
-- inherited it without ever appearing in the ACL.
--
-- Remove the PUBLIC grant. authenticated and service_role keep their explicit
-- grants, so the browser and the server are unaffected. anon loses the ability
-- to call application functions at all, which is the point: every one of them
-- already refuses an anonymous caller, and this means an anonymous caller never
-- gets as far as the check.

revoke execute on all functions in schema public from public;
alter default privileges in schema public revoke execute on functions from public;
