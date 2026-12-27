-- Saving an uploaded file, its rows and what cleaning did to them.
--
-- The tables already existed and the browser already read them, but nothing
-- wrote to them: a person could upload a file, watch it get cleaned, and lose
-- all of it on refresh. These two functions close that.
--
-- save_uploaded_file takes the case and works out the company itself, like
-- propose_action and set_case_stage, so the browser never sends a company id it
-- could get wrong. It writes the file, every row and every cleaning change in
-- one call, so a half-saved upload cannot happen: either the file and its rows
-- are all there, or none of them are.
--
-- What is stored is the parsed data, not the original file. There is no private
-- file storage yet, so storage_path stays null and the original cannot be
-- downloaded back. data_rows.raw keeps the values as they arrived, and
-- values_parsed keeps them after cleaning, so a figure can still be traced back
-- to what was in the spreadsheet.
--
-- The health column is a coarse flag ('healthy' or 'needs_review'). The
-- detailed health figures are worked out from the rows and the cleaning log
-- when the case is read, so they cannot drift out of step with the data.

create or replace function public.save_uploaded_file(
  p_case uuid,
  p_name text,
  p_kind text,
  p_size_bytes bigint,
  p_health text,
  p_rows jsonb,
  p_changes jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_company uuid;
  v_file_id uuid;
  v_rows jsonb := coalesce(p_rows, '[]'::jsonb);
  v_changes jsonb := coalesce(p_changes, '[]'::jsonb);
begin
  if not public.can_edit_case(p_case) then
    raise exception 'You do not have permission to add files to this case.';
  end if;

  select company_id into v_company from public.cases where id = p_case;
  if v_company is null then
    raise exception 'That case was not found.';
  end if;

  if char_length(coalesce(trim(p_name), '')) = 0 then
    raise exception 'Give the file a name.';
  end if;

  if p_kind is null or p_kind not in ('csv', 'excel') then
    raise exception 'That file type is not supported.';
  end if;

  if jsonb_typeof(v_rows) <> 'array' then
    raise exception 'The file could not be read.';
  end if;

  insert into public.data_files
    (company_id, case_id, name, kind, size_bytes, row_count, health, uploaded_by)
  values
    (v_company, p_case, trim(p_name), p_kind,
     greatest(coalesce(p_size_bytes, 0), 0),
     jsonb_array_length(v_rows),
     coalesce(nullif(trim(p_health), ''), 'healthy'),
     auth.uid())
  returning id into v_file_id;

  insert into public.data_rows
    (company_id, case_id, file_id, row_number, raw, values_parsed)
  select
    v_company,
    p_case,
    v_file_id,
    coalesce((r.value ->> 'row_number')::integer, 0),
    coalesce(r.value -> 'raw', '{}'::jsonb),
    coalesce(r.value -> 'values_parsed', '{}'::jsonb)
  from jsonb_array_elements(v_rows) as r;

  insert into public.data_cleaning_log
    (company_id, case_id, file_id, kind, detail, made_by)
  select
    v_company,
    p_case,
    v_file_id,
    coalesce(nullif(trim(c.value ->> 'kind'), ''), 'clean'),
    coalesce(c.value ->> 'detail', ''),
    auth.uid()
  from jsonb_array_elements(v_changes) as c;

  return v_file_id;
end;
$$;

-- Undoing a cleaning change is a record of a decision, so it is an update to the
-- log rather than a delete: the change stays visible, marked as undone.
create or replace function public.undo_cleaning_change(p_change uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_case uuid;
  v_company uuid;
begin
  select case_id, company_id into v_case, v_company
  from public.data_cleaning_log where id = p_change;

  if v_case is null then
    raise exception 'That change was not found.';
  end if;

  if v_company <> public.current_company_id() or not public.can_edit_case(v_case) then
    raise exception 'You do not have permission to change files on this case.';
  end if;

  update public.data_cleaning_log set undone = true where id = p_change;
end;
$$;

grant execute on function public.save_uploaded_file(uuid, text, text, bigint, text, jsonb, jsonb) to authenticated;
grant execute on function public.undo_cleaning_change(uuid) to authenticated;
