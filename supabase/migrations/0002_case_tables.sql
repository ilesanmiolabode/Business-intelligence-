-- Cases and everything that hangs off them.

create table cases (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 200),
  summary text not null default '',
  sector text not null default 'technology_services',
  currency text not null default 'NGN',
  stage case_stage not null default 'draft',
  owner_id uuid not null references auth.users (id) on delete restrict,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table case_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  case_id uuid not null references cases (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  access access_level not null default 'view',
  business_unit_id uuid references business_units (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (case_id, user_id)
);

create table case_stages_history (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  case_id uuid not null references cases (id) on delete cascade,
  from_stage case_stage,
  to_stage case_stage not null,
  reason text not null default '',
  changed_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table data_files (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  case_id uuid not null references cases (id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('csv', 'excel')),
  size_bytes bigint not null default 0,
  row_count integer not null default 0,
  health text not null default 'healthy',
  uploaded_by uuid references auth.users (id) on delete set null,
  uploaded_at timestamptz not null default now(),
  storage_path text
);

create table data_cleaning_log (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  case_id uuid not null references cases (id) on delete cascade,
  file_id uuid not null references data_files (id) on delete cascade,
  kind text not null,
  detail text not null,
  undone boolean not null default false,
  made_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table data_rows (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  case_id uuid not null references cases (id) on delete cascade,
  file_id uuid not null references data_files (id) on delete cascade,
  row_number integer not null,
  raw jsonb not null,
  values_parsed jsonb not null default '{}'::jsonb,
  unique (file_id, row_number)
);

create table findings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  case_id uuid not null references cases (id) on delete cascade,
  title text not null,
  rule_id text not null,
  explanation text not null,
  amount numeric(18, 2) not null default 0,
  currency text not null default 'NGN',
  confidence text not null default 'medium',
  status text not null default 'open' check (status in ('open', 'dismissed', 'action_proposed', 'closed')),
  business_unit_id uuid references business_units (id) on delete set null,
  created_at timestamptz not null default now()
);

create table finding_evidence (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  finding_id uuid not null references findings (id) on delete cascade,
  file_id uuid references data_files (id) on delete cascade,
  row_number integer,
  note text not null default ''
);

create table analyses (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  case_id uuid not null references cases (id) on delete cascade,
  title text not null,
  body jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table scenarios (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  case_id uuid not null references cases (id) on delete cascade,
  name text not null,
  assumptions jsonb not null default '{}'::jsonb,
  result jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table actions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  case_id uuid not null references cases (id) on delete cascade,
  finding_id uuid references findings (id) on delete set null,
  title text not null,
  detail text not null default '',
  amount numeric(18, 2) not null default 0,
  currency text not null default 'NGN',
  status action_status not null default 'proposed',
  proposed_by uuid not null references auth.users (id) on delete restrict,
  approved_by uuid references auth.users (id) on delete set null,
  received_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint actions_not_own_approval check (approved_by is null or approved_by <> proposed_by)
);

create table approvals (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  action_id uuid not null references actions (id) on delete cascade,
  approver_id uuid not null references auth.users (id) on delete restrict,
  decision text not null check (decision in ('approved', 'rejected')),
  reason text not null default '',
  created_at timestamptz not null default now()
);

create table receipts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  action_id uuid not null references actions (id) on delete cascade,
  received_by uuid not null references auth.users (id) on delete restrict,
  amount numeric(18, 2) not null default 0,
  currency text not null default 'NGN',
  evidence text not null default '',
  received_at timestamptz not null default now()
);

create table comments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  case_id uuid not null references cases (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  body text not null,
  created_at timestamptz not null default now()
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table alert_settings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  user_id uuid references auth.users (id) on delete cascade,
  kind text not null,
  enabled boolean not null default true,
  threshold numeric(18, 2),
  updated_at timestamptz not null default now()
);

create table reports (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  case_id uuid not null references cases (id) on delete cascade,
  title text not null,
  payload jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table saved_asks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  question text not null,
  answer jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table devices_sessions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  device_label text not null default 'Unknown device',
  ip_hash text,
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz
);

create index cases_company_idx on cases (company_id);
create index case_members_case_idx on case_members (case_id);
create index findings_case_idx on findings (case_id);
create index actions_case_idx on actions (case_id);
create index data_rows_file_idx on data_rows (file_id);
