import { History } from "lucide-react";
import { ModuleHeader } from "@/components/module-header";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Histórico de alterações — EduConecta GPPE" };
export const dynamic = "force-dynamic";

const ACOES: Record<string, string> = { create: "criou", update: "alterou", delete: "excluiu" };
const MODULOS: Record<string, string> = {
  school_units: "Unidades", school_councils: "Conselhos", council_members: "Membros do conselho",
  resource_transfers: "Recursos", accountabilities: "Prestação de contas", documents: "Documentos",
  alerts: "Alertas", financial_unit_balances: "Controle Financeiro", profiles: "Usuários"
};

export default async function HistoricoPage() {
  const supabase = await createClient();
  const [{ data: logs }, { data: units }] = await Promise.all([
    supabase.from("audit_logs")
      .select("id,user_name,user_email,action,entity_type,school_unit_id,changed_fields,created_at")
      .order("created_at", { ascending: false }).limit(200),
    supabase.from("school_units").select("id,name")
  ]);
  const unitName = new Map((units ?? []).map((u) => [u.id, u.name]));
  const rows = logs ?? [];

  return (
    <div className="space-y-6">
      <ModuleHeader title="Histórico de alterações" description="Quem fez cada mudança, em qual unidade e quando. Visível só para administrador e técnicos GPPE." icon={History} />
      <section className="overflow-x-auto rounded-md border border-slate-200 bg-white shadow-soft">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b bg-slate-50 text-xs uppercase text-slate-500">
            <th className="px-4 py-3">Data/hora</th><th className="px-4 py-3">Quem</th><th className="px-4 py-3">Ação</th>
            <th className="px-4 py-3">Módulo</th><th className="px-4 py-3">Unidade</th><th className="px-4 py-3">Campos alterados</th>
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b last:border-0">
                <td className="whitespace-nowrap px-4 py-3">{new Date(r.created_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</td>
                <td className="px-4 py-3 font-bold text-sme-navy">{r.user_name ?? r.user_email ?? "—"}</td>
                <td className="px-4 py-3">{ACOES[r.action] ?? r.action}</td>
                <td className="px-4 py-3">{MODULOS[r.entity_type] ?? r.entity_type}</td>
                <td className="px-4 py-3">{r.school_unit_id ? unitName.get(r.school_unit_id) ?? "—" : "SME/GPPE"}</td>
                <td className="px-4 py-3 text-slate-600">{(r.changed_fields ?? []).join(", ") || "—"}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">Nenhuma alteração registrada ainda. O histórico passa a valer a partir da ativação.</td></tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
