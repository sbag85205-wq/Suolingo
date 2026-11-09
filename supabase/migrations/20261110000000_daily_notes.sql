-- =====================================================================
-- 루틴 한줄평 (daily routine note) — one short note per person per KST day,
-- independent of the goal check and of the shared 오늘의 한마디
-- (daily_messages). Additive only: no existing table or row is touched.
-- =====================================================================

create table public.daily_notes (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles (id) on delete cascade,
  date       date not null default public.kst_today(),
  content    text not null check (char_length(btrim(content)) between 1 and 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, date)                                   -- one note per person per day
);
create index daily_notes_date_idx on public.daily_notes (date);

create trigger daily_notes_updated_at before update on public.daily_notes
  for each row execute function public.set_updated_at();

revoke all on public.daily_notes from anon, authenticated;
grant select on public.daily_notes to authenticated;
grant insert (owner_id, content) on public.daily_notes to authenticated;
grant update (content) on public.daily_notes to authenticated;
grant delete on public.daily_notes to authenticated;

alter table public.daily_notes enable row level security;

create policy "notes: read both" on public.daily_notes
  for select to authenticated using (public.is_couple_profile(owner_id));
create policy "notes: write mine, today only" on public.daily_notes
  for insert to authenticated
  with check (owner_id = public.my_profile_id() and date = public.kst_today());
create policy "notes: edit mine, today only" on public.daily_notes
  for update to authenticated
  using (owner_id = public.my_profile_id() and date = public.kst_today())
  with check (owner_id = public.my_profile_id() and date = public.kst_today());
create policy "notes: delete mine, today only" on public.daily_notes
  for delete to authenticated
  using (owner_id = public.my_profile_id() and date = public.kst_today());

-- Save (or clear, when empty) my note for today. Runs as the caller → RLS applies.
create or replace function public.save_note(p_content text)
returns public.daily_notes
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.daily_notes;
begin
  if public.my_profile_id() is null then
    raise exception 'not_member' using errcode = '42501';
  end if;

  if coalesce(btrim(p_content), '') = '' then
    delete from public.daily_notes
    where owner_id = public.my_profile_id() and date = public.kst_today();
    return null;
  end if;

  insert into public.daily_notes (owner_id, content)
  values (public.my_profile_id(), btrim(p_content))
  on conflict (owner_id, date) do update set content = excluded.content
  returning * into v_row;
  return v_row;
end $$;

revoke execute on function public.save_note(text) from public, anon;
grant execute on function public.save_note(text) to authenticated;

alter publication supabase_realtime add table public.daily_notes;
