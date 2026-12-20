// The database update the DSA system needs. The same text is part of supabase.sql (a test keeps them identical),
// and the app shows it when a signed-in member's database does not have the table yet.
export const recordsSql = `-- StudyOS DSA records: one row per problem, attempt, note and so on. Safe to run more than once.
create table if not exists public.study_records (
  user_id uuid not null references public.study_members(user_id) on delete cascade,
  kind text not null check (kind ~ '^[a-z]{2,24}$'),
  id text not null check (id ~ '^[a-zA-Z0-9_-]{1,100}$'),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) < 2000000),
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, id)
);
create index if not exists study_records_recent on public.study_records (user_id, updated_at desc);

create or replace function public.study_records_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.study_records_touch() from public, anon, authenticated;
drop trigger if exists study_records_touch on public.study_records;
create trigger study_records_touch before insert or update on public.study_records
  for each row execute function public.study_records_touch();

alter table public.study_records enable row level security;
revoke all on public.study_records from public, anon, authenticated;
grant select, insert, update, delete on public.study_records to authenticated;

drop policy if exists "private member records" on public.study_records;
create policy "private member records" on public.study_records for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (
    select user_id from public.study_members where user_id = (select auth.uid())
  ));
notify pgrst, 'reload schema';
`;
