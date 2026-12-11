import type { Metadata } from "next";
import { FileBarChart } from "lucide-react";
import { ExportButtons } from "@/components/export-buttons";
import { ModuleHeader } from "@/components/module-header";
import { getAccountabilities, getCouncils, getFinancialControl, getFinancialUnitBalanceRows, getReceivables, getResources, getSchoolUnits } from "@/lib/supabase/queries";
import { formatCurrency, formatDate } from "@/lib/utils";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Relatórios",
  description: "Exportação de relatórios reais de conselhos, recursos, prestações e regularidade."
};

type ExportRow = Record<string, string | number | undefined>;

function ReportCard({ title, description, filename, rows }: { title: string; description: string; filename: string; rows: ExportRow[] }) {
  return (
    <section className="rounded-2xl border border-sme-line bg-white p-5 shadow-soft-sm">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-sme-navy">{title}</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-sme-muted">{description}</p>
          <p className="mt-3 text-xs font-bold uppercase tracking-wide text-sme-muted">{rows.length} registros disponíveis</p>
        </div>
        <ExportButtons filename={filename} rows={rows} />
      </div>
    </section>
  );
}

function FinancialResourcesCard({ unitBalances, receivables, resourceRows }: { unitBalances: Awaited<ReturnType<typeof getFinancialUnitBalanceRows>>; receivables: Awaited<ReturnType<typeof getReceivables>>; resourceRows: ExportRow[] }) {
  const groups = new Map<string, typeof unitBalances>();
  for (const item of unitBalances) {
    const list = groups.get(item.school) ?? [];
    list.push(item);
    groups.set(item.school, list);
  }
  const receivableBySchool = new Map<string, typeof receivables>();
  for (const item of receivables) {
    const list = receivableBySchool.get(item.school) ?? [];
    list.push(item);
    receivableBySchool.set(item.school, list);
  }
  const schools = Array.from(groups.entries())
    .map(([school, rows]) => ({
      school,
      rows: [...rows].sort((a, b) => a.program.localeCompare(b.program, "pt-BR") || a.resourceType.localeCompare(b.resourceType, "pt-BR")),
      totalCreditado: rows.reduce((sum, r) => sum + r.creditedAmount, 0),
      totalFinal: rows.reduce((sum, r) => sum + r.finalBalance, 0),
      aReceber: (receivableBySchool.get(school) ?? []).reduce((sum, r) => sum + r.amountDue, 0),
      receivableItems: receivableBySchool.get(school) ?? []
    }))
    .sort((a, b) => a.school.localeCompare(b.school, "pt-BR"));
  const totalCreditado = schools.reduce((sum, s) => sum + s.totalCreditado, 0);
  const totalFinal = schools.reduce((sum, s) => sum + s.totalFinal, 0);
  const totalAReceber = schools.reduce((sum, s) => sum + s.aReceber, 0);

  return (
    <section className="rounded-2xl border border-sme-line bg-white p-5 shadow-soft-sm">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-sme-navy">Recursos financeiros</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-sme-muted">
            Recursos recebidos (creditados) por unidade e programa: saldo anterior, valor creditado, rendimento, gasto e saldo final.
          </p>
          <p className="mt-3 text-xs font-bold uppercase tracking-wide text-sme-muted">
            {unitBalances.length} registros · {schools.length} unidades · Total creditado {formatCurrency(totalCreditado)} · Saldo final {formatCurrency(totalFinal)}
            {totalAReceber > 0 ? ` · A receber ${formatCurrency(totalAReceber)}` : ""}
          </p>
        </div>
        <ExportButtons filename="relatorio-recursos-financeiros" rows={resourceRows} />
      </div>

      <div className="mt-5 space-y-3">
        {schools.length ? (
          schools.map((group) => (
            <details key={group.school} className="group rounded-xl border border-sme-line bg-sme-surface">
              <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 px-4 py-3">
                <span className="font-display font-bold text-sme-navy">{group.school}</span>
                <span className="flex flex-wrap items-center gap-3 text-xs font-semibold text-sme-muted">
                  <span>{group.rows.length} {group.rows.length === 1 ? "programa" : "programas"}</span>
                  <span className="rounded-full bg-sme-navy px-2.5 py-1 text-white">Recebido {formatCurrency(group.totalCreditado)}</span>
                  <span className={`rounded-full px-2.5 py-1 ${group.totalFinal > 0 ? "bg-emerald-100 text-emerald-900" : "bg-sme-line text-sme-muted"}`}>
                    Saldo {formatCurrency(group.totalFinal)}
                  </span>
                  {group.aReceber > 0 && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-1 text-amber-900 ring-1 ring-amber-300">
                      A receber {formatCurrency(group.aReceber)}
                    </span>
                  )}
                </span>
              </summary>
              <div className="overflow-x-auto border-t border-sme-line bg-white px-2 pb-2 pt-1">
                <table className="w-full min-w-[720px] text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-sme-muted">
                      <th className="px-3 py-2 font-bold">Programa</th>
                      <th className="px-3 py-2 font-bold">Bloco</th>
                      <th className="px-3 py-2 font-bold">Tipo</th>
                      <th className="px-3 py-2 text-right font-bold">Saldo anterior</th>
                      <th className="px-3 py-2 text-right font-bold">Creditado</th>
                      <th className="px-3 py-2 text-right font-bold">Rendimento</th>
                      <th className="px-3 py-2 text-right font-bold">Gasto</th>
                      <th className="px-3 py-2 text-right font-bold">Saldo final</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.rows.map((item) => (
                      <tr key={item.id} className="border-t border-sme-line">
                        <td className="px-3 py-2 font-semibold text-sme-navy">{item.program}</td>
                        <td className="px-3 py-2 text-sme-muted">{item.block}</td>
                        <td className="px-3 py-2">
                          <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${item.resourceType === "custeio" ? "bg-sme-blue-soft text-sme-navy" : "bg-sme-yellow/30 text-sme-navy"}`}>
                            {item.resourceType === "custeio" ? "Custeio" : item.resourceType === "capital" ? "Capital" : item.resourceType}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(item.previousBalance)}</td>
                        <td className="px-3 py-2 text-right font-bold tabular-nums text-emerald-700">{formatCurrency(item.creditedAmount)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(item.yieldAmount)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(item.spentAmount)}</td>
                        <td className="px-3 py-2 text-right font-bold tabular-nums text-sme-navy">{formatCurrency(item.finalBalance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {group.receivableItems.length > 0 && (
                <div className="border-t border-sme-line bg-amber-50/60 px-4 py-3">
                  <p className="text-xs font-bold uppercase tracking-wide text-amber-800">A receber — aguardando repasse</p>
                  <ul className="mt-2 space-y-1">
                    {group.receivableItems.map((item) => (
                      <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="font-semibold text-sme-navy">
                          {item.program} <span className="font-normal text-sme-muted">({item.exerciseYear} · {item.source})</span>
                        </span>
                        <span className="font-bold tabular-nums text-amber-800">{formatCurrency(item.amountDue)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </details>
          ))
        ) : (
          <p className="text-sm text-sme-muted">Nenhum recurso lançado no Controle Financeiro ainda.</p>
        )}
      </div>
    </section>
  );
}

export default async function RelatoriosPage() {
  const [units, councils, resources, accountabilities, financialControl, unitBalances, receivables] = await Promise.all([
    getSchoolUnits(),
    getCouncils(),
    getResources(),
    getAccountabilities(),
    getFinancialControl(),
    getFinancialUnitBalanceRows(),
    getReceivables()
  ]);

  const councilRows = councils.map((item) => ({
    Codigo: item.id,
    Unidade: item.school,
    Presidente: item.president,
    Vice: item.vicePresident ?? "",
    MandatoInicio: item.mandateStart ? formatDate(item.mandateStart) : "",
    MandatoFim: formatDate(item.mandateEnd),
    Membros: item.members,
    Status: item.status
  }));

  const resourceRows = [
    ...resources.map((item) => ({
      Codigo: item.id,
      Programa: item.program,
      Unidade: item.school,
      Valor: formatCurrency(item.amount),
      Saldo: formatCurrency(item.balance),
      Status: item.status
    })),
    ...financialControl.allocations.map((item) => ({
      Codigo: item.id,
      Programa: item.program,
      Unidade: item.school,
      Valor: formatCurrency(item.receivedAmount),
      Saldo: formatCurrency(item.currentBalance),
      Status: item.status
    })),
    ...unitBalances.map((item) => ({
      Codigo: item.id,
      Exercicio: item.exerciseYear,
      Bloco: item.block,
      Programa: item.program,
      Unidade: item.school,
      Tipo: item.resourceType === "custeio" ? "Custeio" : item.resourceType === "capital" ? "Capital" : item.resourceType,
      SaldoAnterior: formatCurrency(item.previousBalance),
      ValorCreditado: formatCurrency(item.creditedAmount),
      Rendimento: formatCurrency(item.yieldAmount),
      ValorGasto: formatCurrency(item.spentAmount),
      SaldoFinal: formatCurrency(item.finalBalance),
      Valor: formatCurrency(item.creditedAmount),
      Saldo: formatCurrency(item.finalBalance),
      Status: "Controle Financeiro"
    }))
  ];

  const accountabilityRows = [
    ...accountabilities.map((item) => ({
      Unidade: item.school,
      Referencia: item.reference,
      Prazo: formatDate(item.dueDate),
      Status: item.status
    })),
    ...financialControl.reports.map((item) => ({
      Unidade: item.school,
      Referencia: item.reference,
      Prazo: formatDate(item.dueDate),
      Status: item.status
    }))
  ];

  const regularityRows = units.map((unit) => {
    const council = councils.find((item) => item.school === unit.name);
    const pending = accountabilities.filter((item) => item.school === unit.name && ["pendente", "vencido"].includes(item.status)).length;
    return {
      Unidade: unit.name,
      Tipo: unit.type,
      Conselho: council?.status ?? "sem_conselho",
      Pendencias: pending
    };
  });

  return (
    <div className="space-y-6">
      <ModuleHeader
        title="Relatórios"
        description="Exporte dados operacionais do GPPE em CSV para acompanhamento, auditoria e consolidação interna."
        icon={FileBarChart}
      />

      <div className="grid gap-4">
        <ReportCard title="Conselhos" description="Status, presidência, mandato e unidade vinculada." filename="relatorio-conselhos" rows={councilRows} />
        <FinancialResourcesCard unitBalances={unitBalances} receivables={receivables} resourceRows={resourceRows} />
        <ReportCard title="Prestação de contas" description="Unidade, referência, prazo e status da prestação." filename="relatorio-prestacao-contas" rows={accountabilityRows} />
        <ReportCard title="Regularidade" description="Visão consolidada por unidade, tipo, conselho e pendências." filename="relatorio-regularidade" rows={regularityRows} />
      </div>
    </div>
  );
}
