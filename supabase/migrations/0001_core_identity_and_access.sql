-- Core identity, roles and access.
-- Every table carries company_id and is protected by row level security.

create extension if not exists pgcrypto;

create type app_role as enum ('admin', 'analyst', 'executive', 'department_user');
create type access_level as enum ('none', 'view', 'comment', 'edit', 'approve');
create type case_stage as enum ('draft', 'data_ready', 'findings', 'action_proposed', 'approval', 'in_progress', 'money_received', 'closed');
create type action_status as enum ('proposed', 'approved', 'rejected', 'in_progress', 'received', 'closed');

create table companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 200),
  sector text not null default 'technology_services',
  created_at timestamptz not null default now()
);

create table profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  company_id uuid not null references companies (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 200),
  email text not null,
  created_at timestamptz not null default now(),
  unique (company_id, email)
);

-- Roles live in their own table. Never on the profile, never in the browser.
create table user_roles (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, company_id)
);

create table business_units (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (company_id, name)
);

create table user_business_units (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  business_unit_id uuid not null references business_units (id) on delete cascade,
  unique (user_id, business_unit_id)
);

create table invitations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  email text not null,
  role app_role not null default 'department_user',
  token text not null unique default encode(gen_random_bytes(24), 'hex'),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

-- Append-only audit trail. Rows are never updated or deleted.
create table audit_events (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Helpers. Security definer with a fixed search path, so they cannot be
-- tricked into reading another company's rows.
create function public.current_company_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select company_id from public.profiles where id = auth.uid()
$$;

create function public.has_role(p_role app_role)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid()
      and role = p_role
      and company_id = public.current_company_id()
  )
$$;

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.has_role('admin'::app_role)
$$;

-- Sign-up creates the company, the profile, the Admin role and an audit
-- entry in one step.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_company uuid;
  v_name text;
begin
  v_name := coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(new.email, '@', 1));
  insert into public.companies (name)
  values (coalesce(nullif(trim(new.raw_user_meta_data->>'company_name'), ''), v_name || '''s company'))
  returning id into v_company;

  insert into public.profiles (id, company_id, full_name, email)
  values (new.id, v_company, v_name, new.email);

  insert into public.user_roles (company_id, user_id, role)
  values (v_company, new.id, 'admin');

  insert into public.audit_events (company_id, actor_id, action, entity, entity_id, detail)
  values (v_company, new.id, 'company.created', 'company', v_company::text, jsonb_build_object('name', v_name));

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Invitation acceptance: single use, expires after seven days.
create function public.accept_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_inv invitations;
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'You must be signed in to accept an invitation.';
  end if;

  select * into v_inv from public.invitations where token = p_token for update;
  if not found then
    raise exception 'That invitation was not found.';
  end if;
  if v_inv.accepted_at is not null then
    raise exception 'That invitation has already been used.';
  end if;
  if v_inv.expires_at < now() then
    raise exception 'That invitation has expired. Ask for a new one.';
  end if;

  insert into public.profiles (id, company_id, full_name, email)
  values (v_user, v_inv.company_id, coalesce(split_part(v_inv.email, '@', 1), 'New person'), v_inv.email)
  on conflict (id) do update set company_id = excluded.company_id, email = excluded.email;

  insert into public.user_roles (company_id, user_id, role)
  values (v_inv.company_id, v_user, v_inv.role)
  on conflict (user_id, company_id) do update set role = excluded.role;

  update public.invitations set accepted_at = now() where id = v_inv.id;

  insert into public.audit_events (company_id, actor_id, action, entity, entity_id, detail)
  values (v_inv.company_id, v_user, 'invitation.accepted', 'invitation', v_inv.id::text, jsonb_build_object('role', v_inv.role));

  return v_inv.company_id;
end;
$$;

alter table companies enable row level security;
alter table profiles enable row level security;
alter table user_roles enable row level security;
alter table business_units enable row level security;
alter table user_business_units enable row level security;
alter table invitations enable row level security;
alter table audit_events enable row level security;

create policy company_read on companies for select using (id = public.current_company_id());
create policy company_admin_update on companies for update using (id = public.current_company_id() and public.is_admin());

create policy profile_read on profiles for select using (company_id = public.current_company_id());
create policy profile_self_update on profiles for update using (id = auth.uid());

create policy role_read on user_roles for select using (company_id = public.current_company_id());
create policy role_admin_write on user_roles for all using (company_id = public.current_company_id() and public.is_admin()) with check (company_id = public.current_company_id() and public.is_admin());

create policy unit_read on business_units for select using (company_id = public.current_company_id());
create policy unit_admin_write on business_units for all using (company_id = public.current_company_id() and public.is_admin()) with check (company_id = public.current_company_id() and public.is_admin());

create policy user_unit_read on user_business_units for select using (company_id = public.current_company_id());
create policy user_unit_admin_write on user_business_units for all using (company_id = public.current_company_id() and public.is_admin()) with check (company_id = public.current_company_id() and public.is_admin());

create policy invitation_read on invitations for select using (company_id = public.current_company_id() and public.is_admin());
create policy invitation_admin_write on invitations for insert with check (company_id = public.current_company_id() and public.is_admin());

create policy audit_read on audit_events for select using (company_id = public.current_company_id() and public.is_admin());
