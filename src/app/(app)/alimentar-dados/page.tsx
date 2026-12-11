import type { Metadata } from "next";
import { ClipboardCheck } from "lucide-react";
import { FeedDataTabs } from "@/components/feed-data-tabs";
import { ModuleHeader } from "@/components/module-header";
import { getSchoolUnitOptions } from "@/lib/supabase/queries";

export const metadata: Metadata = {
  title: "Alimentar dados",
  description: "Fluxo operacional para manter conselhos, recursos, prestações, alertas e documentos atualizados."
};

export const revalidate = 60;

export default async function FeedDataPage() {
  const schools = await getSchoolUnitOptions();
  return (
    <div className="space-y-6">
      <ModuleHeader
        title="Alimentar dados"
        description="Atualize as principais bases do EduConecta GPPE em um fluxo único, com vínculo direto às unidades escolares."
        icon={ClipboardCheck}
      />

      <FeedDataTabs schools={schools} />
    </div>
  );
}
