import type { Council } from "@/lib/types";

/**
 * Fonte única para dias restantes e status do mandato do conselho.
 * Datas "YYYY-MM-DD" são interpretadas como data local (sem deslocamento
 * de fuso), para a data exibida e a contagem de dias baterem em qualquer tela.
 */
export function parseDateOnly(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  const parsed = new Date(value);
  parsed.setHours(0, 0, 0, 0);
  return parsed;
}

export function daysUntilDate(value?: string | null): number | null {
  if (!value) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((parseDateOnly(value).getTime() - today.getTime()) / 86400000);
}

export function councilStatusFromMandateEnd(mandateEnd?: string | null): Council["status"] {
  const days = daysUntilDate(mandateEnd);
  if (days === null) return "pendente";
  if (days < 0) return "vencido";
  if (days <= 90) return "atencao";
  return "regular";
}

export function councilCounts(councils: Council[]) {
  return {
    total: councils.length,
    vencidos: councils.filter((item) => item.status === "vencido").length,
    vencendo90d: councils.filter((item) => item.status === "atencao").length,
    regulares: councils.filter((item) => item.status === "regular").length,
    pendentes: councils.filter((item) => item.status === "pendente").length
  };
}
