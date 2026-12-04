-- Sixty Seconds: drill runs and the room board.
-- Guests (anon) never write to tables directly: a security definer function validates and records each run.

create table public.runs (
  id bigint generated always as identity primary key,
  player text not null check (char_length(player) between 1 and 24),
  team text check (team is null or char_length(team) between 1 and 24),
  seconds_used numeric(5,1) not null check (seconds_used between 0 and 600),
  correct_steps int not null check (correct_steps between 0 and 20),
  total_steps int not null check (total_steps between 1 and 20),
  fell_for_trap boolean not null default false,
  score int not null check (score between 0 and 1000),
  created_at timestamptz not null default now()
);

alter table public.runs enable row level security;
-- No direct grants to anon on runs: reads and writes go through the functions below.

create or replace function public.record_run(
  p_player text, p_team text, p_seconds numeric, p_correct int, p_total int, p_trap boolean
) returns json language plpgsql security definer set search_path = public as $$
declare
  s int;
  r public.runs;
begin
  s := greatest(0, least(1000,
        (p_correct * 100) + greatest(0, (60 - least(p_seconds, 60)))::int * 5 - case when p_trap then 150 else 0 end));
  insert into public.runs(player, team, seconds_used, correct_steps, total_steps, fell_for_trap, score)
  values (left(trim(p_player), 24), nullif(left(trim(coalesce(p_team, '')), 24), ''), p_seconds, p_correct, p_total, p_trap, s)
  returning * into r;
  return json_build_object('id', r.id, 'score', r.score,
    'rank', (select count(*) + 1 from public.runs x where x.score > r.score));
end
$$;

create or replace function public.room_board(p_team text default null)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'runs_today', (select count(*) from public.runs where created_at >= date_trunc('day', now())),
    'ready_today', (select count(*) from public.runs where created_at >= date_trunc('day', now()) and correct_steps = total_steps and not fell_for_trap),
    'trap_rate', (select coalesce(round(100.0 * avg(case when fell_for_trap then 1 else 0 end)), 0) from public.runs),
    'top', coalesce((select json_agg(t) from (
        select player, team, score, seconds_used, correct_steps, total_steps
        from public.runs
        where p_team is null or team = p_team
        order by score desc, created_at asc limit 10) t), '[]'::json)
  )
$$;

grant execute on function public.record_run(text, text, numeric, int, int, boolean) to anon;
grant execute on function public.room_board(text) to anon;
