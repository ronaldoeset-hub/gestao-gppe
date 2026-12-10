import Link from "next/link";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { institutionalNoticeText } from "@/components/institutional-notice";

export const metadata = {
  title: "Aviso Institucional - EduConecta GPPE",
  description: "Aviso sobre acesso, conferência de dados e uso institucional do EduConecta GPPE."
};

export default function InstitutionalNoticePage() {
  return (
    <main className="min-h-screen bg-[#f3f7fb] px-5 py-8 text-sme-ink">
      <section className="mx-auto max-w-4xl rounded-md border border-slate-200 bg-white p-6 shadow-soft">
        <Link href="/login" className="inline-flex items-center gap-2 text-sm font-bold text-sme-blue hover:text-sme-navy">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Voltar
        </Link>

        <div className="mt-6 flex items-start gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md bg-sme-yellow text-sme-ink">
            <ShieldAlert className="h-8 w-8" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-black uppercase tracking-wide text-amber-500">Secretaria Municipal de Educação de Águas Lindas de Goiás · GPPE</p>
            <h1 className="mt-2 text-3xl font-black text-sme-ink">Aviso Institucional — EduConecta GPPE</h1>
          </div>
        </div>

        <div className="mt-6 space-y-4 text-sm leading-7 text-slate-700">
          <p>{institutionalNoticeText}</p>
          <p>
            A plataforma organiza informações educacionais da rede, incluindo unidades, conselhos, recursos,
            documentos, prazos, prestação de contas e relatórios.
          </p>
          <p>
            A eventual utilização por qualquer instituição depende de validação técnica, administrativa e jurídica, incluindo definição de responsabilidades,
            regras de acesso, política de dados, rotina de backup e demais controles necessários.
          </p>
          <p>
            Registre somente informações necessárias ao acompanhamento institucional e evite inserir dados pessoais
            sensíveis ou documentos sigilosos sem autorização e tratamento formal adequados.
          </p>
          <p>
            A área de parceiros possui finalidade exclusivamente publicitária e não representa recomendação oficial, credenciamento,
            preferência ou garantia de contratação.
          </p>
        </div>
      </section>
    </main>
  );
}
