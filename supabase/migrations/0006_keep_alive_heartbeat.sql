-- Keep the project awake.
-- A free Supabase project pauses after a week with no activity. A daily write
-- is the simplest way to make sure that never happens, and the log doubles as
-- a health check we can read at any time.

create table db_heartbeat (
  id bigint generated always as identity primary key,
  checked_at timestamptz not null default now(),
  note text not null default 'daily keep-alive'
);

create index db_heartbeat_checked_idx on db_heartbeat (checked_at desc);

create function public.record_heartbeat()
returns timestamptz
language sql
security definer
set search_path = public, pg_temp
as $$
  insert into public.db_heartbeat (note)
  values ('daily keep-alive')
  returning checked_at
$$;

-- One row describing whether the database is awake and healthy.
create function public.database_health()
returns table (
  last_check timestamptz,
  hours_since_check numeric,
  checks_recorded bigint,
  healthy boolean,
  verdict text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with latest as (
    select max(checked_at) as last_check, count(*) as checks_recorded
    from public.db_heartbeat
  )
  select
    latest.last_check,
    case when latest.last_check is null then null
         else round(extract(epoch from (now() - latest.last_check)) / 3600.0, 2)
    end as hours_since_check,
    latest.checks_recorded,
    (latest.last_check is not null and latest.last_check > now() - interval '36 hours') as healthy,
    case
      when latest.last_check is null then 'No check has run yet.'
      when latest.last_check > now() - interval '36 hours' then 'Database is awake and being checked daily.'
      else 'No check in over 36 hours. The daily job may have stopped.'
    end as verdict
  from latest
$$;

alter table db_heartbeat enable row level security;

create policy heartbeat_admin_read on db_heartbeat for select
  using (public.is_admin());

select public.record_heartbeat();
