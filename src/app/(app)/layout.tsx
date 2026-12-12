import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { PhonePrompt } from "@/components/phone-prompt";
import { isMockMode, isSupabaseEnabled } from "@/lib/supabase/config";
import { getAlerts } from "@/lib/supabase/queries";
import { createClient } from "@/lib/supabase/server";
import type { UserRole } from "@/lib/types";

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  // Demonstrativo só em desenvolvimento local (mock fora de produção).
  // Em produção, sem Supabase = fail-closed: ninguém entra como "admin".
  if (!isSupabaseEnabled()) {
    if (isMockMode() && process.env.NODE_ENV !== "production") {
      return (
        <AppShell role="admin_sme" fullName="Ambiente demonstrativo" pendingCount={0}>
          {children}
        </AppShell>
      );
    }
    redirect("/login");
  }

  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name, access_status, phone")
    .eq("id", user.id)
    .maybeSingle();

  // Perfil inexistente/pendente/bloqueado não renderiza o sistema.
  if (!profile || profile.access_status === "pendente") {
    redirect("/aguardando-aprovacao");
  }
  if (profile.access_status === "bloqueado") {
    redirect("/acesso-bloqueado");
  }
  if (profile.access_status !== "aprovado" || !profile.role) {
    redirect("/aguardando-aprovacao");
  }

  const role = profile.role as UserRole;
  const fullName =
    (profile.full_name as string) ??
    (user.user_metadata?.full_name as string) ??
    (user.user_metadata?.name as string) ??
    user.email ??
    null;

  let pendingCount = 0;
  let alertCount = 0;
  try {
    if (role === "admin_sme") {
      const { count } = await supabase
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("access_status", "pendente");
      pendingCount = count ?? 0;
    }
    const alerts = await getAlerts();
    alertCount = alerts.length;
  } catch {
    // Contadores são acessórios; o acesso já foi conferido acima.
  }

  return (
    <AppShell role={role} fullName={fullName} pendingCount={pendingCount} alertCount={alertCount}>
      {!profile.phone ? <PhonePrompt /> : null}
      {children}
    </AppShell>
  );
}
