-- Run the keep-alive every day at 03:00 UTC from inside the database.
-- This is what stops the project going idle and being paused.

create extension if not exists pg_cron;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'decision-layer-daily-heartbeat') then
    perform cron.unschedule('decision-layer-daily-heartbeat');
  end if;
  perform cron.schedule(
    'decision-layer-daily-heartbeat',
    '0 3 * * *',
    $cmd$ insert into public.db_heartbeat (note) values ('daily keep-alive') $cmd$
  );
end
$$;
