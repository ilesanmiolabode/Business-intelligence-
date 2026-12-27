-- Keeping the original file, not just the rows read out of it.
--
-- Before this, uploading a file stored what the cleaner had worked out but
-- threw the original away. A person could upload a spreadsheet, see the cleaned
-- rows, and then find the thing they were sent had vanished. Refreshing the
-- page lost it; signing out lost it; there was nothing left to download or to
-- show a regulator.
--
-- This adds a private bucket and keeps the original bytes beside the rows.
--
-- The choice of storage, and why not Google Drive
-- ------------------------------------------------
-- The obvious way to "not lose the file" is to push it to somebody's Google
-- Drive. That would have been the wrong call here, for reasons that matter for
-- a business investigation:
--
--   * A Google Drive integration needs OAuth consent and then has to hold a
--     refresh token. That token is a long-lived credential to somebody's whole
--     Drive, not just to this one file. Storing it means another secret to
--     protect, rotate and revoke.
--   * Files would land in a person's personal Drive, outside the company's
--     control. When that person leaves, the evidence leaves with them.
--   * Access would be governed by Drive's sharing rules, not by the company
--     isolation this product already enforces on every other table. Two
--     systems deciding who may see what is how access leaks.
--
-- Supabase Storage is the better alternative because it is already in the
-- project. The same signed-in session decides who may touch a file, through the
-- same company-scoped helpers the database tables use. Nothing new is stored,
-- nothing new is trusted, and the files stay where the company can reach them.
--
-- How a path decides who may read it
-- ----------------------------------
-- Every object lives at   case_id / file_uuid
--
-- The first folder is the case. The policies below read that folder and ask
-- can_read_case() or can_edit_case(), the same helpers the row level security
-- policies on data_files already use. So a file is readable by exactly the
-- people who can read the case, and writable by exactly the people who can edit
-- it. One rule, in one place, for both the rows and the original.
--
-- A malformed path has no case in it, so case_of_storage_path() answers null,
-- and both helpers answer false. Anything that does not fit the shape is
-- refused rather than guessed at.

insert into storage.buckets (id, name, public)
values ('case-files', 'case-files', false)
on conflict (id) do nothing;

-- The case a storage path belongs to, or null when the path is not shaped like
-- one. Returns null rather than raising so a bad path is refused quietly
-- instead of turning every listing into an error.
create or replace function public.case_of_storage_path(p_name text)
returns uuid
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_first text;
begin
  if p_name is null or position('/' in p_name) = 0 then
    return null;
  end if;

  v_first := (storage.foldername(p_name))[1];

  -- Only a uuid in the first folder can name a case.
  if v_first is null or v_first !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    return null;
  end if;

  return v_first::uuid;
exception
  when others then
    return null;
end;
$$;

-- Read: the people who can read the case. createSignedUrl() in the browser
-- asks for one object at a time, and this policy is what authorises it.
create policy "case files readable by case readers"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'case-files'
    and public.can_read_case(public.case_of_storage_path(name))
  );

-- Write: the people who can edit the case. A file is uploaded before its row is
-- saved, so the case in the path is what decides.
create policy "case files writable by case editors"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'case-files'
    and public.can_edit_case(public.case_of_storage_path(name))
  );

create policy "case files replaceable by case editors"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'case-files'
    and public.can_edit_case(public.case_of_storage_path(name))
  )
  with check (
    bucket_id = 'case-files'
    and public.can_edit_case(public.case_of_storage_path(name))
  );

create policy "case files removable by case editors"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'case-files'
    and public.can_edit_case(public.case_of_storage_path(name))
  );

-- save_uploaded_file now also records where the original lives.
--
-- The path is not taken on trust. It has to sit under the same case the file
-- is being saved into, so a caller cannot save a row into one case while
-- pointing its download at another case's object.
drop function if exists public.save_uploaded_file(uuid, text, text, bigint, text, jsonb, jsonb);

create or replace function public.save_uploaded_file(
  p_case uuid,
  p_name text,
  p_kind text,
  p_size_bytes bigint,
  p_health text,
  p_rows jsonb,
  p_changes jsonb,
  p_storage_path text default null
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

  -- A storage path, when given, must belong to this case.
  if p_storage_path is not null then
    if p_storage_path not like (p_case::text || '/%') then
      raise exception 'That file does not belong to this case.';
    end if;
  end if;

  insert into public.data_files
    (company_id, case_id, name, kind, size_bytes, row_count, health, uploaded_by, storage_path)
  values
    (v_company, p_case, trim(p_name), p_kind,
     greatest(coalesce(p_size_bytes, 0), 0),
     jsonb_array_length(v_rows),
     coalesce(nullif(trim(p_health), ''), 'healthy'),
     auth.uid(),
     p_storage_path)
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

grant execute on function public.save_uploaded_file(uuid, text, text, bigint, text, jsonb, jsonb, text) to authenticated;
grant execute on function public.case_of_storage_path(text) to authenticated, anon;
