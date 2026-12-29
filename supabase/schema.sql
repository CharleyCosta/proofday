-- ProofDay: схема базы данных.
-- Выполни целиком в Supabase → SQL Editor → New query → Run.
-- Скрипт можно запускать повторно: он ничего не сломает.

-- ───────────── Таблицы ─────────────

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle text unique not null check (handle ~ '^[a-z0-9._]{3,24}$'),
  name text not null check (char_length(name) between 1 and 40),
  bio text not null default '' check (char_length(bio) <= 160),
  avatar_color text not null default '#8FD3FF',
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 140),
  weight text not null default 'medium' check (weight in ('light', 'medium', 'hard')),
  visibility text not null default 'public' check (visibility in ('public', 'friends')),
  start_video_path text,
  start_video_sec int,
  started_at timestamptz not null default now(),
  done_at timestamptz,
  proof_video_path text,
  proof_video_sec int,
  feel text check (feel in ('hard', 'ok', 'joy')),
  feel_note text check (char_length(feel_note) <= 140),
  created_at timestamptz not null default now()
);
create index if not exists tasks_started_idx on public.tasks (started_at desc);
create index if not exists tasks_user_idx on public.tasks (user_id, started_at desc);

create table if not exists public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);

-- «Я тоже начну»: кто вдохновил на задачу.
alter table public.tasks add column if not exists inspired_by uuid references public.profiles (id) on delete set null;
create index if not exists tasks_inspired_by_idx on public.tasks (inspired_by) where inspired_by is not null;

create table if not exists public.likes (
  task_id uuid not null references public.tasks (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (task_id, user_id)
);
-- Реакции словами: таблица likes хранит, какую именно реакцию поставили.
alter table public.likes add column if not exists kind text not null default 'support'
  check (kind in ('krasava', 'inspired', 'respect', 'hard', 'metoo', 'support', 'go', 'withyou'));
alter table public.likes drop constraint if exists likes_kind_check;
alter table public.likes add constraint likes_kind_check check (kind in ('krasava', 'inspired', 'respect', 'hard', 'metoo', 'support', 'go', 'withyou'));

create table if not exists public.checkins (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  sleep int not null check (sleep between 0 and 2),
  energy int not null check (energy between 0 and 2),
  primary key (user_id, day)
);

create table if not exists public.backlog (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 140),
  weight text not null default 'medium' check (weight in ('light', 'medium', 'hard')),
  created_at timestamptz not null default now()
);

-- Пауза: задача отложена, не «в деле».
alter table public.tasks add column if not exists paused_at timestamptz;
-- Несколько задач в одном посте: список [{t, done}] от 2 до 10 штук (29 дек 2026). Править может только автор (политика «tasks update own»).
alter table public.tasks add column if not exists items jsonb;
alter table public.tasks drop constraint if exists tasks_items_check;
alter table public.tasks add constraint tasks_items_check check (
  items is null or (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 2 and 10 and length(items::text) < 3000)
);

-- «Друзья» = взаимная подписка.
create or replace function public.are_friends(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from follows where follower_id = a and followee_id = b)
     and exists (select 1 from follows where follower_id = b and followee_id = a);
$$;

-- Пруф нельзя «подделать» задним числом: завершить задачу можно только один раз,
-- а время завершения ставит сервер, а не телефон.
create or replace function public.guard_task_update()
returns trigger language plpgsql as $$
begin
  if old.done_at is not null then
    raise exception 'Задача уже завершена';
  end if;
  if new.done_at is not null then
    if new.proof_video_path is null then
      raise exception 'Без видео-пруфа галочку поставить нельзя';
    end if;
    new.done_at := now();
  end if;
  new.started_at := old.started_at;
  new.user_id := old.user_id;
  new.start_video_path := old.start_video_path;
  return new;
end $$;
drop trigger if exists guard_task_update on public.tasks;
create trigger guard_task_update before update on public.tasks
  for each row execute function public.guard_task_update();

create or replace function public.guard_task_insert()
returns trigger language plpgsql as $$
begin
  new.started_at := now();
  new.done_at := null;
  new.proof_video_path := null;
  return new;
end $$;
drop trigger if exists guard_task_insert on public.tasks;
create trigger guard_task_insert before insert on public.tasks
  for each row execute function public.guard_task_insert();

-- Файлы задачи: только из своей папки и только реально загруженные.
create or replace function public.guard_task_paths() returns trigger language plpgsql set search_path = '' as $body$
begin
  if new.start_video_path is not null and (tg_op = 'INSERT' or new.start_video_path is distinct from old.start_video_path) then
    if split_part(new.start_video_path, '/', 1) <> new.user_id::text or not exists (select 1 from storage.objects o where o.bucket_id = 'videos' and o.name = new.start_video_path) then
      raise exception 'Файл старта не найден в твоей папке';
    end if;
  end if;
  if new.proof_video_path is not null and (tg_op = 'INSERT' or new.proof_video_path is distinct from old.proof_video_path or (new.done_at is not null and old.done_at is null)) then
    if split_part(new.proof_video_path, '/', 1) <> new.user_id::text or not exists (select 1 from storage.objects o where o.bucket_id = 'videos' and o.name = new.proof_video_path) then
      raise exception 'Файл пруфа не найден в твоей папке';
    end if;
  end if;
  return new;
end $body$;
drop trigger if exists zz_guard_task_paths on public.tasks;
-- zz_: срабатывает после остальных триггеров и видит итоговые значения
create trigger zz_guard_task_paths before insert or update on public.tasks
  for each row execute function public.guard_task_paths();

-- ───────────── Правила доступа (RLS) ─────────────

alter table public.profiles enable row level security;
alter table public.tasks enable row level security;
alter table public.follows enable row level security;
alter table public.likes enable row level security;
alter table public.checkins enable row level security;
alter table public.backlog enable row level security;

-- Доступ к таблицам через API для вошедших пользователей.
-- Какие именно строки видны и меняются, решают правила RLS ниже.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.profiles, public.tasks, public.follows, public.likes, public.checkins, public.backlog to authenticated;
grant execute on function public.are_friends(uuid, uuid) to authenticated;

drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select to authenticated using (true);
drop policy if exists "profiles insert own" on public.profiles;
create policy "profiles insert own" on public.profiles for insert to authenticated with check (id = auth.uid());
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "tasks read" on public.tasks;
create policy "tasks read" on public.tasks for select to authenticated using (
  user_id = auth.uid()
  or visibility = 'public'
  or (visibility = 'friends' and public.are_friends(auth.uid(), user_id))
);
drop policy if exists "tasks insert own" on public.tasks;
create policy "tasks insert own" on public.tasks for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "tasks update own" on public.tasks;
create policy "tasks update own" on public.tasks for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "tasks delete own" on public.tasks;
create policy "tasks delete own" on public.tasks for delete to authenticated using (user_id = auth.uid());

drop policy if exists "follows read" on public.follows;
create policy "follows read" on public.follows for select to authenticated using (true);
drop policy if exists "follows own" on public.follows;
create policy "follows own" on public.follows for insert to authenticated with check (follower_id = auth.uid());
drop policy if exists "unfollow own" on public.follows;
create policy "unfollow own" on public.follows for delete to authenticated using (follower_id = auth.uid());

drop policy if exists "likes read" on public.likes;
create policy "likes read" on public.likes for select to authenticated using (true);
drop policy if exists "likes own" on public.likes;
create policy "likes own" on public.likes for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "unlike own" on public.likes;
create policy "unlike own" on public.likes for delete to authenticated using (user_id = auth.uid());

drop policy if exists "checkins own" on public.checkins;
create policy "checkins own" on public.checkins for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "backlog own" on public.backlog;
create policy "backlog own" on public.backlog for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ───────────── Хранилище видео ─────────────
-- Закрытое хранилище: видео можно посмотреть, только если видна сама задача
-- (например, задачи «только друзьям» не увидит посторонний даже по прямой ссылке).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('videos', 'videos', false, 15728640, array['video/webm', 'video/mp4', 'video/quicktime', 'image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "videos upload own" on storage.objects;
create policy "videos upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'videos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "videos read visible" on storage.objects;
create policy "videos read visible" on storage.objects for select to authenticated using (
  bucket_id = 'videos' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.tasks t where t.start_video_path = name or t.proof_video_path = name)
  )
);

drop policy if exists "videos delete own" on storage.objects;
create policy "videos delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'videos' and (storage.foldername(name))[1] = auth.uid()::text);
