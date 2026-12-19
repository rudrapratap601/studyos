-- Run in a free Supabase project's SQL editor before deploying StudyOS.
-- Only the project administrator can add members. An Auth account alone confers no app access.
create table if not exists public.study_members (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table if not exists public.study_workspaces (
  user_id uuid primary key references public.study_members(user_id) on delete cascade,
  version integer not null check (version > 0),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) < 12000000)
);

alter table public.study_members enable row level security;
alter table public.study_workspaces enable row level security;
revoke all on public.study_members, public.study_workspaces from public, anon, authenticated;
grant select on public.study_members to authenticated;
grant select, insert, update (data, version) on public.study_workspaces to authenticated;

drop policy if exists "check own membership" on public.study_members;
create policy "check own membership" on public.study_members for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "private member workspaces" on public.study_workspaces; 
create policy "private member workspaces" on public.study_workspaces for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (
    select user_id from public.study_members where user_id = (select auth.uid())
  ));

-- After creating a user under Authentication, run the two lines below separately with their email:
-- insert into public.study_members (user_id)
-- select id from auth.users where lower(email) = lower('your-email@example.com') on conflict do nothing;
