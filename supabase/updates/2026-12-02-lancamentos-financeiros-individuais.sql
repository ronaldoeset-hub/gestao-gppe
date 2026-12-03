-- Lançamentos individuais e saldo automático do GPPE Digital.
alter type public.financial_movement_type add value if not exists 'credito';
alter type public.financial_movement_type add value if not exists 'rendimento';
alter type public.financial_movement_type add value if not exists 'despesa';

create or replace function public.recalculate_financial_allocation_balance(target_allocation_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.financial_allocations allocation
  set current_balance = round((
    allocation.received_amount
    + coalesce((select sum(m.amount) from public.financial_movements m where m.allocation_id = allocation.id and m.movement_type::text in ('credito', 'rendimento', 'devolucao')), 0)
    - coalesce((select sum(m.amount) from public.financial_movements m where m.allocation_id = allocation.id and m.movement_type::text in ('despesa', 'pagamento', 'compra')), 0)
  )::numeric, 2)
  where allocation.id = target_allocation_id;
$$;

create or replace function public.sync_financial_allocation_balance()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.recalculate_financial_allocation_balance(coalesce(new.allocation_id, old.allocation_id));
  if tg_op = 'UPDATE' and new.allocation_id is distinct from old.allocation_id then
    perform public.recalculate_financial_allocation_balance(old.allocation_id);
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger if exists financial_movements_sync_balance on public.financial_movements;
create trigger financial_movements_sync_balance
after insert or update or delete on public.financial_movements
for each row execute function public.sync_financial_allocation_balance();

-- Usuários aprovados da escola podem lançar apenas na própria unidade; equipe GPPE pode atuar em toda a rede.
drop policy if exists "financial_movements_write_by_role" on public.financial_movements;
create policy "financial_movements_write_by_role" on public.financial_movements
for all to authenticated
using (
  exists (
    select 1 from public.financial_allocations allocation
    where allocation.id = financial_movements.allocation_id
      and (public.current_role() in ('admin_sme', 'tecnico_gppe') or allocation.school_unit_id = public.current_school_unit_id())
  )
)
with check (
  exists (
    select 1 from public.financial_allocations allocation
    where allocation.id = financial_movements.allocation_id
      and (public.current_role() in ('admin_sme', 'tecnico_gppe') or allocation.school_unit_id = public.current_school_unit_id())
  )
);
