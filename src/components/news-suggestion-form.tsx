"use client";

import { useState } from "react";
import { CheckCircle2, Send } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function NewsSuggestionForm() {
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSending(true);
    setError("");
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      const { error: insertError } = await supabase.from("gppe_news_suggestions").insert({
        user_id: user?.id ?? null,
        title: title.trim(),
        url: url.trim() || null,
        message: message.trim() || null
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
        <h3 className="font-display mt-3 text-lg font-bold text-sme-navy">Sugestão enviada!</h3>
        <p className="mt-1 text-sm text-sme-muted">A equipe GPPE vai conferir antes de publicar. Obrigado.</p>
        <button
          type="button"
          onClick={() => { setSent(false); setTitle(""); setUrl(""); setMessage(""); }}
          className="mt-4 rounded-xl bg-sme-navy px-4 py-2 text-sm font-semibold text-white hover:bg-sme-blue"
        >
          Sugerir outra notícia
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div>
        <label htmlFor="sugestao-titulo" className="block text-sm font-semibold text-sme-ink">
          Título da notícia <span className="text-sme-red">*</span>
        </label>
        <input
          id="sugestao-titulo"
          type="text"
          required
          maxLength={200}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ex: FNDE abre adesão ao PDDE Equidade 2027"
          className="mt-1.5 h-11 w-full rounded-xl border border-sme-line px-3 text-sm text-sme-ink outline-none focus:border-sme-blue focus:ring-2 focus:ring-sme-yellow/30"
        />
      </div>
      <div>
        <label htmlFor="sugestao-link" className="block text-sm font-semibold text-sme-ink">
          Link da notícia <span className="font-normal text-sme-muted">(opcional)</span>
        </label>
        <input
          id="sugestao-link"
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://www.gov.br/fnde/..."
          className="mt-1.5 h-11 w-full rounded-xl border border-sme-line px-3 text-sm text-sme-ink outline-none focus:border-sme-blue focus:ring-2 focus:ring-sme-yellow/30"
        />
      </div>
      <div>
        <label htmlFor="sugestao-mensagem" className="block text-sm font-semibold text-sme-ink">
          Por que essa notícia importa? <span className="font-normal text-sme-muted">(opcional)</span>
        </label>
        <textarea
          id="sugestao-mensagem"
          rows={3}
          maxLength={500}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Ex: prazo de adesão até sexta-feira, vale para as nossas escolas."
          className="mt-1.5 w-full resize-none rounded-xl border border-sme-line px-3 py-2.5 text-sm text-sme-ink outline-none focus:border-sme-blue focus:ring-2 focus:ring-sme-yellow/30"
        />
      </div>
      {error && <p className="text-sm font-semibold text-sme-red">{error}</p>}
      <button
        type="submit"
        disabled={sending || !title.trim()}
        className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-sme-navy px-5 text-sm font-semibold text-white transition hover:bg-sme-blue disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Send className="h-4 w-4" aria-hidden="true" />
        {sending ? "Enviando..." : "Enviar sugestão"}
      </button>
      <p className="text-xs text-sme-muted">A sugestão vai só para a equipe GPPE. Ela só aparece na aba Novidades depois que a GPPE conferir e aprovar.</p>
    </form>
  );
}
