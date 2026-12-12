"use server";

import { revalidatePath } from "next/cache";
import {
  FINANCIAL_BALANCE_BLOCKS,
  isKnownFinancialProgram,
  type FinancialResourceType
} from "@/lib/financial-unit-balances";
import { createClient } from "@/lib/supabase/server";

type FormActionState = {
  ok: boolean;
  message: string;
};

const STAFF_ROLES = new Set(["admin_sme", "tecnico_gppe"]);
const RESOURCE_TYPES: FinancialResourceType[] = ["custeio", "capital"];
const VALUE_FIELDS = [
  ["previous_balance", "previousBalance"],
  ["credited_amount", "creditedAmount"],
  ["yield_amount", "yieldAmount"],
  ["spent_amount", "spentAmount"]
] as const;

function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function money(formData: FormData, key: string) {
  const raw = text(formData, key).replace(/\s/g, "");
  if (!raw) return 0;

  // Aceita tanto 1234.56 (input number) quanto 1.234,56 (digitação pt-BR).
  const normalized = raw.includes(",") ? raw.replace(/\./g, "").replace(",", ".") : raw;
  const value = Number(normalized);
  return Number.isFinite(value) ? Math.round(value * 100) / 100 : Number.NaN;
}

export async function saveFinancialUnitBalances(
  _state: FormActionState,
  formData: FormData
): Promise<FormActionState> {
  const schoolUnitId = text(formData, "school_unit_id");
  const exerciseYear = Number(text(formData, "exercise_year"));
  const responsibleName = text(formData, "responsible_name") || null;

  if (!schoolUnitId) return { ok: false, message: "Selecione uma unidade escolar." };
  if (!Number.isInteger(exerciseYear) || exerciseYear < 2000 || exerciseYear > 2100) {
    return { ok: false, message: "Informe um exercício válido." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: userError
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { ok: false, message: "Sessão expirada. Entre novamente para salvar." };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, access_status")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    return { ok: false, message: `Erro ao conferir o perfil: ${profileError.message}` };
  }

  if (!profile || profile.access_status !== "aprovado" || !STAFF_ROLES.has(profile.role)) {
    return { ok: false, message: "Somente administrador SME e técnicos GPPE aprovados podem salvar." };
  }

  const rows = [];

  for (const block of FINANCIAL_BALANCE_BLOCKS) {
    for (const programName of block.programs) {
      if (!isKnownFinancialProgram(block.name, programName)) continue;

      for (const resourceType of RESOURCE_TYPES) {
        const prefix = `${block.name}::${programName}::${resourceType}`;
        const row: Record<string, string | number | null> = {
          school_unit_id: schoolUnitId,
          exercise_year: exerciseYear,
          block_name: block.name,
          program_name: programName,
          resource_type: resourceType,
          responsible_name: responsibleName,
          updated_by: user.id,
          updated_at: new Date().toISOString()
        };

        for (const [column, field] of VALUE_FIELDS) {
          const value = money(formData, `${prefix}::${field}`);
          if (!Number.isFinite(value) || value < 0) {
            return {
              ok: false,
              message: `Confira os valores de ${programName} (${resourceType}): use apenas números maiores ou iguais a zero.`
            };
          }
          row[column] = value;
        }

        rows.push(row);
      }
    }
  }

  const { error } = await supabase
    .from("financial_unit_balances")
    .upsert(rows, { onConflict: "school_unit_id,exercise_year,program_name,resource_type" });

  if (error) {
    return { ok: false, message: `Erro ao salvar: ${error.message}` };
  }

  revalidatePath("/controle-financeiro");
  revalidatePath("/recursos");
  revalidatePath("/ranking-saldos");
  revalidatePath("/dashboard");
  revalidatePath("/relatorios");

  return { ok: true, message: "Controle financeiro salvo com sucesso." };
}
