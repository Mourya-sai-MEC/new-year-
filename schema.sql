create table public.worlds (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users(id),
  slug uuid not null unique,
  name text not null,
  message text not null default '',
  bridge text not null default '',
  audio_path text,
  photos jsonb not null default '[]',
  created_at timestamptz not null default now()
);
alter table public.worlds enable row level security;
create policy "owner manages worlds" on public.worlds for all to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());

-- Recipients can read one world only if they know its link
create function public.get_world(p_slug uuid) returns setof public.worlds
language sql security definer set search_path = public stable
as $$ select * from worlds where slug = p_slug $$;
grant execute on function public.get_world(uuid) to anon, authenticated;

insert into storage.buckets (id, name, public) values ('memories', 'memories', true);
create policy "owner uploads" on storage.objects for insert to authenticated
  with check (bucket_id = 'memories' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "owner reads" on storage.objects for select to authenticated
  using (bucket_id = 'memories' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "owner deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'memories' and (storage.foldername(name))[1] = auth.uid()::text);
