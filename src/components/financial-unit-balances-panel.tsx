"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useFormState, useFormStatus } from "react-dom";
import { Banknote, ClipboardCheck, Download, Maximize2, Printer, Save, WalletCards } from "lucide-react";
import { saveFinancialUnitBalances } from "@/lib/actions/financial-unit-balances";
import {
  FINANCIAL_BALANCE_BLOCKS,
  calculateFinalBalance,
  emptyFinancialBalanceValues,
  financialBalanceKey,
  type FinancialBalanceValues,
  type FinancialResourceType,
  type FinancialUnitBalanceRow,
  type FinancialUnitOption
} from "@/lib/financial-unit-balances";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { formatCurrency, formatDate } from "@/lib/utils";

const initialActionState = { ok: false, message: "" };
const RESOURCE_TYPES: FinancialResourceType[] = ["custeio", "capital"];
const FIELDS: Array<{
  key: keyof FinancialBalanceValues;
  label: (year: number) => string;
}> = [
  { key: "previousBalance", label: (year) => `Saldo Anterior ${year - 1}` },
  { key: "creditedAmount", label: (year) => `Valor Creditado ${year}` },
  { key: "yieldAmount", label: () => "Rendimento" },
  { key: "spentAmount", label: () => "Valor Gasto" }
];

type ValuesState = Record<string, Record<keyof FinancialBalanceValues, string>>;

function parseValue(value: string) {
  const raw = value.replace(/R\$/g, "").replace(/\s/g, "");
  const normalized = raw.includes(",")
    ? raw.replace(/\./g, "").replace(",", ".")
    : /^\d{1,3}(\.\d{3})+$/.test(raw)
      ? raw.replace(/\./g, "")
      : raw;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatMoneyInput(value: number) {
  return value ? value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "";
}

function initialValues(balances: FinancialUnitBalanceRow[]): ValuesState {
  const values: ValuesState = {};

  for (const block of FINANCIAL_BALANCE_BLOCKS) {
    for (const program of block.programs) {
      for (const resourceType of RESOURCE_TYPES) {
        const key = financialBalanceKey(block.name, program, resourceType);
        const row = balances.find(
          (item) => item.blockName === block.name && item.programName === program && item.resourceType === resourceType
        );
        const source = row ?? emptyFinancialBalanceValues();
        values[key] = {
          previousBalance: formatMoneyInput(source.previousBalance),
          creditedAmount: formatMoneyInput(source.creditedAmount),
          yieldAmount: formatMoneyInput(source.yieldAmount),
          spentAmount: formatMoneyInput(source.spentAmount)
        };
      }
    }
  }

  return values;
}

function numericValues(values: ValuesState, key: string): FinancialBalanceValues {
  const row = values[key];
  return {
    previousBalance: parseValue(row?.previousBalance ?? ""),
    creditedAmount: parseValue(row?.creditedAmount ?? ""),
    yieldAmount: parseValue(row?.yieldAmount ?? ""),
    spentAmount: parseValue(row?.spentAmount ?? "")
  };
}

function SaveButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      <Save className="h-4 w-4" aria-hidden="true" />
      {pending ? "Salvando..." : "Salvar controle financeiro"}
    </Button>
  );
}

export function FinancialUnitBalancesPanel({
  units,
  selectedUnit,
  exerciseYear,
  balances,
  canEdit,
  responsibleName,
  updatedAt,
  loadError
}: {
  units: FinancialUnitOption[];
  selectedUnit: FinancialUnitOption | null;
  exerciseYear: number;
  balances: FinancialUnitBalanceRow[];
  canEdit: boolean;
  responsibleName: string;
  updatedAt?: string | null;
  loadError?: string;
}) {
  const router = useRouter();
  const panelRef = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState<ValuesState>(() => initialValues(balances));
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    setExpanded(sessionStorage.getItem("financeiro-paisagem") === "1");
  }, []);
  const [state, formAction] = useFormState(saveFinancialUnitBalances, initialActionState);

  const totals = useMemo(() => {
    const total = {
      previousBalance: 0,
      creditedAmount: 0,
      creditedCusteio: 0,
      creditedCapital: 0,
      yieldAmount: 0,
      spentAmount: 0,
      finalBalance: 0
    };

    for (const block of FINANCIAL_BALANCE_BLOCKS) {
      for (const program of block.programs) {
        for (const resourceType of RESOURCE_TYPES) {
          const row = numericValues(values, financialBalanceKey(block.name, program, resourceType));
          total.previousBalance += row.previousBalance;
          total.creditedAmount += row.creditedAmount;
          total.yieldAmount += row.yieldAmount;
          total.spentAmount += row.spentAmount;
          total.finalBalance += calculateFinalBalance(row);
          if (resourceType === "custeio") total.creditedCusteio += row.creditedAmount;
          else total.creditedCapital += row.creditedAmount;
        }
      }
    }

    return total;
  }, [values]);

  const programFinalBalances = useMemo(
    () =>
      FINANCIAL_BALANCE_BLOCKS.flatMap((block) =>
        block.programs.map((program) => ({
          block: block.name,
          program,
          value: RESOURCE_TYPES.reduce(
            (sum, resourceType) =>
              sum + calculateFinalBalance(numericValues(values, financialBalanceKey(block.name, program, resourceType))),
            0
          )
        }))
      ),
    [values]
  );
  const maxProgramBalance = Math.max(1, ...programFinalBalances.map((item) => Math.abs(item.value)));

  function navigate(unitId: string, year: number) {
    const params = new URLSearchParams();
    if (unitId) params.set("unidade", unitId);
    params.set("exercicio", String(year));
    router.push(`/controle-financeiro?${params.toString()}`);
  }

  async function toggleLandscape() {
    const next = !expanded;
    setExpanded(next);
    sessionStorage.setItem("financeiro-paisagem", next ? "1" : "0");
    if (next) {
      try {
        const orientation = screen.orientation as ScreenOrientation & {
          lock?: (orientation: string) => Promise<void>;
        };
        await orientation.lock?.("landscape");
      } catch {
        // No computador e em alguns celulares, basta girar o aparelho.
      }
    }
  }

  function updateValue(key: string, field: keyof FinancialBalanceValues, value: string) {
    setValues((current) => ({
      ...current,
      [key]: { ...current[key], [field]: value }
    }));
  }

  function exportCsv() {
    if (!selectedUnit) return;
    const lines = [
      ["Unidade", "INEP", "Exercicio", "Bloco", "Programa", "Tipo", "Saldo anterior", "Creditado", "Rendimento", "Gasto", "Saldo final"]
    ];

    for (const block of FINANCIAL_BALANCE_BLOCKS) {
      for (const program of block.programs) {
        for (const resourceType of RESOURCE_TYPES) {
          const row = numericValues(values, financialBalanceKey(block.name, program, resourceType));
          lines.push([
            selectedUnit.name,
            selectedUnit.inep,
            String(exerciseYear),
            block.name,
            program,
            resourceType === "custeio" ? "Custeio" : "Capital",
            row.previousBalance.toFixed(2),
            row.creditedAmount.toFixed(2),
            row.yieldAmount.toFixed(2),
            row.spentAmount.toFixed(2),
            calculateFinalBalance(row).toFixed(2)
          ]);
        }
      }
    }

    const csv = lines.map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";")).join("\n");
    const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `controle-financeiro-${exerciseYear}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  if (!selectedUnit) {
    return (
      <section className="rounded-md border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
        <p className="font-bold">Nenhuma unidade disponível para este acesso.</p>
        <p className="mt-1">
          {loadError || "Confira se o usuário está aprovado e vinculado a uma unidade, ou se já existem unidades cadastradas."}
        </p>
      </section>
    );
  }

  return (
    <form ref={panelRef} action={formAction} className={expanded ? "financial-print fixed inset-0 z-50 space-y-6 overflow-auto bg-slate-50 p-4" : "financial-print space-y-6 bg-slate-50"}>
      <style>{`@page{size:A4 landscape;margin:10mm}@media print{header,aside,footer{display:none!important}main{max-width:none!important;padding:0!important}body{background:#fff!important}body::before{display:none!important}.financial-print{position:static!important;font-size:11px;background:#fff!important;padding:0!important}.financial-print>*{margin-top:8px!important}.financial-print *{box-shadow:none!important}.financial-print section{padding:10px!important;break-inside:avoid}.financial-print h2{font-size:16px!important}.financial-print h3{font-size:12px!important}.financial-print table{min-width:0!important;width:100%!important;font-size:10.5px}.financial-print th,.financial-print td{padding:4px 6px!important}.financial-print input,.financial-print select{border:0!important;height:auto!important;min-width:0!important;padding:2px!important;background:transparent!important;font-size:10.5px!important}.financial-print button{display:none!important}.financial-print .overflow-x-auto{overflow:visible!important}}`}</style>
      <input type="hidden" name="school_unit_id" value={selectedUnit.id} />
      <input type="hidden" name="exercise_year" value={exerciseYear} />

      <section aria-label="Resumo financeiro" className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <SummaryCard label={`Recebido em ${exerciseYear}`} value={totals.creditedAmount} icon={<Banknote className="h-5 w-5" />} />
        <SummaryCard label="Saldo em conta" value={totals.finalBalance} icon={<WalletCards className="h-5 w-5" />} highlight />
        <SummaryCard label="Custeio recebido" value={totals.creditedCusteio} />
        <SummaryCard label="Capital recebido" value={totals.creditedCapital} />
      </section>

      <section className="rounded-md border border-slate-200 bg-white p-5 shadow-soft">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <label className="block text-sm font-semibold text-slate-700 xl:col-span-2">
            Unidade / Escola
            <select
              value={selectedUnit.id}
              disabled={!canEdit}
              onChange={(event) => navigate(event.target.value, exerciseYear)}
              className="mt-2 h-11 w-full rounded-md border border-slate-300 bg-white px-3 outline-none focus:ring-2 focus:ring-sme-yellow disabled:bg-slate-100"
            >
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold text-slate-700">
            Exercício
            <select
              value={exerciseYear}
              onChange={(event) => navigate(selectedUnit.id, Number(event.target.value))}
              className="mt-2 h-11 w-full rounded-md border border-slate-300 bg-white px-3 outline-none focus:ring-2 focus:ring-sme-yellow"
            >
              {[exerciseYear - 2, exerciseYear - 1, exerciseYear, exerciseYear + 1, exerciseYear + 2]
                .filter((year, index, years) => years.indexOf(year) === index)
                .map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
            </select>
          </label>
          <label className="block text-sm font-semibold text-slate-700">
            Responsável (técnico)
            <input
              name="responsible_name"
              defaultValue={responsibleName}
              readOnly={!canEdit}
              placeholder="—"
              className="mt-2 h-11 w-full rounded-md border border-slate-300 px-3 outline-none focus:ring-2 focus:ring-sme-yellow read-only:bg-slate-100"
            />
          </label>
          <Meta label="Tipo" value={selectedUnit.type || "Não informado"} />
          <Meta label="Código INEP" value={selectedUnit.inep || "Não informado"} />
          <Meta label="Gestor(a)" value={selectedUnit.manager || "Não informado"} />
          <Meta label="Data da atualização" value={updatedAt ? formatDate(updatedAt) : "Ainda não lançado"} />
        </div>

        {!canEdit ? (
          <p className="mt-4 rounded-md bg-blue-50 px-3 py-2 text-sm font-semibold text-sme-blue">
            Acesso da unidade: somente visualização da própria escola.
          </p>
        ) : null}
        {loadError ? <p className="mt-4 text-sm font-semibold text-red-700">{loadError}</p> : null}
      </section>

      <section aria-label="Resumo detalhado desta unidade" className="space-y-3">
        <h2 className="text-lg font-bold text-sme-ink">Resumo desta unidade</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <DetailCard label={`Saldo Anterior ${exerciseYear - 1}`} value={totals.previousBalance} />
          <DetailCard label={`Creditado ${exerciseYear}`} value={totals.creditedAmount} />
          <DetailCard label="Rendimento" value={totals.yieldAmount} />
          <DetailCard label="Valor Gasto" value={totals.spentAmount} />
          <DetailCard label="Saldo Final" value={totals.finalBalance} highlight />
        </div>

        <div className="rounded-md border border-slate-200 bg-white p-5 shadow-soft">
          <h3 className="font-bold text-sme-ink">Saldo final por programa (C + K) — esta unidade</h3>
          {programFinalBalances.every((item) => item.value === 0) ? (
            <p className="mt-3 text-sm text-slate-500">Sem valores lançados ainda.</p>
          ) : (
            <div className="mt-4 space-y-2">
              {programFinalBalances.map((item) => (
                <div key={`${item.block}-${item.program}`} className="grid items-center gap-2 text-sm sm:grid-cols-[220px_1fr_130px]">
                  <span className="font-semibold text-slate-700">{item.program}</span>
                  <span className="h-5 overflow-hidden rounded bg-slate-100">
                    <span
                      className={`block h-full ${item.value < 0 ? "bg-red-600" : "bg-sme-blue"}`}
                      style={{ width: `${Math.max(2, (Math.abs(item.value) / maxProgramBalance) * 100)}%` }}
                    />
                  </span>
                  <span className={`text-right font-bold ${item.value < 0 ? "text-red-700" : "text-sme-ink"}`}>
                    {formatCurrency(item.value)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={toggleLandscape}>
          <Maximize2 className="h-4 w-4" aria-hidden="true" /> {expanded ? "Voltar ao tamanho normal" : "Abrir em paisagem"}
        </Button>
        <Button type="button" variant="secondary" onClick={exportCsv}>
          <Download className="h-4 w-4" aria-hidden="true" /> Esta escola (CSV)
        </Button>
        <Button type="button" variant="secondary" onClick={() => window.print()}>
          <Printer className="h-4 w-4" aria-hidden="true" /> Imprimir / PDF
        </Button>
      </div>

      {FINANCIAL_BALANCE_BLOCKS.map((block) => {
        const blockTotal = block.programs.reduce(
          (sum, program) =>
            sum +
            RESOURCE_TYPES.reduce(
              (programSum, resourceType) =>
                programSum +
                calculateFinalBalance(numericValues(values, financialBalanceKey(block.name, program, resourceType))),
              0
            ),
          0
        );

        return (
          <section key={block.name} className="overflow-hidden rounded-md border border-slate-200 bg-white shadow-soft">
            <div className="flex items-center justify-between gap-3 bg-sme-navy px-5 py-3 text-white">
              <h2 className="font-bold uppercase tracking-wide">{block.name}</h2>
              <span className={`font-bold ${blockTotal < 0 ? "text-red-200" : ""}`}>{formatCurrency(blockTotal)}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] border-collapse text-sm">
                <thead>
                  <tr className="bg-blue-50 text-sme-navy">
                    <th rowSpan={2} className="border-b border-r border-slate-200 px-3 py-2 text-left">
                      {block.name}
                    </th>
                    {FIELDS.map((field) => (
                      <th key={field.key} colSpan={2} className="border-b border-r border-slate-200 px-2 py-2 text-center">
                        {field.label(exerciseYear)}
                      </th>
                    ))}
                    <th colSpan={2} className="border-b border-r border-slate-200 px-2 py-2 text-center">
                      Saldo Final
                    </th>
                    <th rowSpan={2} className="border-b border-slate-200 px-2 py-2 text-center">
                      Total C+K
                    </th>
                  </tr>
                  <tr className="bg-slate-100 text-xs text-slate-600">
                    {[...FIELDS, null].flatMap((field, index) => [
                      <th key={`${index}-c`} className="border-b border-r border-slate-200 px-2 py-1 text-center">
                        C
                      </th>,
                      <th key={`${index}-k`} className="border-b border-r border-slate-200 px-2 py-1 text-center">
                        K
                      </th>
                    ])}
                  </tr>
                </thead>
                <tbody>
                  {block.programs.map((program) => {
                    const finals = RESOURCE_TYPES.map((resourceType) =>
                      calculateFinalBalance(numericValues(values, financialBalanceKey(block.name, program, resourceType)))
                    );
                    return (
                      <tr key={program} className="border-b border-slate-100">
                        <th className="border-r border-slate-200 px-3 py-2 text-left font-bold text-sme-ink">{program}</th>
                        {FIELDS.flatMap((field) =>
                          RESOURCE_TYPES.map((resourceType) => {
                            const key = financialBalanceKey(block.name, program, resourceType);
                            return (
                              <td key={`${field.key}-${resourceType}`} className="border-r border-slate-200 p-1">
                                <input
                                  name={`${key}::${field.key}`}
                                  type="text"
                                  inputMode="decimal"
                                  autoComplete="off"
                                  value={values[key]?.[field.key] ?? ""}
                                  readOnly={!canEdit}
                                  onChange={(event) => updateValue(key, field.key, event.target.value)}
                                  onBlur={(event) => updateValue(key, field.key, formatMoneyInput(parseValue(event.target.value)))}
                                  onWheel={(event) => event.currentTarget.blur()}
                                  aria-label={`${program}, ${field.label(exerciseYear)}, ${resourceType}`}
                                  className="h-10 w-full min-w-24 rounded border border-amber-200 bg-amber-50 px-2 text-right outline-none focus:ring-2 focus:ring-sme-yellow read-only:border-slate-200 read-only:bg-slate-50"
                                />
                              </td>
                            );
                          })
                        )}
                        {finals.map((value, index) => (
                          <td
                            key={RESOURCE_TYPES[index]}
                            className={`border-r border-slate-200 bg-emerald-50 px-2 py-2 text-right font-semibold ${
                              value < 0 ? "text-red-700" : "text-emerald-800"
                            }`}
                          >
                            {formatCurrency(value)}
                          </td>
                        ))}
                        <td className={`px-2 py-2 text-right font-bold ${finals[0] + finals[1] < 0 ? "text-red-700" : "text-sme-ink"}`}>
                          {formatCurrency(finals[0] + finals[1])}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-slate-50 font-bold text-sme-ink">
                    <th className="border-r border-slate-200 px-3 py-2 text-left">TOTAL</th>
                    {FIELDS.flatMap((field) =>
                      RESOURCE_TYPES.map((resourceType) => {
                        const value = block.programs.reduce(
                          (sum, program) =>
                            sum + numericValues(values, financialBalanceKey(block.name, program, resourceType))[field.key],
                          0
                        );
                        return (
                          <td key={`${field.key}-${resourceType}`} className="border-r border-slate-200 px-2 py-2 text-right">
                            {formatCurrency(value)}
                          </td>
                        );
                      })
                    )}
                    {RESOURCE_TYPES.map((resourceType) => {
                      const value = block.programs.reduce(
                        (sum, program) =>
                          sum +
                          calculateFinalBalance(numericValues(values, financialBalanceKey(block.name, program, resourceType))),
                        0
                      );
                      return (
                        <td
                          key={resourceType}
                          className={`border-r border-slate-200 px-2 py-2 text-right ${value < 0 ? "text-red-700" : ""}`}
                        >
                          {formatCurrency(value)}
                        </td>
                      );
                    })}
                    <td className={`px-2 py-2 text-right ${blockTotal < 0 ? "text-red-700" : ""}`}>
                      {formatCurrency(blockTotal)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        );
      })}

      <p className="text-sm text-slate-600">
        <strong>C</strong> = Custeio · <strong>K</strong> = Capital · <strong>Saldo Final</strong> = Saldo Anterior + Valor
        Creditado + Rendimento − Valor Gasto · células amarelas são editáveis; verdes são calculadas; vermelho = saldo
        negativo.
      </p>

      {canEdit ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <FormMessage tone={state.ok ? "success" : state.message ? "error" : "neutral"}>
            {state.message || "Confira os valores antes de salvar. O controle começa zerado até o primeiro lançamento."}
          </FormMessage>
          <SaveButton />
        </div>
      ) : null}

      <section className="overflow-hidden rounded-md border border-slate-200 bg-white shadow-soft">
        <div className="flex items-start gap-3 border-b border-slate-200 px-5 py-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-blue-50 text-sme-blue">
            <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-lg font-bold text-sme-ink">Repasses do PDDE Info</h2>
            <p className="text-sm leading-6 text-slate-600">
              Parcelas creditadas e auditoria PDDE Info × EduConecta, abaixo do controle detalhado.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-sm">
            <thead>
              <tr className="bg-slate-100 text-left text-slate-700">
                {["Parcela", "Programa / ação", "Data do pagamento", "Custeio", "Capital", "Total", "Auditoria"].map(
                  (header) => (
                    <th key={header} className="border-b border-slate-200 px-4 py-3 font-bold">
                      {header}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  Aguardando mapeamento/auditoria do PDDE Info. Nenhum repasse foi importado ainda.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </form>
  );
}

function SummaryCard({
  label,
  value,
  icon,
  highlight = false
}: {
  label: string;
  value: number;
  icon?: React.ReactNode;
  highlight?: boolean;
}) {
  return (
    <div className={`rounded-md border p-5 shadow-soft ${highlight ? "border-sme-blue bg-sme-navy text-white" : "border-slate-200 bg-white"}`}>
      <div className="flex items-center justify-between gap-3">
        <p className={`text-sm font-bold ${highlight ? "text-blue-100" : "text-slate-600"}`}>{label}</p>
        {icon ? <span className={highlight ? "text-sme-yellow" : "text-sme-blue"}>{icon}</span> : null}
      </div>
      <p className={`mt-2 text-2xl font-bold ${value < 0 ? "text-red-600" : highlight ? "text-white" : "text-sme-ink"}`}>
        {formatCurrency(value)}
      </p>
    </div>
  );
}

function DetailCard({ label, value, highlight = false }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className={`rounded-md border p-4 shadow-soft ${highlight ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-white"}`}>
      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-2 text-lg font-bold ${value < 0 ? "text-red-700" : "text-sme-ink"}`}>{formatCurrency(value)}</p>
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-sm font-semibold text-slate-700">{label}</p>
      <p className="mt-2 flex min-h-11 items-center rounded-md border border-slate-200 bg-slate-50 px-3 text-sm text-sme-ink">
        {value}
      </p>
    </div>
  );
}
