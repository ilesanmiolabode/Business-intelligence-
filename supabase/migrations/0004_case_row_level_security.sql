-- Row level security on every case table.

alter table cases enable row level security;
alter table case_members enable row level security;
alter table case_stages_history enable row level security;
alter table data_files enable row level security;
alter table data_cleaning_log enable row level security;
alter table data_rows enable row level security;
alter table findings enable row level security;
alter table finding_evidence enable row level security;
alter table analyses enable row level security;
alter table scenarios enable row level security;
alter table actions enable row level security;
alter table approvals enable row level security;
alter table receipts enable row level security;
alter table comments enable row level security;
alter table notifications enable row level security;
alter table alert_settings enable row level security;
alter table reports enable row level security;
alter table saved_asks enable row level security;
alter table devices_sessions enable row level security;

create policy case_read on cases for select
  using (company_id = public.current_company_id() and public.can_read_case(id));
create policy case_insert on cases for insert
  with check (company_id = public.current_company_id() and owner_id = auth.uid());
create policy case_update on cases for update
  using (company_id = public.current_company_id() and public.can_edit_case(id));

create policy member_read on case_members for select
  using (company_id = public.current_company_id() and public.can_read_case(case_id));
create policy member_admin_write on case_members for all
  using (company_id = public.current_company_id() and public.is_admin())
  with check (company_id = public.current_company_id() and public.is_admin());

create policy stage_read on case_stages_history for select
  using (company_id = public.current_company_id() and public.can_read_case(case_id));
create policy stage_write on case_stages_history for insert
  with check (company_id = public.current_company_id() and public.can_edit_case(case_id));

create policy file_read on data_files for select
  using (company_id = public.current_company_id() and public.can_read_case(case_id));
create policy file_write on data_files for all
  using (company_id = public.current_company_id() and public.can_edit_case(case_id))
  with check (company_id = public.current_company_id() and public.can_edit_case(case_id));

create policy clean_read on data_cleaning_log for select
  using (company_id = public.current_company_id() and public.can_read_case(case_id));
create policy clean_write on data_cleaning_log for all
  using (company_id = public.current_company_id() and public.can_edit_case(case_id))
  with check (company_id = public.current_company_id() and public.can_edit_case(case_id));

create policy rows_read on data_rows for select
  using (company_id = public.current_company_id() and public.can_read_case(case_id));
create policy rows_write on data_rows for all
  using (company_id = public.current_company_id() and public.can_edit_case(case_id))
  with check (company_id = public.current_company_id() and public.can_edit_case(case_id));

create policy finding_read on findings for select
  using (company_id = public.current_company_id() and public.can_read_case(case_id));
create policy finding_write on findings for all
  using (company_id = public.current_company_id() and public.can_edit_case(case_id))
  with check (company_id = public.current_company_id() and public.can_edit_case(case_id));

create policy evidence_read on finding_evidence for select
  using (company_id = public.current_company_id() and exists (
    select 1 from findings f where f.id = finding_id and public.can_read_case(f.case_id)
  ));
create policy evidence_write on finding_evidence for all
  using (company_id = public.current_company_id() and exists (
    select 1 from findings f where f.id = finding_id and public.can_edit_case(f.case_id)
  ))
  with check (company_id = public.current_company_id() and exists (
    select 1 from findings f where f.id = finding_id and public.can_edit_case(f.case_id)
  ));

create policy analysis_read on analyses for select
  using (company_id = public.current_company_id() and public.can_read_case(case_id));
create policy analysis_write on analyses for all
  using (company_id = public.current_company_id() and public.can_edit_case(case_id))
  with check (company_id = public.current_company_id() and public.can_edit_case(case_id));

create policy scenario_read on scenarios for select
  using (company_id = public.current_company_id() and public.can_read_case(case_id));
create policy scenario_write on scenarios for all
  using (company_id = public.current_company_id() and public.can_edit_case(case_id))
  with check (company_id = public.current_company_id() and public.can_edit_case(case_id));

create policy action_read on actions for select
  using (company_id = public.current_company_id() and public.can_read_case(case_id));
create policy action_insert on actions for insert
  with check (company_id = public.current_company_id() and public.can_edit_case(case_id) and proposed_by = auth.uid());

create policy approval_read on approvals for select
  using (company_id = public.current_company_id() and exists (
    select 1 from actions a where a.id = action_id and public.can_read_case(a.case_id)
  ));

create policy receipt_read on receipts for select
  using (company_id = public.current_company_id() and exists (
    select 1 from actions a where a.id = action_id and public.can_read_case(a.case_id)
  ));

create policy comment_read on comments for select
  using (company_id = public.current_company_id() and public.can_read_case(case_id));
create policy comment_write on comments for insert
  with check (company_id = public.current_company_id() and public.case_access(case_id) = any (array['comment','edit','approve']::access_level[]) and author_id = auth.uid());

create policy notification_read on notifications for select
  using (company_id = public.current_company_id() and user_id = auth.uid());
create policy notification_write on notifications for update
  using (company_id = public.current_company_id() and user_id = auth.uid());

create policy alert_read on alert_settings for select
  using (company_id = public.current_company_id() and (user_id is null or user_id = auth.uid()));
create policy alert_write on alert_settings for all
  using (company_id = public.current_company_id() and user_id = auth.uid())
  with check (company_id = public.current_company_id() and user_id = auth.uid());

create policy report_read on reports for select
  using (company_id = public.current_company_id() and public.can_read_case(case_id));
create policy report_write on reports for insert
  with check (company_id = public.current_company_id() and public.can_edit_case(case_id));

create policy ask_read on saved_asks for select
  using (company_id = public.current_company_id() and user_id = auth.uid());
create policy ask_write on saved_asks for all
  using (company_id = public.current_company_id() and user_id = auth.uid())
  with check (company_id = public.current_company_id() and user_id = auth.uid());

create policy device_read on devices_sessions for select
  using (company_id = public.current_company_id() and user_id = auth.uid());
create policy device_write on devices_sessions for all
  using (company_id = public.current_company_id() and user_id = auth.uid())
  with check (company_id = public.current_company_id() and user_id = auth.uid());
