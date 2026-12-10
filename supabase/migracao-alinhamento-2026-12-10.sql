-- ============================================================
-- EduConecta GPPE — Migração de alinhamento banco x código
-- Data: 2026-12-10
-- Autorização: Ronaldo autorizou resolver no Supabase sem apagar nada.
--
-- SEGURANÇA / IDEMPOTÊNCIA
-- * Sem DROP TABLE, sem DELETE, sem TRUNCATE.
-- * Tabelas existentes são mantidas; apenas CREATE TABLE IF NOT EXISTS
--   e ADD COLUMN IF NOT EXISTS para colunas esperadas pelo código.
-- * Políticas RLS das tabelas-alvo e de storage.objects são recriadas
--   (drop policy + create policy): isso não apaga dados, mas substitui
--   políticas permissivas antigas (ex.: papel public/anon) pelas do código.
-- * Views v_* são recriadas (drop view + create view): view não guarda dados.
-- * Seed de escolas do schema.sql foi EXCLUÍDO (INEPs 521000xx fictícios).
-- * Seeds incluídos são apenas estruturais: período 2026 e programas financeiros.
-- * Se der erro de "new enum value" (funcionario_escola recém-adicionado),
--   rode o arquivo de novo: ele é idempotente.
-- * NÃO promove nenhum usuário a admin. Ver bloco comentado no final.
-- ============================================================

create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto";

-- Enums (criação idempotente + valores que podem faltar)
do $$ begin create type public.user_role as enum ('admin_sme','tecnico_gppe','gestor_escolar','conselho_escolar','funcionario_escola');
exception when duplicate_object then null; end $$;
do $$ begin create type public.workflow_status as enum ('regular','atencao','pendente','vencido');
exception when duplicate_object then null; end $$;
do $$ begin create type public.school_type as enum ('escola','creche','cemei','conveniada');
exception when duplicate_object then null; end $$;
do $$ begin create type public.alert_severity as enum ('alta','media','baixa');
exception when duplicate_object then null; end $$;
alter type public.user_role add value if not exists 'admin_sme';
alter type public.user_role add value if not exists 'tecnico_gppe';
alter type public.user_role add value if not exists 'gestor_escolar';
alter type public.user_role add value if not exists 'conselho_escolar';
alter type public.user_role add value if not exists 'funcionario_escola';

-- Pré-checagem de tipos em tabelas que já existem com o mesmo nome.
-- Se uma coluna crítica existir com tipo incompatível, para ANTES de alterar
-- e avisa qual é, em vez de falhar no meio das políticas/views.
do $$
declare r record; v_type text;
begin
  for r in select * from (values
    ('accountabilities','id','uuid'),('accountabilities','school_unit_id','uuid'),
    ('accountabilities','resource_transfer_id','uuid'),('accountabilities','due_date','date'),
    ('alerts','id','uuid'),('alerts','school_unit_id','uuid'),('alerts','due_date','date'),
    ('council_members','id','uuid'),('council_members','council_id','uuid'),
    ('documents','id','uuid'),('documents','school_unit_id','uuid'),
    ('documents','accountability_id','uuid'),('documents','uploaded_by','uuid'),
    ('financial_movements','id','uuid'),('financial_movements','allocation_id','uuid'),
    ('financial_movements','plan_item_id','uuid'),('financial_movements','supplier_id','uuid'),
    ('financial_movements','amount','numeric'),('financial_movements','issued_at','date'),
    ('financial_movements','paid_at','date')
  ) as t(tbl,col,expected) loop
    select data_type into v_type from information_schema.columns
     where table_schema='public' and table_name=r.tbl and column_name=r.col;
    if v_type is not null and v_type <> r.expected
       and not (r.expected='numeric' and v_type in ('integer','bigint','double precision','real')) then
      raise exception 'Coluna %.% existe com tipo % (esperado %). Migração interrompida sem alterações nesta etapa; revisar manualmente.',
        r.tbl, r.col, v_type, r.expected;
    end if;
  end loop;
end $$;

-- Remove políticas antigas das tabelas-alvo (somente políticas, sem dados)
do $$
declare r record;
begin
  for r in select schemaname, tablename, policyname from pg_policies
   where (schemaname='public' and tablename in (
     'profiles','school_units','school_councils','resource_transfers','accountabilities',
     'documents','alerts','council_members','council_required_documents','council_regularities',
     'financial_periods','financial_programs','financial_allocations','financial_plan_items',
     'financial_suppliers','financial_movements','financial_documents',
     'financial_accountability_reports','financial_alerts','audit_logs','notifications',
     'system_settings','feature_flags','gppe_financial_control_sync'))
      or (schemaname='storage' and tablename='objects')
  loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

-- Views serão recriadas mais abaixo (view não contém dados)
drop view if exists public.v_controle_financeiro_original_like;
drop view if exists public.v_ranking_saldos_parados;
drop view if exists public.v_conselhos_situacao;
drop view if exists public.v_financial_summary;
drop view if exists public.v_dashboard_sme;

-- Colunas esperadas pelo código em tabelas que JÁ existem com o mesmo nome
-- (accountabilities, alerts, council_members, documents, financial_movements,
--  gppe_financial_control_sync). Sem FK aqui: FKs são adicionadas no final,
--  de forma condicional, depois que as tabelas referenciadas existem.
do $$
begin
  if to_regclass('public.accountabilities') is not null then
    alter table public.accountabilities
      add column if not exists resource_transfer_id uuid,
      add column if not exists school_unit_id uuid,
      add column if not exists reference_period text,
      add column if not exists due_date date,
      add column if not exists submitted_at date,
      add column if not exists approved_at date,
      add column if not exists status public.workflow_status default 'pendente',
      add column if not exists technical_opinion text,
      add column if not exists created_at timestamptz default now();
  end if;
  if to_regclass('public.alerts') is not null then
    alter table public.alerts
      add column if not exists school_unit_id uuid,
      add column if not exists title text,
      add column if not exists description text,
      add column if not exists severity public.alert_severity default 'media',
      add column if not exists due_date date,
      add column if not exists resolved_at timestamptz,
      add column if not exists created_at timestamptz default now();
  end if;
  if to_regclass('public.council_members') is not null then
    -- União das duas definições do repositório (2026-05-23 e 2026-06-01)
    alter table public.council_members
      add column if not exists council_id uuid,
      add column if not exists full_name text,
      add column if not exists name text,
      add column if not exists cpf text,
      add column if not exists rg text,
      add column if not exists role text,
      add column if not exists segment text,
      add column if not exists role_in_council text default 'membro',
      add column if not exists phone text,
      add column if not exists email text,
      add column if not exists address text,
      add column if not exists is_active boolean default true,
      add column if not exists created_at timestamptz default now(),
      add column if not exists updated_at timestamptz default now();
  end if;
  if to_regclass('public.documents') is not null then
    alter table public.documents
      add column if not exists school_unit_id uuid,
      add column if not exists accountability_id uuid,
      add column if not exists uploaded_by uuid,
      add column if not exists title text,
      add column if not exists category text,
      add column if not exists storage_path text,
      add column if not exists mime_type text,
      add column if not exists file_size bigint,
      add column if not exists created_at timestamptz default now();
  end if;
  if to_regclass('public.financial_movements') is not null then
    alter table public.financial_movements
      add column if not exists allocation_id uuid,
      add column if not exists plan_item_id uuid,
      add column if not exists supplier_id uuid,
      add column if not exists movement_type text default 'compra',
      add column if not exists document_number text,
      add column if not exists issued_at date,
      add column if not exists paid_at date,
      add column if not exists amount numeric(14,2) default 0,
      add column if not exists payment_method text,
      add column if not exists status text default 'pendente',
      add column if not exists description text,
      add column if not exists created_at timestamptz default now();
  end if;
  if to_regclass('public.gppe_financial_control_sync') is not null then
    alter table public.gppe_financial_control_sync
      add column if not exists unit_name text,
      add column if not exists payload jsonb default '{}'::jsonb,
      add column if not exists updated_by text,
      add column if not exists updated_at timestamptz default now();
  end if;
end $$;

-- ============================================================
-- PARTE 1: schema.sql do repositório (adaptado, sem seed de escolas)
-- ============================================================
create extension if not exists "uuid-ossp";


create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role public.user_role not null default 'gestor_escolar',
  school_unit_id uuid,
  phone text,
  created_at timestamptz not null default now()
);

create table if not exists public.school_units (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  inep text unique,
  type public.school_type not null default 'escola',
  district text,
  address text,
  manager_name text,
  phone text,
  email text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

do $$ begin
  alter table public.profiles
    add constraint profiles_school_unit_id_fkey foreign key (school_unit_id) references public.school_units(id);
exception when duplicate_object then null; end $$;

create table if not exists public.school_councils (
  id uuid primary key default uuid_generate_v4(),
  school_unit_id uuid not null references public.school_units(id) on delete cascade,
  president_name text not null,
  vice_president_name text,
  mandate_start date not null,
  mandate_end date not null,
  members_count integer not null default 0,
  status public.workflow_status not null default 'regular',
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.resource_transfers (
  id uuid primary key default uuid_generate_v4(),
  school_unit_id uuid not null references public.school_units(id) on delete cascade,
  program text not null,
  source text,
  amount numeric(14,2) not null default 0,
  released_at date not null,
  balance numeric(14,2) not null default 0,
  status public.workflow_status not null default 'regular',
  created_at timestamptz not null default now()
);

create table if not exists public.accountabilities (
  id uuid primary key default uuid_generate_v4(),
  resource_transfer_id uuid references public.resource_transfers(id) on delete set null,
  school_unit_id uuid not null references public.school_units(id) on delete cascade,
  reference_period text not null,
  due_date date not null,
  submitted_at date,
  approved_at date,
  status public.workflow_status not null default 'pendente',
  technical_opinion text,
  created_at timestamptz not null default now()
);

create table if not exists public.documents (
  id uuid primary key default uuid_generate_v4(),
  school_unit_id uuid references public.school_units(id) on delete cascade,
  accountability_id uuid references public.accountabilities(id) on delete cascade,
  uploaded_by uuid references public.profiles(id) on delete set null,
  title text not null,
  category text not null,
  storage_path text not null,
  mime_type text,
  file_size bigint,
  created_at timestamptz not null default now()
);

create table if not exists public.alerts (
  id uuid primary key default uuid_generate_v4(),
  school_unit_id uuid references public.school_units(id) on delete cascade,
  title text not null,
  description text not null,
  severity public.alert_severity not null default 'media',
  due_date date,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.school_units enable row level security;
alter table public.school_councils enable row level security;
alter table public.resource_transfers enable row level security;
alter table public.accountabilities enable row level security;
alter table public.documents enable row level security;
alter table public.alerts enable row level security;

alter table public.profiles
  add column if not exists access_status text not null default 'pendente',
  add column if not exists access_requested_at timestamptz default now(),
  add column if not exists approved_at timestamptz,
  add column if not exists approved_by uuid references public.profiles(id) on delete set null;

create or replace function public.current_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and coalesce(access_status, 'aprovado') = 'aprovado'
$$;

create or replace function public.current_school_unit_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select school_unit_id from public.profiles where id = auth.uid() and coalesce(access_status, 'aprovado') = 'aprovado'
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    coalesce((new.raw_user_meta_data->>'role')::public.user_role, 'gestor_escolar')
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles
  add column if not exists access_status text not null default 'aprovado',
  add column if not exists access_requested_at timestamptz default now(),
  add column if not exists approved_at timestamptz,
  add column if not exists approved_by uuid references public.profiles(id) on delete set null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_access_status_check'
  ) then
    alter table public.profiles
      add constraint profiles_access_status_check
      check (access_status in ('pendente', 'aprovado', 'bloqueado')) not valid;
  end if;
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_school uuid;
begin
  select id into selected_school
  from public.school_units
  where name = new.raw_user_meta_data->>'selected_school_name'
  limit 1;

  insert into public.profiles (id, full_name, role, school_unit_id, phone, access_status, access_requested_at)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    coalesce((new.raw_user_meta_data->>'role')::public.user_role, 'gestor_escolar'),
    selected_school,
    nullif(new.raw_user_meta_data->>'phone', ''),
    coalesce(new.raw_user_meta_data->>'access_status', 'pendente'),
    now()
  )
  on conflict (id) do update set
    full_name = excluded.full_name,
    role = excluded.role,
    school_unit_id = coalesce(excluded.school_unit_id, public.profiles.school_unit_id),
    phone = excluded.phone,
    access_status = excluded.access_status;
  return new;
end;
$$;

drop policy if exists "profiles_select_own_or_staff" on public.profiles;
create policy "profiles_select_own_or_staff" on public.profiles
for select using (
  id = auth.uid() or public.current_role() in ('admin_sme', 'tecnico_gppe')
);

drop policy if exists "profiles_admin_write" on public.profiles;
create policy "profiles_admin_write" on public.profiles
for all using (public.current_role() = 'admin_sme')
with check (public.current_role() = 'admin_sme');

drop policy if exists "school_units_select_by_role" on public.school_units;
create policy "school_units_select_by_role" on public.school_units
for select using (
  public.current_role() in ('admin_sme', 'tecnico_gppe')
  or id = public.current_school_unit_id()
);

drop policy if exists "school_units_staff_write" on public.school_units;
create policy "school_units_staff_write" on public.school_units
for all using (public.current_role() in ('admin_sme', 'tecnico_gppe'))
with check (public.current_role() in ('admin_sme', 'tecnico_gppe'));

drop policy if exists "councils_select_by_role" on public.school_councils;
create policy "councils_select_by_role" on public.school_councils
for select using (
  public.current_role() in ('admin_sme', 'tecnico_gppe')
  or school_unit_id = public.current_school_unit_id()
);

drop policy if exists "councils_staff_write" on public.school_councils;
create policy "councils_staff_write" on public.school_councils
for all using (public.current_role() in ('admin_sme', 'tecnico_gppe'))
with check (public.current_role() in ('admin_sme', 'tecnico_gppe'));

drop policy if exists "resources_select_by_role" on public.resource_transfers;
create policy "resources_select_by_role" on public.resource_transfers
for select using (
  public.current_role() in ('admin_sme', 'tecnico_gppe')
  or school_unit_id = public.current_school_unit_id()
);

drop policy if exists "resources_staff_write" on public.resource_transfers;
create policy "resources_staff_write" on public.resource_transfers
for all using (public.current_role() in ('admin_sme', 'tecnico_gppe'))
with check (public.current_role() in ('admin_sme', 'tecnico_gppe'));

drop policy if exists "accountability_select_by_role" on public.accountabilities;
create policy "accountability_select_by_role" on public.accountabilities
for select using (
  public.current_role() in ('admin_sme', 'tecnico_gppe')
  or school_unit_id = public.current_school_unit_id()
);

drop policy if exists "accountability_write_by_role" on public.accountabilities;
create policy "accountability_write_by_role" on public.accountabilities
for all using (
  public.current_role() in ('admin_sme', 'tecnico_gppe')
  or school_unit_id = public.current_school_unit_id()
)
with check (
  public.current_role() in ('admin_sme', 'tecnico_gppe')
  or school_unit_id = public.current_school_unit_id()
);

drop policy if exists "documents_select_by_role" on public.documents;
create policy "documents_select_by_role" on public.documents
for select using (
  public.current_role() in ('admin_sme', 'tecnico_gppe')
  or school_unit_id = public.current_school_unit_id()
);

drop policy if exists "documents_insert_by_role" on public.documents;
create policy "documents_insert_by_role" on public.documents
for insert with check (
  public.current_role() in ('admin_sme', 'tecnico_gppe')
  or school_unit_id = public.current_school_unit_id()
);

drop policy if exists "alerts_select_by_role" on public.alerts;
create policy "alerts_select_by_role" on public.alerts
for select using (
  public.current_role() in ('admin_sme', 'tecnico_gppe')
  or school_unit_id = public.current_school_unit_id()
  or school_unit_id is null
);

drop policy if exists "alerts_staff_write" on public.alerts;
create policy "alerts_staff_write" on public.alerts
for all using (public.current_role() in ('admin_sme', 'tecnico_gppe'))
with check (public.current_role() in ('admin_sme', 'tecnico_gppe'));

-- ============================================================
-- PARTE 2: updates do repositório (conselhos, financeiro, auditoria, sync)
-- ============================================================
alter table public.school_councils
  add column if not exists cnpj text,
  add column if not exists assembly_date date,
  add column if not exists student_count integer,
  add column if not exists class_count integer,
  add column if not exists expected_members_count integer,
  add column if not exists election_notice_date date,
  add column if not exists election_date date,
  add column if not exists possession_date date,
  add column if not exists reelection_count integer default 0,
  add column if not exists registry_date date,
  add column if not exists registry_number text;

create table if not exists public.council_members (
  id uuid primary key default uuid_generate_v4(),
  council_id uuid not null references public.school_councils(id) on delete cascade,
  full_name text not null,
  cpf text,
  rg text,
  role text not null,
  segment text,
  phone text,
  email text,
  address text,
  created_at timestamptz not null default now()
);

create table if not exists public.council_required_documents (
  id uuid primary key default uuid_generate_v4(),
  council_id uuid not null references public.school_councils(id) on delete cascade,
  document_type text not null,
  required boolean not null default true,
  document_id uuid references public.documents(id) on delete set null,
  status public.workflow_status not null default 'pendente',
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.council_regularities (
  id uuid primary key default uuid_generate_v4(),
  council_id uuid not null references public.school_councils(id) on delete cascade,
  item text not null,
  status public.workflow_status not null default 'pendente',
  due_date date,
  notes text,
  created_at timestamptz not null default now()
);

alter table public.council_members enable row level security;
alter table public.council_required_documents enable row level security;
alter table public.council_regularities enable row level security;

drop policy if exists "council_members_select_by_role" on public.council_members;
create policy "council_members_select_by_role" on public.council_members
for select using (
  public.current_role() in ('admin_sme', 'tecnico_gppe')
  or exists (
    select 1
    from public.school_councils c
    where c.id = council_id
      and c.school_unit_id = public.current_school_unit_id()
  )
);

drop policy if exists "council_members_staff_write" on public.council_members;
create policy "council_members_staff_write" on public.council_members
for all using (public.current_role() in ('admin_sme', 'tecnico_gppe'))
with check (public.current_role() in ('admin_sme', 'tecnico_gppe'));

drop policy if exists "council_required_documents_select_by_role" on public.council_required_documents;
create policy "council_required_documents_select_by_role" on public.council_required_documents
for select using (
  public.current_role() in ('admin_sme', 'tecnico_gppe')
  or exists (
    select 1
    from public.school_councils c
    where c.id = council_id
      and c.school_unit_id = public.current_school_unit_id()
  )
);

drop policy if exists "council_required_documents_staff_write" on public.council_required_documents;
create policy "council_required_documents_staff_write" on public.council_required_documents
for all using (public.current_role() in ('admin_sme', 'tecnico_gppe'))
with check (public.current_role() in ('admin_sme', 'tecnico_gppe'));

drop policy if exists "council_regularities_select_by_role" on public.council_regularities;
create policy "council_regularities_select_by_role" on public.council_regularities
for select using (
  public.current_role() in ('admin_sme', 'tecnico_gppe')
  or exists (
    select 1
    from public.school_councils c
    where c.id = council_id
      and c.school_unit_id = public.current_school_unit_id()
  )
);

drop policy if exists "council_regularities_staff_write" on public.council_regularities;
create policy "council_regularities_staff_write" on public.council_regularities
for all using (public.current_role() in ('admin_sme', 'tecnico_gppe'))
with check (public.current_role() in ('admin_sme', 'tecnico_gppe'));

-- União de colunas de council_members (definições 2026-05-23 + 2026-06-01)
alter table public.council_members
  add column if not exists full_name text,
  add column if not exists name text,
  add column if not exists rg text,
  add column if not exists role text,
  add column if not exists role_in_council text default 'membro',
  add column if not exists address text,
  add column if not exists is_active boolean default true,
  add column if not exists updated_at timestamptz default now();


-- Migration: controle financeiro GPPE
-- Data: 2026-05-31
-- Objetivo: criar uma estrutura parecida com a planilha original de controle financeiro,
-- mas normalizada para uso no Supabase.

create extension if not exists "uuid-ossp";

do $$
begin
  create type public.financial_resource_type as enum ('custeio', 'capital', 'outros');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.financial_allocation_status as enum ('regular', 'atencao', 'pendente', 'vencido', 'encerrado');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.financial_item_status as enum ('planejado', 'aprovado', 'comprado', 'cancelado');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.financial_movement_type as enum ('compra', 'pagamento', 'devolucao', 'ajuste', 'cancelamento');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.financial_report_status as enum ('pendente', 'em_analise', 'aprovado', 'reprovado', 'vencido');
exception
  when duplicate_object then null;
end $$;

create table if not exists public.financial_periods (
  id uuid primary key default uuid_generate_v4(),
  year integer not null,
  label text not null,
  starts_at date,
  ends_at date,
  status text not null default 'ativo',
  notes text,
  created_at timestamptz not null default now(),
  unique (year, label)
);

create table if not exists public.financial_programs (
  id uuid primary key default uuid_generate_v4(),
  code text not null unique,
  name text not null,
  source text,
  description text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.financial_allocations (
  id uuid primary key default uuid_generate_v4(),
  school_unit_id uuid not null references public.school_units(id) on delete cascade,
  program_id uuid references public.financial_programs(id) on delete set null,
  period_id uuid references public.financial_periods(id) on delete set null,
  resource_type public.financial_resource_type not null default 'custeio',
  planned_amount numeric(14,2) not null default 0,
  received_amount numeric(14,2) not null default 0,
  released_at date,
  current_balance numeric(14,2) not null default 0,
  status public.financial_allocation_status not null default 'regular',
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.financial_plan_items (
  id uuid primary key default uuid_generate_v4(),
  allocation_id uuid not null references public.financial_allocations(id) on delete cascade,
  item_name text not null,
  category text,
  quantity numeric(14,3) not null default 0,
  unit_label text,
  unit_price numeric(14,2) not null default 0,
  planned_total numeric(14,2) generated always as (round((quantity * unit_price)::numeric, 2)) stored,
  priority text,
  status public.financial_item_status not null default 'planejado',
  source_observation text,
  created_at timestamptz not null default now()
);

create table if not exists public.financial_suppliers (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  cnpj text,
  cpf text,
  category text,
  phone text,
  email text,
  address text,
  bank_name text,
  agency text,
  account_number text,
  pix_key text,
  notes text,
  created_at timestamptz not null default now(),
  constraint financial_suppliers_document_check check (
    cnpj is not null or cpf is not null or name is not null
  )
);

create table if not exists public.financial_movements (
  id uuid primary key default uuid_generate_v4(),
  allocation_id uuid not null references public.financial_allocations(id) on delete cascade,
  plan_item_id uuid references public.financial_plan_items(id) on delete set null,
  supplier_id uuid references public.financial_suppliers(id) on delete set null,
  movement_type public.financial_movement_type not null default 'compra',
  document_number text,
  issued_at date,
  paid_at date,
  amount numeric(14,2) not null default 0,
  payment_method text,
  status text not null default 'pendente',
  description text,
  created_at timestamptz not null default now()
);

create table if not exists public.financial_documents (
  id uuid primary key default uuid_generate_v4(),
  school_unit_id uuid not null references public.school_units(id) on delete cascade,
  allocation_id uuid references public.financial_allocations(id) on delete set null,
  movement_id uuid references public.financial_movements(id) on delete set null,
  document_id uuid references public.documents(id) on delete set null,
  category text not null,
  title text not null,
  document_number text,
  storage_path text,
  mime_type text,
  file_size bigint,
  document_date date,
  competence text,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.financial_accountability_reports (
  id uuid primary key default uuid_generate_v4(),
  school_unit_id uuid not null references public.school_units(id) on delete cascade,
  program_id uuid references public.financial_programs(id) on delete set null,
  period_id uuid references public.financial_periods(id) on delete set null,
  reference text not null,
  due_date date not null,
  submitted_at date,
  status public.financial_report_status not null default 'pendente',
  planned_amount numeric(14,2) not null default 0,
  executed_amount numeric(14,2) not null default 0,
  balance numeric(14,2) not null default 0,
  technical_opinion text,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.financial_alerts (
  id uuid primary key default uuid_generate_v4(),
  school_unit_id uuid references public.school_units(id) on delete cascade,
  program_id uuid references public.financial_programs(id) on delete set null,
  period_id uuid references public.financial_periods(id) on delete set null,
  title text not null,
  description text not null,
  severity public.alert_severity not null default 'media',
  due_date date,
  status text not null default 'aberto',
  resolved_at timestamptz,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists financial_periods_year_idx on public.financial_periods(year);
create index if not exists financial_programs_code_idx on public.financial_programs(code);
create index if not exists financial_allocations_school_idx on public.financial_allocations(school_unit_id);
create index if not exists financial_allocations_program_idx on public.financial_allocations(program_id);
create index if not exists financial_allocations_period_idx on public.financial_allocations(period_id);
create index if not exists financial_allocations_type_idx on public.financial_allocations(resource_type);
create index if not exists financial_plan_items_allocation_idx on public.financial_plan_items(allocation_id);
create index if not exists financial_plan_items_status_idx on public.financial_plan_items(status);
create index if not exists financial_movements_allocation_idx on public.financial_movements(allocation_id);
create index if not exists financial_movements_item_idx on public.financial_movements(plan_item_id);
create index if not exists financial_movements_paid_at_idx on public.financial_movements(paid_at);
create index if not exists financial_documents_school_idx on public.financial_documents(school_unit_id);
create index if not exists financial_documents_allocation_idx on public.financial_documents(allocation_id);
create index if not exists financial_reports_school_idx on public.financial_accountability_reports(school_unit_id);
create index if not exists financial_reports_due_date_idx on public.financial_accountability_reports(due_date);
create index if not exists financial_alerts_school_idx on public.financial_alerts(school_unit_id);
create index if not exists financial_alerts_due_date_idx on public.financial_alerts(due_date);

alter table public.financial_periods enable row level security;
alter table public.financial_programs enable row level security;
alter table public.financial_allocations enable row level security;
alter table public.financial_plan_items enable row level security;
alter table public.financial_suppliers enable row level security;
alter table public.financial_movements enable row level security;
alter table public.financial_documents enable row level security;
alter table public.financial_accountability_reports enable row level security;
alter table public.financial_alerts enable row level security;

drop policy if exists "financial_periods_select_authenticated" on public.financial_periods;
create policy "financial_periods_select_authenticated" on public.financial_periods
for select using (auth.role() = 'authenticated');

drop policy if exists "financial_periods_staff_write" on public.financial_periods;
create policy "financial_periods_staff_write" on public.financial_periods
for all using (public.current_role() in ('admin_sme', 'tecnico_gppe'))
with check (public.current_role() in ('admin_sme', 'tecnico_gppe'));

drop policy if exists "financial_programs_select_authenticated" on public.financial_programs;
create policy "financial_programs_select_authenticated" on public.financial_programs
for select using (auth.role() = 'authenticated');

drop policy if exists "financial_programs_staff_write" on public.financial_programs;
create policy "financial_programs_staff_write" on public.financial_programs
for all using (public.current_role() in ('admin_sme', 'tecnico_gppe'))
with check (public.current_role() in ('admin_sme', 'tecnico_gppe'));

drop policy if exists "financial_allocations_select_by_role" on public.financial_allocations;
create policy "financial_allocations_select_by_role" on public.financial_allocations
for select using (
  public.current_role() in ('admin_sme', 'tecnico_gppe')
  or school_unit_id = public.current_school_unit_id()
);

drop policy if exists "financial_allocations_staff_write" on public.financial_allocations;
create policy "financial_allocations_staff_write" on public.financial_allocations
for all using (public.current_role() in ('admin_sme', 'tecnico_gppe'))
with check (public.current_role() in ('admin_sme', 'tecnico_gppe'));

drop policy if exists "financial_plan_items_select_by_role" on public.financial_plan_items;
create policy "financial_plan_items_select_by_role" on public.financial_plan_items
for select using (
  exists (
    select 1
    from public.financial_allocations allocation
    where allocation.id = financial_plan_items.allocation_id
      and (
        public.current_role() in ('admin_sme', 'tecnico_gppe')
        or allocation.school_unit_id = public.current_school_unit_id()
      )
  )
);

drop policy if exists "financial_plan_items_write_by_role" on public.financial_plan_items;
create policy "financial_plan_items_write_by_role" on public.financial_plan_items
for all using (
  exists (
    select 1
    from public.financial_allocations allocation
    where allocation.id = financial_plan_items.allocation_id
      and (
        public.current_role() in ('admin_sme', 'tecnico_gppe')
        or allocation.school_unit_id = public.current_school_unit_id()
      )
  )
)
with check (
  exists (
    select 1
    from public.financial_allocations allocation
    where allocation.id = financial_plan_items.allocation_id
      and (
        public.current_role() in ('admin_sme', 'tecnico_gppe')
        or allocation.school_unit_id = public.current_school_unit_id()
      )
  )
);

drop policy if exists "financial_suppliers_select_staff" on public.financial_suppliers;
create policy "financial_suppliers_select_staff" on public.financial_suppliers
for select using (public.current_role() in ('admin_sme', 'tecnico_gppe'));

drop policy if exists "financial_suppliers_staff_write" on public.financial_suppliers;
create policy "financial_suppliers_staff_write" on public.financial_suppliers
for all using (public.current_role() in ('admin_sme', 'tecnico_gppe'))
with check (public.current_role() in ('admin_sme', 'tecnico_gppe'));

drop policy if exists "financial_movements_select_by_role" on public.financial_movements;
create policy "financial_movements_select_by_role" on public.financial_movements
for select using (
  exists (
    select 1
    from public.financial_allocations allocation
    where allocation.id = financial_movements.allocation_id
      and (
        public.current_role() in ('admin_sme', 'tecnico_gppe')
        or allocation.school_unit_id = public.current_school_unit_id()
      )
  )
);

drop policy if exists "financial_movements_write_by_role" on public.financial_movements;
create policy "financial_movements_write_by_role" on public.financial_movements
for all using (
  exists (
    select 1
    from public.financial_allocations allocation
    where allocation.id = financial_movements.allocation_id
      and (
        public.current_role() in ('admin_sme', 'tecnico_gppe')
        or allocation.school_unit_id = public.current_school_unit_id()
      )
  )
)
with check (
  exists (
    select 1
    from public.financial_allocations allocation
    where allocation.id = financial_movements.allocation_id
      and (
        public.current_role() in ('admin_sme', 'tecnico_gppe')
        or allocation.school_unit_id = public.current_school_unit_id()
      )
  )
);

drop policy if exists "financial_documents_select_by_role" on public.financial_documents;
create policy "financial_documents_select_by_role" on public.financial_documents
for select using (
  public.current_role() in ('admin_sme', 'tecnico_gppe')
  or school_unit_id = public.current_school_unit_id()
);

drop policy if exists "financial_documents_write_by_role" on public.financial_documents;
create policy "financial_documents_write_by_role" on public.financial_documents
for all using (
  public.current_role() in ('admin_sme', 'tecnico_gppe')
  or school_unit_id = public.current_school_unit_id()
)
with check (
  public.current_role() in ('admin_sme', 'tecnico_gppe')
  or school_unit_id = public.current_school_unit_id()
);

drop policy if exists "financial_reports_select_by_role" on public.financial_accountability_reports;
create policy "financial_reports_select_by_role" on public.financial_accountability_reports
for select using (
  public.current_role() in ('admin_sme', 'tecnico_gppe')
  or school_unit_id = public.current_school_unit_id()
);

drop policy if exists "financial_reports_write_by_role" on public.financial_accountability_reports;
create policy "financial_reports_write_by_role" on public.financial_accountability_reports
for all using (
  public.current_role() in ('admin_sme', 'tecnico_gppe')
  or school_unit_id = public.current_school_unit_id()
)
with check (
  public.current_role() in ('admin_sme', 'tecnico_gppe')
  or school_unit_id = public.current_school_unit_id()
);

drop policy if exists "financial_alerts_select_by_role" on public.financial_alerts;
create policy "financial_alerts_select_by_role" on public.financial_alerts
for select using (
  public.current_role() in ('admin_sme', 'tecnico_gppe')
  or school_unit_id = public.current_school_unit_id()
  or school_unit_id is null
);

drop policy if exists "financial_alerts_staff_write" on public.financial_alerts;
create policy "financial_alerts_staff_write" on public.financial_alerts
for all using (public.current_role() in ('admin_sme', 'tecnico_gppe'))
with check (public.current_role() in ('admin_sme', 'tecnico_gppe'));

create or replace view public.v_controle_financeiro_original_like as
select
  unit.name as unidade_escolar,
  upper(allocation.resource_type::text) as tipo_de_recurso,
  item.item_name as item,
  item.quantity as quantidade,
  item.unit_label as unidade,
  item.unit_price as valor_unitario,
  item.planned_total as valor_total,
  item.source_observation as observacao,
  program.code as programa_codigo,
  program.name as programa_nome,
  period.year as periodo_ano,
  allocation.status as status_alocacao
from public.financial_plan_items item
join public.financial_allocations allocation on allocation.id = item.allocation_id
join public.school_units unit on unit.id = allocation.school_unit_id
left join public.financial_programs program on program.id = allocation.program_id
left join public.financial_periods period on period.id = allocation.period_id;

insert into public.financial_periods (year, label, starts_at, ends_at, status, notes)
values (2026, 'Exercicio 2026', '2026-01-01', '2026-12-31', 'ativo', 'Periodo inicial para controle financeiro GPPE')
on conflict (year, label) do nothing;

insert into public.financial_programs (code, name, source, description, active)
values
  ('PDDE-BASICO', 'PDDE Basico', 'Federal', 'Programa Dinheiro Direto na Escola', true),
  ('MUNICIPAL', 'Recurso Municipal', 'Municipal', 'Recursos proprios do municipio', true)
on conflict (code) do nothing;

-- ============================================================
-- AUDITORIA GERAL v2 — EduConecta / GPPE
-- Data: 2026-06-01
-- Objetivo: corrigir problemas críticos, adicionar tabelas
--           faltantes e melhorar segurança geral.
-- ============================================================

-- ============================================================
-- 1. CORREÇÃO CRÍTICA: current_role() deve bloquear 'bloqueado'
-- ============================================================
create or replace function public.current_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role
  from public.profiles
  where id = auth.uid()
    and access_status = 'aprovado'
$$;

create or replace function public.current_school_unit_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select school_unit_id
  from public.profiles
  where id = auth.uid()
    and access_status = 'aprovado'
$$;

-- ============================================================
-- 2. TRIGGER updated_at genérico
-- ============================================================
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================
-- 3. CORRIGIR profiles — garantir colunas e constraints
-- ============================================================
alter table public.profiles
  add column if not exists updated_at timestamptz default now(),
  add column if not exists updated_by uuid references public.profiles(id) on delete set null,
  add column if not exists deleted_at timestamptz;

-- Garantir que access_status padrão é pendente (novo user)
alter table public.profiles
  alter column access_status set default 'pendente';

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ============================================================
-- 4. CORRIGIR school_units — adicionar campos faltantes
-- ============================================================
alter table public.school_units
  add column if not exists cnpj text,
  add column if not exists zip_code text,
  add column if not exists updated_at timestamptz default now(),
  add column if not exists deleted_at timestamptz,
  add column if not exists updated_by uuid references public.profiles(id) on delete set null;

drop trigger if exists school_units_set_updated_at on public.school_units;
create trigger school_units_set_updated_at
  before update on public.school_units
  for each row execute function public.set_updated_at();

-- ============================================================
-- 5. CORRIGIR school_councils — adicionar campos faltantes
-- ============================================================
alter table public.school_councils
  add column if not exists expected_members_count integer,
  add column if not exists student_count integer,
  add column if not exists election_date date,
  add column if not exists possession_date date,
  add column if not exists registry_date date,
  add column if not exists updated_at timestamptz default now(),
  add column if not exists deleted_at timestamptz,
  add column if not exists updated_by uuid references public.profiles(id) on delete set null;

drop trigger if exists school_councils_set_updated_at on public.school_councils;
create trigger school_councils_set_updated_at
  before update on public.school_councils
  for each row execute function public.set_updated_at();

-- ============================================================
-- 6. NOVA TABELA: membros_conselho
-- ============================================================
create table if not exists public.council_members (
  id uuid primary key default gen_random_uuid(),
  council_id uuid not null references public.school_councils(id) on delete cascade,
  name text not null,
  cpf text,
  segment text not null,
  role_in_council text not null default 'membro',
  phone text,
  email text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on column public.council_members.segment is
  'Segmento: pais, alunos, professores, servidores, comunidade';
comment on column public.council_members.role_in_council is
  'presidente, vice_presidente, secretario, tesoureiro, membro';

create index if not exists council_members_council_idx on public.council_members(council_id);
create index if not exists council_members_cpf_idx on public.council_members(cpf);

alter table public.council_members enable row level security;

drop trigger if exists council_members_set_updated_at on public.council_members;
create trigger council_members_set_updated_at
  before update on public.council_members
  for each row execute function public.set_updated_at();

drop policy if exists "council_members_select_by_role" on public.council_members;
create policy "council_members_select_by_role" on public.council_members
for select using (
  public.current_role() in ('admin_sme', 'tecnico_gppe')
  or exists (
    select 1 from public.school_councils sc
    where sc.id = council_members.council_id
      and sc.school_unit_id = public.current_school_unit_id()
  )
);

drop policy if exists "council_members_staff_write" on public.council_members;
create policy "council_members_staff_write" on public.council_members
for all using (public.current_role() in ('admin_sme', 'tecnico_gppe'))
with check (public.current_role() in ('admin_sme', 'tecnico_gppe'));

-- ============================================================
-- 7. NOVA TABELA: audit_logs
-- ============================================================
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  user_email text,
  action text not null,
  entity_type text not null,
  entity_id text,
  old_data jsonb,
  new_data jsonb,
  ip_address text,
  user_agent text,
  created_at timestamptz not null default now()
);

comment on table public.audit_logs is
  'Registro imutável de ações sensíveis no sistema';
comment on column public.audit_logs.action is
  'Ex: create, update, delete, approve_user, block_user, submit_accountability';
comment on column public.audit_logs.entity_type is
  'Ex: profiles, school_units, financial_allocations, accountabilities';

create index if not exists audit_logs_user_idx on public.audit_logs(user_id);
create index if not exists audit_logs_entity_idx on public.audit_logs(entity_type, entity_id);
create index if not exists audit_logs_created_at_idx on public.audit_logs(created_at desc);
create index if not exists audit_logs_action_idx on public.audit_logs(action);

alter table public.audit_logs enable row level security;

drop policy if exists "audit_logs_admin_select" on public.audit_logs;
create policy "audit_logs_admin_select" on public.audit_logs
for select using (public.current_role() in ('admin_sme', 'tecnico_gppe'));

-- Ninguém atualiza ou deleta audit_logs diretamente
drop policy if exists "audit_logs_insert_server" on public.audit_logs;
create policy "audit_logs_insert_server" on public.audit_logs
for insert to authenticated with check (auth.uid() is not null);

-- ============================================================
-- 8. NOVA TABELA: notificacoes
-- ============================================================
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  school_unit_id uuid references public.school_units(id) on delete cascade,
  title text not null,
  body text not null,
  type text not null default 'info',
  entity_type text,
  entity_id text,
  is_read boolean not null default false,
  read_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

comment on column public.notifications.type is
  'info, warning, danger, success';
comment on column public.notifications.entity_type is
  'Tipo do objeto relacionado: council, accountability, alert, etc.';

create index if not exists notifications_user_idx on public.notifications(user_id, is_read);
create index if not exists notifications_school_idx on public.notifications(school_unit_id);
create index if not exists notifications_created_at_idx on public.notifications(created_at desc);

alter table public.notifications enable row level security;

drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own" on public.notifications
for select using (
  user_id = auth.uid()
  or (
    user_id is null
    and school_unit_id = public.current_school_unit_id()
  )
  or public.current_role() in ('admin_sme', 'tecnico_gppe')
);

drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own" on public.notifications
for update using (user_id = auth.uid() or public.current_role() in ('admin_sme'))
with check (user_id = auth.uid() or public.current_role() in ('admin_sme'));

drop policy if exists "notifications_staff_insert" on public.notifications;
create policy "notifications_staff_insert" on public.notifications
for insert with check (public.current_role() in ('admin_sme', 'tecnico_gppe'));

-- ============================================================
-- 9. NOVA TABELA: system_settings
-- ============================================================
create table if not exists public.system_settings (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  value text,
  value_json jsonb,
  description text,
  is_public boolean not null default false,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

create index if not exists system_settings_key_idx on public.system_settings(key);

alter table public.system_settings enable row level security;

drop policy if exists "system_settings_select" on public.system_settings;
create policy "system_settings_select" on public.system_settings
for select using (
  is_public = true
  or public.current_role() in ('admin_sme', 'tecnico_gppe')
);

drop policy if exists "system_settings_admin_write" on public.system_settings;
create policy "system_settings_admin_write" on public.system_settings
for all using (public.current_role() = 'admin_sme')
with check (public.current_role() = 'admin_sme');

-- ============================================================
-- 10. NOVA TABELA: feature_flags
-- ============================================================
create table if not exists public.feature_flags (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  enabled boolean not null default false,
  description text,
  allowed_roles text[] default '{}',
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.feature_flags enable row level security;

drop policy if exists "feature_flags_select_authenticated" on public.feature_flags;
create policy "feature_flags_select_authenticated" on public.feature_flags
for select using (auth.role() = 'authenticated');

drop policy if exists "feature_flags_admin_write" on public.feature_flags;
create policy "feature_flags_admin_write" on public.feature_flags
for all using (public.current_role() = 'admin_sme')
with check (public.current_role() = 'admin_sme');

-- 12. TRIGGERS updated_at nas tabelas financeiras
-- ============================================================
drop trigger if exists financial_allocations_updated_at on public.financial_allocations;
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'financial_allocations'
      and column_name = 'updated_at'
  ) then
    alter table public.financial_allocations add column updated_at timestamptz default now();
  end if;
end $$;

create trigger financial_allocations_updated_at
  before update on public.financial_allocations
  for each row execute function public.set_updated_at();

-- ============================================================
-- 13. VIEW: ranking de saldos parados
-- ============================================================
create or replace view public.v_ranking_saldos_parados as
select
  unit.id as school_unit_id,
  unit.name as escola,
  unit.type as tipo,
  coalesce(sum(fa.current_balance), 0) as saldo_total_parado,
  coalesce(sum(fa.received_amount), 0) as total_recebido,
  coalesce(sum(fa.received_amount - fa.current_balance), 0) as total_executado,
  case
    when coalesce(sum(fa.received_amount), 0) = 0 then 0
    else round(
      (coalesce(sum(fa.received_amount - fa.current_balance), 0) /
       coalesce(sum(fa.received_amount), 1)) * 100, 1
    )
  end as percentual_execucao,
  count(fa.id) as num_alocacoes,
  max(fa.released_at) as ultima_liberacao
from public.school_units unit
left join public.financial_allocations fa
  on fa.school_unit_id = unit.id
  and fa.status not in ('encerrado')
where unit.active = true
  and unit.deleted_at is null
group by unit.id, unit.name, unit.type
order by saldo_total_parado desc;

-- ============================================================
-- 14. VIEW: conselhos vencidos e vencendo em 90 dias
-- ============================================================
create or replace view public.v_conselhos_situacao as
select
  sc.id,
  unit.name as escola,
  unit.id as school_unit_id,
  sc.president_name as presidente,
  sc.mandate_start as inicio_mandato,
  sc.mandate_end as fim_mandato,
  sc.members_count as membros_ativos,
  sc.expected_members_count as membros_previstos,
  sc.student_count as alunos,
  sc.status,
  case
    when sc.mandate_end < current_date then 'vencido'
    when sc.mandate_end <= current_date + interval '90 days' then 'vencendo_90d'
    else 'regular'
  end as situacao_mandato,
  (current_date - sc.mandate_end) as dias_vencido,
  sc.registry_date as data_cartorio,
  sc.possession_date as data_posse,
  sc.election_date as data_eleicao
from public.school_councils sc
join public.school_units unit on unit.id = sc.school_unit_id
where sc.deleted_at is null
  and unit.deleted_at is null
order by sc.mandate_end asc;

-- ============================================================
-- 15. VIEW: resumo financeiro por escola (para dashboard)
-- ============================================================
create or replace view public.v_financial_summary as
select
  unit.id as school_unit_id,
  unit.name as escola,
  coalesce(sum(fa.received_amount), 0) as total_recebido,
  coalesce(sum(fa.received_amount - fa.current_balance), 0) as total_executado,
  coalesce(sum(fa.current_balance), 0) as saldo_disponivel,
  count(fa.id) as num_programas,
  count(case when fa.status = 'atencao' then 1 end) as programas_atencao,
  count(case when fa.status = 'pendente' then 1 end) as programas_pendentes
from public.school_units unit
left join public.financial_allocations fa on fa.school_unit_id = unit.id
where unit.active = true
  and unit.deleted_at is null
group by unit.id, unit.name
order by unit.name;

-- VIEW global SME (sem filtro por escola)
create or replace view public.v_dashboard_sme as
select
  count(distinct unit.id) as total_unidades,
  coalesce(sum(fa.received_amount), 0) as total_recebido,
  coalesce(sum(fa.received_amount - fa.current_balance), 0) as total_executado,
  coalesce(sum(fa.current_balance), 0) as saldo_disponivel,
  (
    select count(*) from public.school_councils sc
    where sc.mandate_end < current_date
      and sc.deleted_at is null
  ) as conselhos_vencidos,
  (
    select count(*) from public.school_councils sc
    where sc.mandate_end between current_date and current_date + interval '90 days'
      and sc.deleted_at is null
  ) as conselhos_vencendo_90d,
  (
    select count(*) from public.financial_accountability_reports r
    where r.status in ('pendente', 'vencido')
  ) as prestacoes_pendentes
from public.school_units unit
left join public.financial_allocations fa on fa.school_unit_id = unit.id
where unit.active = true
  and unit.deleted_at is null;

-- 18. SEEDS: financial_programs completos (10 programas GPPE)
-- ============================================================
insert into public.financial_programs (code, name, source, description, active)
values
  ('PDDE-BASICO',       'PDDE Básico',                'Federal', 'Programa Dinheiro Direto na Escola — Básico', true),
  ('PDDE-EDUC-FAMILIA', 'PDDE Educação e Família',    'Federal', 'PDDE Educação e Família', true),
  ('PDDE-ESC-COMUN',    'PDDE Escola e Comunidade',   'Federal', 'PDDE Escola e Comunidade', true),
  ('PNAE',              'PNAE',                       'Federal', 'Programa Nacional de Alimentação Escolar', true),
  ('PNATE',             'PNATE',                      'Federal', 'Programa Nacional de Apoio ao Transporte Escolar', true),
  ('PTE',               'PTE',                        'Federal', 'Programa de Transporte Escolar', true),
  ('TEMPO-INTEGRAL',    'Tempo Integral',             'Federal', 'Programa de Escola em Tempo Integral', true),
  ('MP',                'MP',                         'Federal', 'Medida Provisória / Recursos Extraordinários', true),
  ('APOIO-SUPLEMENTAR', 'Apoio Suplementar',          'Municipal', 'Recursos suplementares municipais', true),
  ('BRASIL-CARINHOSO',  'Brasil Carinhoso',           'Federal', 'Programa Brasil Carinhoso', true)
on conflict (code) do nothing;

-- ============================================================
-- 19. INDEX: melhorar performance de queries frequentes
-- ============================================================
create index if not exists profiles_access_status_idx on public.profiles(access_status);
create index if not exists profiles_role_idx on public.profiles(role);
create index if not exists school_units_active_idx on public.school_units(active) where active = true;
create index if not exists school_councils_mandate_end_idx on public.school_councils(mandate_end);
create index if not exists school_councils_school_unit_idx on public.school_councils(school_unit_id);
create index if not exists financial_allocations_balance_idx on public.financial_allocations(current_balance desc);

-- Controle financeiro online: somente equipe GPPE aprovada pode ler e gravar.

create table if not exists public.gppe_financial_control_sync (
  unit_id text primary key,
  unit_name text not null,
  payload jsonb not null default '{}'::jsonb,
  updated_by text,
  updated_at timestamptz not null default now()
);

create index if not exists idx_gppe_financial_control_sync_updated_at
  on public.gppe_financial_control_sync (updated_at desc);

alter table public.gppe_financial_control_sync enable row level security;

revoke all on public.gppe_financial_control_sync from anon, authenticated;
grant select, insert, update on public.gppe_financial_control_sync to authenticated;

drop policy if exists "gppe_financial_control_sync_public_read" on public.gppe_financial_control_sync;
drop policy if exists "gppe_financial_control_sync_public_insert" on public.gppe_financial_control_sync;
drop policy if exists "gppe_financial_control_sync_public_update" on public.gppe_financial_control_sync;
drop policy if exists "sync_select_authenticated" on public.gppe_financial_control_sync;
drop policy if exists "sync_select_anon" on public.gppe_financial_control_sync;
drop policy if exists "sync_insert_authenticated" on public.gppe_financial_control_sync;
drop policy if exists "sync_update_authenticated" on public.gppe_financial_control_sync;
drop policy if exists "gppe_financial_control_sync_auth_insert" on public.gppe_financial_control_sync;
drop policy if exists "gppe_financial_control_sync_auth_update" on public.gppe_financial_control_sync;

drop policy if exists "sync_select_gppe_staff" on public.gppe_financial_control_sync;
create policy "sync_select_gppe_staff"
on public.gppe_financial_control_sync
for select
to authenticated
using (public.current_role() in ('admin_sme', 'tecnico_gppe'));

drop policy if exists "sync_insert_gppe_staff" on public.gppe_financial_control_sync;
create policy "sync_insert_gppe_staff"
on public.gppe_financial_control_sync
for insert
to authenticated
with check (
  public.current_role() in ('admin_sme', 'tecnico_gppe')
  and unit_id ~ '^UE-[0-9]{2}$'
  and jsonb_typeof(payload) = 'object'
  and octet_length(payload::text) < 524288
);

drop policy if exists "sync_update_gppe_staff" on public.gppe_financial_control_sync;
create policy "sync_update_gppe_staff"
on public.gppe_financial_control_sync
for update
to authenticated
using (
  public.current_role() in ('admin_sme', 'tecnico_gppe')
  and unit_id ~ '^UE-[0-9]{2}$'
)
with check (
  public.current_role() in ('admin_sme', 'tecnico_gppe')
  and unit_id ~ '^UE-[0-9]{2}$'
  and jsonb_typeof(payload) = 'object'
  and octet_length(payload::text) < 524288
);

-- ============================================================
-- PARTE 3: cadastro com aprovação manual (versão 2026-06-03, adaptada)
-- Adaptações: não dropa a função; valida o papel solicitado; em conflito
-- não sobrescreve perfil existente (preserva aprovação manual).
-- ============================================================
alter table public.profiles
  add column if not exists access_status text not null default 'pendente',
  add column if not exists access_requested_at timestamptz,
  add column if not exists approved_at timestamptz,
  add column if not exists approved_by uuid,
  add column if not exists updated_at timestamptz default now(),
  add column if not exists updated_by uuid,
  add column if not exists deleted_at timestamptz;
alter table public.profiles alter column access_status set default 'pendente';

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_school_unit_id uuid;
  v_role public.user_role;
begin
  v_role := case
    when new.raw_user_meta_data->>'role' in
      ('admin_sme','tecnico_gppe','gestor_escolar','conselho_escolar','funcionario_escola')
    then (new.raw_user_meta_data->>'role')::public.user_role
    else 'gestor_escolar'::public.user_role
  end;
  if coalesce(new.raw_user_meta_data->>'selected_school_name','') <> '' then
    select id into v_school_unit_id from public.school_units
     where lower(trim(name)) = lower(trim(new.raw_user_meta_data->>'selected_school_name'))
     limit 1;
  end if;
  insert into public.profiles
    (id, full_name, phone, role, school_unit_id, access_status, access_requested_at)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'full_name',''), split_part(new.email,'@',1), 'Usuário'),
    nullif(new.raw_user_meta_data->>'phone',''),
    v_role,
    v_school_unit_id,
    'pendente',  -- sempre pendente; nunca lido do cliente
    now()
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Perfis para usuários Auth que já existem (5 na auditoria), como pendentes.
-- Não aprova ninguém e não sobrescreve perfil existente.
insert into public.profiles (id, full_name, role, access_status, access_requested_at)
select u.id,
       coalesce(nullif(u.raw_user_meta_data->>'full_name',''), split_part(u.email,'@',1), 'Usuário'),
       case when u.raw_user_meta_data->>'role' in
              ('admin_sme','tecnico_gppe','gestor_escolar','conselho_escolar','funcionario_escola')
            then (u.raw_user_meta_data->>'role')::public.user_role
            else 'gestor_escolar'::public.user_role end,
       'pendente', now()
from auth.users u
on conflict (id) do nothing;

-- ============================================================
-- PARTE 4: FKs condicionais nas tabelas pré-existentes + índices únicos
-- ============================================================
do $$
declare r record;
begin
  for r in select * from (values
    ('accountabilities','school_unit_id','school_units','accountabilities_school_unit_align_fkey'),
    ('accountabilities','resource_transfer_id','resource_transfers','accountabilities_resource_transfer_align_fkey'),
    ('alerts','school_unit_id','school_units','alerts_school_unit_align_fkey'),
    ('council_members','council_id','school_councils','council_members_council_align_fkey'),
    ('documents','school_unit_id','school_units','documents_school_unit_align_fkey'),
    ('documents','accountability_id','accountabilities','documents_accountability_align_fkey'),
    ('documents','uploaded_by','profiles','documents_uploaded_by_align_fkey'),
    ('financial_movements','allocation_id','financial_allocations','financial_movements_allocation_align_fkey'),
    ('financial_movements','plan_item_id','financial_plan_items','financial_movements_plan_item_align_fkey'),
    ('financial_movements','supplier_id','financial_suppliers','financial_movements_supplier_align_fkey')
  ) as t(tbl,col,ref,conname) loop
    if not exists (select 1 from pg_constraint where conname=r.conname) then
      execute format(
        'alter table public.%I add constraint %I foreign key (%I) references public.%I(id) on delete set null',
        r.tbl, r.conname, r.col, r.ref);
    end if;
  end loop;
end $$;

create unique index if not exists school_units_inep_uidx
  on public.school_units(inep) where inep is not null;
create unique index if not exists financial_programs_code_uidx
  on public.financial_programs(code);
create unique index if not exists financial_periods_year_label_uidx
  on public.financial_periods(year, label);
create unique index if not exists system_settings_key_uidx
  on public.system_settings(key);
create unique index if not exists feature_flags_key_uidx
  on public.feature_flags(key);

-- Views respeitando RLS de quem consulta (security_invoker)
alter view public.v_controle_financeiro_original_like set (security_invoker = true);
alter view public.v_ranking_saldos_parados set (security_invoker = true);
alter view public.v_conselhos_situacao set (security_invoker = true);
alter view public.v_financial_summary set (security_invoker = true);
alter view public.v_dashboard_sme set (security_invoker = true);

-- ============================================================
-- PARTE 5: Storage
-- Código usa bucket 'documentos'; storage.sql usa 'documentos-gppe' e
-- 'financeiro-gppe'. Cria os três, privados, sem alterar bucket existente
-- (on conflict do nothing: conferir manualmente se documentos-gppe está privado).
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('documentos','documentos',false,26214400,
   array['application/pdf','image/png','image/jpeg','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']),
  ('documentos-gppe','documentos-gppe',false,26214400,
   array['application/pdf','image/png','image/jpeg','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']),
  ('financeiro-gppe','financeiro-gppe',false,26214400,
   array['application/pdf','image/png','image/jpeg','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict (id) do nothing;

-- documentos / documentos-gppe: equipe GPPE ou a própria escola
drop policy if exists "gppe_documentos_select" on storage.objects;
create policy "gppe_documentos_select" on storage.objects for select to authenticated
using (
  bucket_id in ('documentos','documentos-gppe')
  and (
    public.current_role() in ('admin_sme','tecnico_gppe')
    or split_part(name,'/',1) = public.current_school_unit_id()::text
    or exists (select 1 from public.documents d
               where d.storage_path = storage.objects.name
                 and d.school_unit_id = public.current_school_unit_id())
  )
);
drop policy if exists "gppe_documentos_insert" on storage.objects;
create policy "gppe_documentos_insert" on storage.objects for insert to authenticated
with check (
  bucket_id in ('documentos','documentos-gppe')
  and (
    public.current_role() in ('admin_sme','tecnico_gppe')
    or split_part(name,'/',1) = public.current_school_unit_id()::text
  )
);
drop policy if exists "gppe_documentos_update" on storage.objects;
create policy "gppe_documentos_update" on storage.objects for update to authenticated
using (
  bucket_id in ('documentos','documentos-gppe')
  and (
    public.current_role() in ('admin_sme','tecnico_gppe')
    or split_part(name,'/',1) = public.current_school_unit_id()::text
  )
)
with check (
  bucket_id in ('documentos','documentos-gppe')
  and (
    public.current_role() in ('admin_sme','tecnico_gppe')
    or split_part(name,'/',1) = public.current_school_unit_id()::text
  )
);
drop policy if exists "gppe_documentos_delete" on storage.objects;
create policy "gppe_documentos_delete" on storage.objects for delete to authenticated
using (
  bucket_id in ('documentos','documentos-gppe')
  and public.current_role() in ('admin_sme','tecnico_gppe')
);

-- financeiro-gppe: equipe GPPE ou a própria escola
drop policy if exists "gppe_financeiro_select" on storage.objects;
create policy "gppe_financeiro_select" on storage.objects for select to authenticated
using (
  bucket_id = 'financeiro-gppe'
  and (
    public.current_role() in ('admin_sme','tecnico_gppe')
    or split_part(name,'/',1) = public.current_school_unit_id()::text
    or exists (select 1 from public.financial_documents d
               where d.storage_path = storage.objects.name
                 and d.school_unit_id = public.current_school_unit_id())
  )
);
drop policy if exists "gppe_financeiro_insert" on storage.objects;
create policy "gppe_financeiro_insert" on storage.objects for insert to authenticated
with check (
  bucket_id = 'financeiro-gppe'
  and (
    public.current_role() in ('admin_sme','tecnico_gppe')
    or split_part(name,'/',1) = public.current_school_unit_id()::text
  )
);
drop policy if exists "gppe_financeiro_update" on storage.objects;
create policy "gppe_financeiro_update" on storage.objects for update to authenticated
using (
  bucket_id = 'financeiro-gppe'
  and (
    public.current_role() in ('admin_sme','tecnico_gppe')
    or split_part(name,'/',1) = public.current_school_unit_id()::text
  )
)
with check (
  bucket_id = 'financeiro-gppe'
  and (
    public.current_role() in ('admin_sme','tecnico_gppe')
    or split_part(name,'/',1) = public.current_school_unit_id()::text
  )
);
drop policy if exists "gppe_financeiro_delete" on storage.objects;
create policy "gppe_financeiro_delete" on storage.objects for delete to authenticated
using (
  bucket_id = 'financeiro-gppe'
  and public.current_role() in ('admin_sme','tecnico_gppe')
);

-- ============================================================
-- PARTE 6: RLS + grants mínimos (anon sem acesso às tabelas do sistema)
-- ============================================================
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','school_units','school_councils','resource_transfers','accountabilities',
    'documents','alerts','council_members','council_required_documents','council_regularities',
    'financial_periods','financial_programs','financial_allocations','financial_plan_items',
    'financial_suppliers','financial_movements','financial_documents',
    'financial_accountability_reports','financial_alerts','audit_logs','notifications',
    'system_settings','feature_flags','gppe_financial_control_sync']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

revoke all on public.v_controle_financeiro_original_like,
  public.v_ranking_saldos_parados, public.v_conselhos_situacao,
  public.v_financial_summary, public.v_dashboard_sme from anon;
grant select on public.v_controle_financeiro_original_like,
  public.v_ranking_saldos_parados, public.v_conselhos_situacao,
  public.v_financial_summary, public.v_dashboard_sme to authenticated, service_role;

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
grant execute on function public.current_role() to authenticated, service_role;
grant execute on function public.current_school_unit_id() to authenticated, service_role;

-- ============================================================
-- PÓS-MIGRAÇÃO (manual, NÃO executado por este arquivo)
-- 1) Conferir buckets documentos/documentos-gppe/financeiro-gppe privados.
-- 2) Promover o primeiro admin (trocar o e-mail) e aprovar:
--    update public.profiles set role='admin_sme', access_status='aprovado',
--           approved_at=now()
--     where id = (select id from auth.users where email='EMAIL_DO_ADMIN');
-- 3) Cadastrar unidades escolares reais (seed fictício foi excluído).
-- 4) Testar login, cadastro pendente, aprovação, upload e módulos financeiros.
-- ============================================================
