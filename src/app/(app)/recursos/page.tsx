import type { Metadata } from "next";
import { Landmark, Plus } from "lucide-react";
import { ExportButtons } from "@/components/export-buttons";
import { FinancialControlPanel } from "@/components/financial-control-panel";
import { ResourceForm } from "@/components/linked-record-forms";
import { ModuleHeader } from "@/components/module-header";
import { ResourcesOverview } from "@/components/resources-overview";
import { ResourcesExplorer } from "@/components/v4-filter-panels";
import { getFinancialControl, getResources, getSchoolUnitOptions } from "@/lib/supabase/queries";
import { formatCurrency, formatDate } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Recursos",
  description: "Acompanhamento de repasses, saldos, planejamento e controle financeiro."
};

export const revalidate = 60;

export default async function ResourcesPage() {
  const [resources, financialControl, schools] = await Promise.all([getResources(), getFinancialControl(), getSchoolUnitOptions()]);

  return (
    <div className="space-y-6">
      <ModuleHeader
        title="Controle de Recursos"
        description="Registre programas, fontes, valores liberados, saldo disponível e situação de execução por unidade escolar."
        icon={Landmark}
        action={
          <a href="#novo-recurso" className="inline-flex h-10 items-center gap-2 rounded-md bg-sme-blue px-3 text-sm font-semibold text-white hover:bg-sme-navy">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Novo recurso
          </a>
        }
      />
      <nav className="flex gap-2 overflow-x-auto rounded-md border border-slate-200 bg-white p-2 shadow-soft">
        {[
          ["/recursos", "Recursos"],
          ["/controle-financeiro", "Controle Financeiro"],
          ["/fnde-pdde", "FNDE/PDDE"],
          ["/ranking-saldos", "Saldos parados"],
          ["/central-prazos", "Central de Prazos"]
        ].map(([href, label]) => (
          <a key={href} href={href} className="whitespace-nowrap rounded-md px-3 py-2 text-sm font-bold text-slate-700 hover:bg-blue-50 hover:text-sme-blue">
            {label}
          </a>
        ))}
      </nav>
      <section id="novo-recurso">
        <ResourceForm schools={schools} />
      </section>
      <FinancialControlPanel control={financialControl} />
      <ResourcesOverview resources={resources} />
      <ExportButtons
        filename="recursos-gppe"
        rows={resources.map((item) => ({
          Código: item.id,
          Programa: item.program,
          Unidade: item.school,
          Tipo: item.category ?? "",
          Valor: item.amount,
          Liberado: formatDate(item.releasedAt),
          Saldo: item.balance,
          Status: item.status
        }))}
      />
      <ResourcesExplorer rows={resources} />
    </div>
  );
}
