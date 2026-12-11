import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { DataTable } from "@/components/data-table";
import { ModuleHeader } from "@/components/module-header";
import { ProfileManager } from "@/components/profile-manager";
import { SelfProfileForm } from "@/components/self-profile-form";
import { roleLabels, rolePermissions } from "@/lib/data";
import { getProfiles, getSchoolUnitOptions } from "@/lib/supabase/queries";
import { isSupabaseEnabled } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Perfis de acesso",
  description: "Consulta e gestão dos perfis de acesso do EduConecta GPPE."
};

export const dynamic = "force-dynamic";

export default async function RolesPage() {
  const [profiles, schools] = await Promise.all([getProfiles(), getSchoolUnitOptions()]);
  const user = isSupabaseEnabled()
    ? (await (await createClient()).auth.getUser()).data.user
    : null;
  const currentProfile = profiles.find((profile) => profile.id === user?.id);

  return (
    <div className="space-y-6">
      <ModuleHeader
        title="Perfis de acesso"
        description="Gestão de dados pessoais, senhas, vínculos institucionais e matriz de permissões da plataforma."
        icon={ShieldCheck}
      />

      <SelfProfileForm
        fullName={currentProfile?.fullName ?? user?.email ?? ""}
        phone={currentProfile?.phone ?? ""}
        email={user?.email}
      />

      <ProfileManager profiles={profiles} schools={schools} isAdmin={currentProfile?.role === "admin_sme"} currentUserId={user?.id} />

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-sme-ink">Usuários cadastrados</h2>
        <DataTable
          rows={profiles}
          emptyDescription="Nenhum perfil cadastrado foi encontrado."
          columns={[
            { key: "name", header: "Nome", render: (row) => <span className="font-semibold text-sme-ink">{row.fullName}</span> },
            { key: "role", header: "Perfil", render: (row) => roleLabels[row.role] },
            { key: "school", header: "Unidade", render: (row) => row.school },
            { key: "access", header: "Acesso", render: (row) => row.accessStatus ?? "aprovado" },
            { key: "phone", header: "Telefone", render: (row) => row.phone || "-" },
            { key: "createdAt", header: "Criado em", render: (row) => formatDate(row.createdAt) }
          ]}
        />
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        {rolePermissions.map((role) => (
          <article key={role.role} className="rounded-md border border-sme-line bg-white p-5 shadow-soft">
            <h2 className="text-lg font-bold text-sme-ink">{role.role}</h2>
            <ul className="mt-4 space-y-2">
              {role.permissions.map((permission) => (
                <li key={permission} className="flex items-center gap-2 text-sm text-sme-muted">
                  <span className="h-2 w-2 rounded-full bg-sme-yellow" />
                  {permission}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </section>
    </div>
  );
}
