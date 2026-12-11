import type { SchoolUnit } from "@/lib/types";

/**
 * O tipo gravado em school_units.type veio trocado na importação
 * (creches como "escola" e escolas como "creche"). O nome da unidade
 * é a fonte confiável para exibição; o SQL de correção do dado fica em
 * workspace/educonecta-gppe/corrigir-tipo-unidades.sql.
 */
export function schoolUnitTypeLabel(name: string, storedType?: string | null): SchoolUnit["type"] {
  const normalized = name.trim().toLowerCase();
  if (normalized.startsWith("creche")) return "Creche";
  if (normalized.startsWith("cemei")) return "CEMEI";
  if (
    normalized.startsWith("e.m") ||
    normalized.startsWith("em ") ||
    normalized.startsWith("escola")
  ) {
    return "Escola";
  }
  const labels: Record<string, SchoolUnit["type"]> = {
    escola: "Escola",
    creche: "Creche",
    cemei: "CEMEI",
    conveniada: "Conveniada"
  };
  return labels[storedType ?? ""] ?? "Escola";
}
