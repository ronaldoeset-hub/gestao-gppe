import type { SchoolUnit } from "@/lib/types";
import { schoolUnits as mockSchoolUnits } from "@/lib/data";
import { isMockMode, isSupabaseEnabled } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { councilStatusFromMandateEnd } from "@/lib/council-status";
import { schoolUnitTypeLabel } from "@/lib/unit-type";

type SchoolUnitRow = {
  id: string;
  name: string;
  inep: string | null;
  cnpj: string | null;
  type: "escola" | "creche" | "cemei" | "conveniada";
  district: string | null;
  manager_name: string | null;
  phone: string | null;
  email: string | null;
  active: boolean;
  school_councils: { status: string; mandate_end: string }[] | null;
};

function councilStatusFromRows(
  rows: SchoolUnitRow["school_councils"]
): SchoolUnit["councilStatus"] {
  if (!rows || rows.length === 0) return "pendente";
  const latest = [...rows].sort((a, b) => b.mandate_end.localeCompare(a.mandate_end))[0];
  return councilStatusFromMandateEnd(latest?.mandate_end);
}

export async function getSchoolUnits(): Promise<SchoolUnit[]> {
  if (isMockMode()) return mockSchoolUnits;
  if (!isSupabaseEnabled()) return [];

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("school_units")
      .select(
        "id,name,inep,type,district,manager_name,active,school_councils(status,mandate_end)"
      )
      .eq("active", true)
      .order("name", { ascending: true });

    if (error || !data?.length) return [];

    return (data as SchoolUnitRow[]).map((unit) => ({
      id: unit.id,
      name: unit.name,
      inep: unit.inep ?? "",
      cnpj: "",
      type: schoolUnitTypeLabel(unit.name, unit.type),
      district: unit.district ?? "",
      manager: unit.manager_name ?? "",
      phone: "",
      email: "",
      councilStatus: councilStatusFromRows(unit.school_councils),
    }));
  } catch {
    return isMockMode() ? mockSchoolUnits : [];
  }
}

export async function getDashboardSummary() {
  if (isMockMode()) {
    return {
      totalUnidades: 55,
      totalRecebido: 8245320,
      totalExecutado: 4312780,
      saldoDisponivel: 3932540,
      conselhosVencidos: 3,
      conselhosVencendo90d: 7,
      prestacoesPendentes: 12,
    };
  }
  if (!isSupabaseEnabled()) return null;

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("v_dashboard_sme")
      .select("*")
      .single();

    if (error || !data) return null;
    return {
      totalUnidades: Number(data.total_unidades ?? 0),
      totalRecebido: Number(data.total_recebido ?? 0),
      totalExecutado: Number(data.total_executado ?? 0),
      saldoDisponivel: Number(data.saldo_disponivel ?? 0),
      conselhosVencidos: Number(data.conselhos_vencidos ?? 0),
      conselhosVencendo90d: Number(data.conselhos_vencendo_90d ?? 0),
      prestacoesPendentes: Number(data.prestacoes_pendentes ?? 0),
    };
  } catch {
    return null;
  }
}

export async function getRankingSaldosParados() {
  if (!isSupabaseEnabled()) return [];

  try {
    const supabase = await createClient();
    const ano = new Date().getFullYear();
    const { data: unidades } = await supabase
      .from("school_units")
      .select("id,name,type");
    const { data, error } = await supabase
      .from("financial_unit_balances")
      .select(
        "school_unit_id,previous_balance,credited_amount,yield_amount,spent_amount,final_balance,school_units(name,type)"
      )
      .eq("exercise_year", ano);

    if (error || !data) return [];

    const porUnidade = new Map<
      string,
      {
        school_unit_id: string;
        escola: string;
        tipo: string;
        saldo_total_parado: number;
        total_recebido: number;
        total_executado: number;
        percentual_execucao: number;
        num_alocacoes: number;
        ultima_liberacao: string | null;
      }
    >();

    for (const u of (unidades ?? []) as Array<Record<string, unknown>>) {
      const id = String(u.id ?? "");
      if (!id) continue;
      porUnidade.set(id, {
        school_unit_id: id,
        escola: String(u.name ?? "Unidade").includes("Antônio Luiz Gonçalves") ? `${String(u.name)} (não inaugurada)` : String(u.name ?? "Unidade"),
        tipo: schoolUnitTypeLabel(String(u.name ?? ""), String(u.type ?? "")),
        saldo_total_parado: 0,
        total_recebido: 0,
        total_executado: 0,
        percentual_execucao: 0,
        num_alocacoes: 0,
        ultima_liberacao: null
      });
    }

    for (const row of data as Array<Record<string, unknown>>) {
      const unidade = row.school_units as { name?: string; type?: string } | null;
      const id = String(row.school_unit_id ?? "");
      if (!id) continue;
      const atual =
        porUnidade.get(id) ??
        {
          school_unit_id: id,
          escola: unidade?.name ?? "Unidade",
          tipo: schoolUnitTypeLabel(unidade?.name ?? "", unidade?.type ?? ""),
          saldo_total_parado: 0,
          total_recebido: 0,
          total_executado: 0,
          percentual_execucao: 0,
          num_alocacoes: 0,
          ultima_liberacao: null
        };
      atual.saldo_total_parado += Number(row.final_balance ?? 0);
      atual.total_recebido +=
        Number(row.previous_balance ?? 0) +
        Number(row.credited_amount ?? 0) +
        Number(row.yield_amount ?? 0);
      atual.total_executado += Number(row.spent_amount ?? 0);
      atual.num_alocacoes += 1;
      porUnidade.set(id, atual);
    }

    return Array.from(porUnidade.values())
      .map((row) => ({
        ...row,
        percentual_execucao:
          row.total_recebido > 0
            ? Math.round((row.total_executado / row.total_recebido) * 1000) / 10
            : 0
      }))
      .sort((a, b) => b.saldo_total_parado - a.saldo_total_parado || a.escola.localeCompare(b.escola, "pt-BR"));
  } catch {
    return [];
  }
}
