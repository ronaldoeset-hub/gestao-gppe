import { MessageSquare } from "lucide-react";
import { ContactForm } from "@/components/contact-form";
import { ModuleHeader } from "@/components/module-header";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Fale Conosco — EduConecta GPPE" };
export const dynamic = "force-dynamic";

type ContactRow = {
  id: string;
  name: string;
  email: string | null;
  subject: string;
  message: string;
  status: string;
  created_at: string;
};

export default async function FaleConoscoPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  let isStaff = false;
  let defaultName = "";
  let defaultEmail = "";
  let messages: ContactRow[] = [];

  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name, role, access_status")
      .eq("id", user.id)
      .maybeSingle();
    defaultName = profile?.full_name ?? "";
    defaultEmail = user.email ?? "";
    isStaff = profile?.access_status === "aprovado" && (profile?.role === "admin_sme" || profile?.role === "tecnico_gppe");
    if (isStaff) {
      const { data } = await supabase
        .from("gppe_contact_messages")
        .select("id,name,email,subject,message,status,created_at")
        .order("created_at", { ascending: false })
        .limit(50);
      messages = (data ?? []) as ContactRow[];
    }
  }

  return (
    <div className="space-y-6">
      <ModuleHeader
        title="Fale Conosco"
        description="Fale com a Gerência de Projetos e Programas Educacionais (GPPE). Sua mensagem chega à equipe, que responde pelo assunto — sem expor o contato pessoal de nenhum técnico."
        icon={MessageSquare}
      />

      <section className="rounded-2xl border border-sme-line bg-white p-5 shadow-soft-sm">
        <h2 className="font-display font-bold text-sme-navy">Enviar mensagem à GPPE</h2>
        <p className="mt-1 text-sm text-sme-muted">Dúvida sobre prestação de contas, conselho, recursos ou acesso ao sistema.</p>
        <div className="mt-4 max-w-2xl">
          <ContactForm defaultName={defaultName} defaultEmail={defaultEmail} />
        </div>
      </section>

      {isStaff && (
        <section className="rounded-2xl border border-sme-line bg-white p-5 shadow-soft-sm">
          <h2 className="font-display font-bold text-sme-navy">Mensagens recebidas ({messages.length})</h2>
          <p className="mt-1 text-sm text-sme-muted">Visível só para administrador e técnicos GPPE.</p>
          <div className="mt-4 space-y-3">
            {messages.length ? (
              messages.map((item) => (
                <article key={item.id} className={`rounded-xl border p-4 ${item.status === "pendente" ? "border-sme-yellow bg-amber-50/50" : "border-sme-line bg-sme-surface"}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sme-navy">{item.name}</span>
                    <span className="rounded-full bg-sme-navy px-2 py-0.5 text-xs font-bold text-white">{item.subject}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${item.status === "pendente" ? "bg-sme-yellow/30 text-sme-navy ring-1 ring-sme-yellow" : "bg-emerald-100 text-emerald-900"}`}>
                      {item.status === "pendente" ? "Pendente" : "Respondida"}
                    </span>
                    <span className="text-xs font-semibold text-sme-muted">{formatDate(item.created_at)}</span>
                  </div>
                  {item.email && <p className="mt-1 text-xs text-sme-muted">{item.email}</p>}
                  <p className="mt-2 text-sm leading-6 text-sme-ink">{item.message}</p>
                </article>
              ))
            ) : (
              <p className="text-sm text-sme-muted">Nenhuma mensagem recebida ainda.</p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
