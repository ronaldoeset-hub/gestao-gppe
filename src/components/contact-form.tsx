"use client";

import { useState } from "react";
import { CheckCircle2, Send } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const SUBJECTS = ["Dúvida sobre prestação de contas", "Conselho escolar", "Recursos / PDDE", "Acesso ao sistema", "Outro assunto"] as const;

export function ContactForm({ defaultName = "", defaultEmail = "" }: { defaultName?: string; defaultEmail?: string }) {
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [subject, setSubject] = useState<(typeof SUBJECTS)[number]>(SUBJECTS[0]);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !message.trim()) return;
    setSending(true);
    setError("");
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      const { error: insertError } = await supabase.from("gppe_contact_messages").insert({
        user_id: user?.id ?? null,
        name: name.trim(),
        email: email.trim() || null,
        subject,
        message: message.trim()
      });
      if (insertError) throw insertError;
      setSent(true);
    } catch {
      setError("Não foi possível enviar agora. Tente novamente.");
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <div className="flex flex-col items-center rounded-2xl border border-emerald-200 bg-emerald-50 p-8 text-center">
        <CheckCircle2 className="h-12 w-12 text-emerald-600" aria-hidden="true" />
        <h3 className="font-display mt-3 text-lg font-bold text-sme-navy">Mensagem enviada!</h3>
        <p className="mt-1 text-sm text-sme-muted">A equipe GPPE vai responder. Obrigado pelo contato.</p>
        <button
          type="button"
          onClick={() => { setSent(false); setMessage(""); }}
          className="mt-4 rounded-xl bg-sme-navy px-4 py-2 text-sm font-semibold text-white hover:bg-sme-blue"
        >
          Enviar outra mensagem
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div>
        <label htmlFor="contato-nome" className="block text-sm font-semibold text-sme-ink">
          Seu nome <span className="text-sme-red">*</span>
        </label>
        <input
          id="contato-nome"
          type="text"
          required
          maxLength={120}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nome completo"
          className="mt-1.5 h-11 w-full rounded-xl border border-sme-line px-3 text-sm text-sme-ink outline-none focus:border-sme-blue focus:ring-2 focus:ring-sme-yellow/30"
        />
      </div>
      <div>
        <label htmlFor="contato-email" className="block text-sm font-semibold text-sme-ink">
          E-mail para resposta <span className="font-normal text-sme-muted">(opcional)</span>
        </label>
        <input
          id="contato-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="voce@exemplo.com"
          className="mt-1.5 h-11 w-full rounded-xl border border-sme-line px-3 text-sm text-sme-ink outline-none focus:border-sme-blue focus:ring-2 focus:ring-sme-yellow/30"
        />
      </div>
      <div>
        <label htmlFor="contato-assunto" className="block text-sm font-semibold text-sme-ink">
          Assunto
        </label>
        <select
          id="contato-assunto"
          value={subject}
          onChange={(e) => setSubject(e.target.value as (typeof SUBJECTS)[number])}
          className="mt-1.5 h-11 w-full rounded-xl border border-sme-line bg-white px-3 text-sm font-semibold text-sme-navy outline-none focus:border-sme-blue focus:ring-2 focus:ring-sme-yellow/30"
        >
          {SUBJECTS.map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="contato-mensagem" className="block text-sm font-semibold text-sme-ink">
          Mensagem <span className="text-sme-red">*</span>
        </label>
        <textarea
          id="contato-mensagem"
          required
          rows={5}
          maxLength={1000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Escreva sua dúvida ou solicitação para a equipe GPPE..."
          className="mt-1.5 w-full resize-none rounded-xl border border-sme-line px-3 py-2.5 text-sm text-sme-ink outline-none focus:border-sme-blue focus:ring-2 focus:ring-sme-yellow/30"
        />
      </div>
      {error && <p className="text-sm font-semibold text-sme-red">{error}</p>}
      <button
        type="submit"
        disabled={sending || !name.trim() || !message.trim()}
        className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-sme-navy px-5 text-sm font-semibold text-white transition hover:bg-sme-blue disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Send className="h-4 w-4" aria-hidden="true" />
        {sending ? "Enviando..." : "Enviar mensagem"}
      </button>
      <p className="text-xs text-sme-muted">Sua mensagem vai só para a equipe GPPE. Nenhum contato pessoal de técnico é exibido no site.</p>
    </form>
  );
}
