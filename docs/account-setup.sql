-- Unstruck accounts. Paste all of this into Supabase: SQL Editor, New query, Run. Running it twice does no harm.
-- Everybody can only reach their own rows and files. Limits keep the free plan (1 GB) big enough for many players.

create table if not exists public.saves (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  stars jsonb not null default '{}' check (length(stars::text) < 20000),
  songs jsonb not null default '[]' check (length(songs::text) < 80000),
  updated_at timestamptz not null default now()
);
create table if not exists public.recordings (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null check (id ~ '^[a-z0-9-]{4,40}$'),
  entry jsonb not null check (length(entry::text) < 800000),
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.saves enable row level security;
alter table public.recordings enable row level security;
revoke all on public.saves, public.recordings from anon;
grant select, insert, update, delete on public.saves, public.recordings to authenticated;

drop policy if exists "own saves" on public.saves;
create policy "own saves" on public.saves for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own recordings" on public.recordings;
create policy "own recordings" on public.recordings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Ten recordings for each player.
create or replace function public.limit_recordings() returns trigger language plpgsql set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.user_id::text, 0));
  if (select count(*) from public.recordings where user_id = new.user_id and id <> new.id) >= 10 then
    raise exception 'recordings_full';
  end if;
  return new;
end $$;
drop trigger if exists limit_recordings on public.recordings;
create trigger limit_recordings before insert on public.recordings for each row execute function public.limit_recordings();

-- The sound files: private, 5 MB each, and only for a recording that is in the list above.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recordings', 'recordings', false, 5242880, array['audio/webm', 'audio/mp4', 'audio/ogg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "add own sound" on storage.objects;
create policy "add own sound" on storage.objects for insert to authenticated with check (
  bucket_id = 'recordings' and exists (select 1 from public.recordings mine where mine.user_id = (select auth.uid()) and storage.objects.name = mine.user_id::text || '/' || mine.id));
drop policy if exists "hear own sound" on storage.objects;
create policy "hear own sound" on storage.objects for select to authenticated using (bucket_id = 'recordings' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "delete own sound" on storage.objects;
create policy "delete own sound" on storage.objects for delete to authenticated using (bucket_id = 'recordings' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Lets a player delete their own account from inside Unstruck.
create or replace function public.delete_me() returns void language sql security definer set search_path = '' as $$
  delete from auth.users where id = (select auth.uid());
$$;
revoke all on function public.delete_me() from public, anon;
grant execute on function public.delete_me() to authenticated;
