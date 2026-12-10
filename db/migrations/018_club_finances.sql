
-- Migration 018: club financial accounts and balanced transaction ledger.
--
-- Balances are derived from ledger postings. No opening funds or currency
-- are assumed. Amounts are whole-number units until the game currency
-- is formally decided.
--
-- Convention: positive postings increase an account's balance;
-- negative postings decrease it. Every journal must sum to zero.

create table public.financial_accounts (
  id uuid primary key default gen_random_uuid(),
  account_type text not null
    check (account_type in ('club', 'system')),
  club_id uuid references public.clubs (id),
  code text not null,
  name text not null,
  created_at timestamptz not null default now(),

  check (
    (account_type = 'club' and club_id is not null)
    or
    (account_type = 'system' and club_id is null)
  )
);

create unique index financial_accounts_one_per_club
  on public.financial_accounts (club_id)
  where account_type = 'club';

create unique index financial_accounts_system_code_unique
  on public.financial_accounts (code)
  where account_type = 'system';

create table public.financial_transactions (
  id uuid primary key default gen_random_uuid(),
  transaction_key text not null unique,
  description text not null,
  source text not null,
  reference_id text,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.financial_postings (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null
    references public.financial_transactions (id) on delete restrict,
  account_id uuid not null
    references public.financial_accounts (id) on delete restrict,
  amount bigint not null check (amount <> 0),
  created_at timestamptz not null default now()
);

create index financial_postings_account_created
  on public.financial_postings (account_id, created_at desc);

create index financial_postings_transaction
  on public.financial_postings (transaction_id);

-- Validate the complete journal at transaction commit.
-- Checking the header as well prevents empty journals being committed.
create function public.check_financial_transaction_balance()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
declare
  v_transaction_id uuid;
  v_posting_count integer;
  v_total numeric;
begin
  if tg_table_name = 'financial_transactions' then
    v_transaction_id := coalesce(new.id, old.id);
  else
    v_transaction_id := coalesce(new.transaction_id, old.transaction_id);
  end if;

  select count(*), coalesce(sum(fp.amount), 0)
    into v_posting_count, v_total
  from public.financial_postings fp
  where fp.transaction_id = v_transaction_id;

  if v_posting_count < 2 or v_total <> 0 then
    raise exception
      'Financial transaction % must have at least two postings that balance to zero.',
      v_transaction_id;
  end if;

  return null;
end;
$$;

create constraint trigger financial_header_must_balance
after insert or update
on public.financial_transactions
deferrable initially deferred
for each row
execute function public.check_financial_transaction_balance();

create constraint trigger financial_postings_must_balance
after insert or update or delete
on public.financial_postings
deferrable initially deferred
for each row
execute function public.check_financial_transaction_balance();

-- Posted journals are append-only. Corrections must use a new
-- reversing transaction rather than editing historical entries.
create function public.reject_financial_history_mutation()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  raise exception
    'Financial history cannot be edited or deleted. Record a reversing transaction instead.';
end;
$$;

create trigger financial_transactions_append_only
before update or delete
on public.financial_transactions
for each row
execute function public.reject_financial_history_mutation();

create trigger financial_postings_append_only
before update or delete
on public.financial_postings
for each row
execute function public.reject_financial_history_mutation();

-- The balance is derived from the ledger, never manually edited.
create view public.club_financial_balances
with (security_invoker = true)
as
select
  fa.club_id,
  coalesce(sum(fp.amount), 0)::bigint as balance
from public.financial_accounts fa
left join public.financial_postings fp
  on fp.account_id = fa.id
where fa.account_type = 'club'
group by fa.club_id;

-- Managers may read financial records belonging to their currently
-- controlled club. Browser roles cannot create or alter ledger entries.
alter table public.financial_accounts enable row level security;
alter table public.financial_transactions enable row level security;
alter table public.financial_postings enable row level security;

create policy "Managers can read their club financial account"
on public.financial_accounts
for select
to authenticated
using (
  account_type = 'club'
  and exists (
    select 1
    from public.club_control cc
    where cc.club_id = financial_accounts.club_id
      and cc.controller_profile_id = (select auth.uid())
      and cc.state = 'human_active'
  )
);

create policy "Managers can read their club transactions"
on public.financial_transactions
for select
to authenticated
using (
  exists (
    select 1
    from public.financial_postings fp
    join public.financial_accounts fa
      on fa.id = fp.account_id
    join public.club_control cc
      on cc.club_id = fa.club_id
    where fp.transaction_id = financial_transactions.id
      and fa.account_type = 'club'
      and cc.controller_profile_id = (select auth.uid())
      and cc.state = 'human_active'
  )
);

create policy "Managers can read their club postings"
on public.financial_postings
for select
to authenticated
using (
  exists (
    select 1
    from public.financial_accounts fa
    join public.club_control cc
      on cc.club_id = fa.club_id
    where fa.id = financial_postings.account_id
      and fa.account_type = 'club'
      and cc.controller_profile_id = (select auth.uid())
      and cc.state = 'human_active'
  )
);

revoke all on public.financial_accounts
  from public, anon, authenticated;
revoke all on public.financial_transactions
  from public, anon, authenticated;
revoke all on public.financial_postings
  from public, anon, authenticated;

grant select on public.financial_accounts to authenticated;
grant select on public.financial_transactions to authenticated;
grant select on public.financial_postings to authenticated;
grant select on public.club_financial_balances to authenticated;

revoke all on function public.check_financial_transaction_balance()
  from public, anon, authenticated;

revoke all on function public.reject_financial_history_mutation()
  from public, anon, authenticated;

comment on table public.financial_accounts is
  'Club and system financial accounts. Club accounts are created during world initialisation.';

comment on table public.financial_transactions is
  'Append-only transaction headers for the double-entry financial ledger.';

comment on table public.financial_postings is
  'Append-only signed account postings. Each transaction must balance to zero.';

comment on view public.club_financial_balances is
  'Derived club account balances. No manually maintained balance or currency assumption is stored.';
