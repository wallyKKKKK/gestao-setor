begin;

-- Older permissive profile policies coexist with the admin policy. Guard the fields used for authorization.
create function public.guard_profile_access_fields()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated')
    and row(old.role, old.sector, old.is_active, old.account_status)
      is distinct from row(new.role, new.sector, new.is_active, new.account_status)
    and not public.current_user_is_admin() then
    raise exception 'Somente administradores podem alterar campos de acesso' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger profile_access_fields_guard before update of role, sector, is_active, account_status on public.profiles
for each row execute function public.guard_profile_access_fields();
revoke all on function public.guard_profile_access_fields() from public, anon, authenticated;

create table public.supplier_shortages (
  id uuid primary key default gen_random_uuid(),
  sector text not null,
  created_by uuid references auth.users(id) on delete set null,
  created_by_name text not null,
  created_at timestamptz not null default now(),
  occurred_at timestamptz not null,
  product_id uuid references public.reallocation_products(id) on delete set null,
  product_name text not null check (length(btrim(product_name)) between 1 and 300),
  product_code text not null default '' check (length(product_code) <= 64),
  product_ean text not null default '' check (length(product_ean) <= 32),
  product_search text generated always as (product_name || ' ' || product_code || ' ' || product_ean) stored,
  supplier text not null check (length(btrim(supplier)) between 1 and 200),
  requested integer not null check (requested > 0),
  confirmed integer not null check (confirmed >= 0 and confirmed < requested),
  missing integer generated always as (requested - confirmed) stored,
  reason text not null default '' check (length(reason) <= 500),
  order_reference text not null default '' check (length(order_reference) <= 100)
);

create index supplier_shortages_sector_date_idx on public.supplier_shortages (sector, occurred_at desc, id desc);
create index supplier_shortages_date_idx on public.supplier_shortages (occurred_at desc, id desc);
create index supplier_shortages_author_idx on public.supplier_shortages (created_by);
create index supplier_shortages_product_idx on public.supplier_shortages (product_id);

create function public.set_supplier_shortage_identity()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  select p.id, coalesce(nullif(btrim(p.full_name), ''), 'Usuario'), coalesce(nullif(btrim(p.sector), ''), 'Geral')
    into new.created_by, new.created_by_name, new.sector
  from public.profiles p
  where p.id = (select auth.uid()) and p.is_active and p.account_status = 'approved';
  if not found then
    raise exception 'Perfil sem acesso ao historico de rupturas' using errcode = '42501';
  end if;
  if new.product_id is not null then
    select p.description, p.erp_code, p.ean into new.product_name, new.product_code, new.product_ean
    from public.reallocation_products p where p.id = new.product_id;
    if not found then raise exception 'Produto nao encontrado' using errcode = '23503'; end if;
  end if;
  return new;
end;
$$;

create trigger supplier_shortage_identity before insert on public.supplier_shortages
for each row execute function public.set_supplier_shortage_identity();
revoke all on function public.set_supplier_shortage_identity() from public, anon, authenticated;

alter table public.supplier_shortages enable row level security;
revoke all on public.supplier_shortages from public, anon, authenticated;
grant select on public.supplier_shortages to authenticated;
grant insert (occurred_at, product_id, product_name, product_code, product_ean, supplier, requested, confirmed, reason, order_reference)
  on public.supplier_shortages to authenticated;

create policy supplier_shortages_read on public.supplier_shortages for select to authenticated using (
  exists (select 1 from public.profiles p where p.id = (select auth.uid())
    and p.is_active and p.account_status = 'approved'
    and (p.role = 'admin' or supplier_shortages.sector = coalesce(nullif(btrim(p.sector), ''), 'Geral')))
);

create policy supplier_shortages_insert on public.supplier_shortages for insert to authenticated with check (
  created_by = (select auth.uid()) and exists (select 1 from public.profiles p where p.id = (select auth.uid())
    and p.is_active and p.account_status = 'approved'
    and supplier_shortages.sector = coalesce(nullif(btrim(p.sector), ''), 'Geral'))
);

alter table public.sidebar_preferences drop constraint sidebar_preferences_sections_valid;
alter table public.sidebar_preferences add constraint sidebar_preferences_sections_valid check (
  cardinality(sections) <= 16 and sections <@ array['TAREFAS','REUNIAO','NOTAS','FERRAMENTAS','COMPRAS_IA','COTACOES','CADASTROS','ESTOQUE_ERP','PRECIFICACAO','PRE_VENCIDOS','PRAZOS','TRANSPORTE','BALACUBACO','AUDITORIA','USUARIOS','RUPTURAS']::text[]
) not valid;

commit;
