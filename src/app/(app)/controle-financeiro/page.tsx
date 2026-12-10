import type { Metadata } from "next";
import { Calculator } from "lucide-react";
import { FinancialUnitBalancesPanel } from "@/components/financial-unit-balances-panel";
import { ModuleHeader } from "@/components/module-header";
import type {
  FinancialResourceType,
  FinancialUnitBalanceRow,
  FinancialUnitOption
} from "@/lib/financial-unit-balances";
import { isSupabaseEnabled } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Controle Financeiro",
  description: "Controle financeiro detalhado por unidade, programa, custeio e capital."
};

export const dynamic = "force-dynamic";

type SearchParams = {
  unidade?: string;
  exercicio?: string;
};

const TYPE_LABELS: Record<string, string> = {
  escola: "Escola",
  creche: "Creche",
  cemei: "CEMEI",
  conveniada: "Conveniada"
};

export default async function ControleFinanceiroPage({
  searchParams
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const requestedYear = Number(params.exercicio);
  const exerciseYear =
    Number.isInteger(requestedYear) && requestedYear >= 2000 && requestedYear <= 2100
      ? requestedYear
      : new Date().getFullYear();

  let units: FinancialUnitOption[] = [];
  let balances: FinancialUnitBalanceRow[] = [];
  let selectedUnit: FinancialUnitOption | null = null;
  let canEdit = false;
  let responsibleName = "";
  let updatedAt: string | null = null;
  let loadError = "";

  if (!isSupabaseEnabled()) {
    loadError = "Supabase não configurado neste ambiente. Nenhum valor demonstrativo foi carregado.";
  } else {
    try {
      const supabase = await createClient();
      const {
        data: { user },
        error: userError
      } = await supabase.auth.getUser();

      if (userError || !user) {
        loadError = "Sessão não encontrada. Entre novamente para ver o controle financeiro.";
      } else {
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("full_name, role, access_status, school_unit_id")
          .eq("id", user.id)
          .maybeSingle();

        if (profileError) throw profileError;

        canEdit =
          profile?.access_status === "aprovado" &&
          (profile.role === "admin_sme" || profile.role === "tecnico_gppe");
        responsibleName = canEdit ? profile?.full_name ?? "" : "";

        const { data: unitRows, error: unitsError } = await supabase
          .from("school_units")
          .select("id,name,inep,type,manager_name")
          .order("name", { ascending: true });

        if (unitsError) throw unitsError;

        units = (unitRows ?? []).map((unit) => ({
          id: unit.id,
          name: unit.name,
          inep: unit.inep ?? "",
          type: TYPE_LABELS[unit.type] ?? unit.type ?? "",
          manager: unit.manager_name ?? ""
        }));

        selectedUnit =
          units.find((unit) => unit.id === (canEdit ? params.unidade : profile?.school_unit_id)) ??
          units[0] ??
          null;

        if (selectedUnit) {
          const { data: balanceRows, error: balancesError } = await supabase
            .from("financial_unit_balances")
            .select(
              "id,school_unit_id,exercise_year,block_name,program_name,resource_type,previous_balance,credited_amount,yield_amount,spent_amount,final_balance,responsible_name,updated_at"
            )
            .eq("school_unit_id", selectedUnit.id)
            .eq("exercise_year", exerciseYear);

          if (balancesError) throw balancesError;

          balances = (balanceRows ?? []).map((row) => ({
            id: row.id,
            schoolUnitId: row.school_unit_id,
            exerciseYear: row.exercise_year,
            blockName: row.block_name,
            programName: row.program_name,
            resourceType: row.resource_type as FinancialResourceType,
            previousBalance: Number(row.previous_balance ?? 0),
            creditedAmount: Number(row.credited_amount ?? 0),
            yieldAmount: Number(row.yield_amount ?? 0),
            spentAmount: Number(row.spent_amount ?? 0),
            finalBalance: Number(row.final_balance ?? 0),
            responsibleName: row.responsible_name,
            updatedAt: row.updated_at
          }));

          responsibleName =
            balances.find((row) => row.responsibleName)?.responsibleName ?? responsibleName;
          updatedAt =
            balances
              .map((row) => row.updatedAt)
              .filter((value): value is string => Boolean(value))
              .sort()
              .at(-1) ?? null;
        }
      }
    } catch (error) {
      loadError =
        error instanceof Error
          ? `Não foi possível carregar o controle financeiro: ${error.message}`
          : "Não foi possível carregar o controle financeiro.";
    }
  }

  return (
    <div className="space-y-6">
      <ModuleHeader
        title="Controle Financeiro"
        description="Modelo detalhado por unidade e programa, com custeio e capital separados. Começa zerado; nenhum valor do arquivo HTML foi importado."
        icon={Calculator}
      />
      <nav className="flex gap-2 overflow-x-auto rounded-md border border-slate-200 bg-white p-2 shadow-soft">
        {[
          ["/recursos", "Recursos"],
          ["/controle-financeiro", "Controle Financeiro"],
          ["/fnde-pdde", "FNDE/PDDE"],
          ["/ranking-saldos", "Saldos parados"],
          ["/central-prazos", "Central de Prazos"]
        ].map(([href, label]) => (
          <a
            key={href}
            href={href}
            aria-current={href === "/controle-financeiro" ? "page" : undefined}
            className={`whitespace-nowrap rounded-md px-3 py-2 text-sm font-bold ${
              href === "/controle-financeiro"
                ? "bg-blue-50 text-sme-blue"
                : "text-slate-700 hover:bg-blue-50 hover:text-sme-blue"
            }`}
          >
            {label}
          </a>
        ))}
      </nav>
      <FinancialUnitBalancesPanel
        key={`${selectedUnit?.id ?? "sem-unidade"}-${exerciseYear}`}
        units={units}
        selectedUnit={selectedUnit}
        exerciseYear={exerciseYear}
        balances={balances}
        canEdit={canEdit}
        responsibleName={responsibleName}
        updatedAt={updatedAt}
        loadError={loadError}
      />
    </div>
  );
}
