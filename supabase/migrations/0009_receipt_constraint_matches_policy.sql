-- Only the approver is barred from confirming receipt. The proposer may
-- confirm it, exactly as the app allows, so the table must not forbid it.

alter table public.actions drop constraint if exists actions_not_own_receipt;
