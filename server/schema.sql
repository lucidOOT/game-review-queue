create table public.lucid_engine (
 id boolean primary key default true check(id), owner_id uuid not null references auth.users(id),
 bridge_digest text not null, rev bigint not null default 0, state jsonb not null default '{}', updated_at timestamptz not null default now());
create table public.lucid_board (id boolean primary key default true check(id), rev bigint not null default 0, board jsonb not null default '{}');
create table public.lucid_journal (id bigint generated always as identity primary key, stamp timestamptz not null default now(), kind text not null, detail jsonb not null);
alter table public.lucid_engine enable row level security;
alter table public.lucid_board enable row level security;
alter table public.lucid_journal enable row level security;
revoke all on public.lucid_board,public.lucid_engine,public.lucid_journal from public,anon,authenticated;
grant select on public.lucid_board to anon,authenticated;
grant all on public.lucid_board,public.lucid_engine,public.lucid_journal to service_role;
create policy read_lucid_board on public.lucid_board for select to anon,authenticated using(true);
alter publication supabase_realtime add table public.lucid_board;
insert into public.lucid_board(id) values(true);
insert into public.lucid_engine(owner_id,bridge_digest) values ((select id from auth.users where not is_anonymous and email_confirmed_at is not null),'BRIDGE_DIGEST');
create or replace function public.lucid_commit(expected bigint, next_state jsonb, next_board jsonb, records jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 update public.lucid_engine set rev=rev+1,state=next_state,updated_at=now() where id=true and rev=expected;
 if not found then return false; end if;
 update public.lucid_board set rev=expected+1,board=next_board where id=true;
 insert into public.lucid_journal(kind,detail) select item->>'kind',item from jsonb_array_elements(records) item;
 return true;
end; $$;
revoke all on function public.lucid_commit(bigint,jsonb,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.lucid_commit(bigint,jsonb,jsonb,jsonb) to service_role;
create function public.lucid_clock() returns bigint language sql volatile security invoker set search_path='' as $$select (extract(epoch from clock_timestamp())*1000)::bigint$$;
grant execute on function public.lucid_clock() to anon,authenticated;
