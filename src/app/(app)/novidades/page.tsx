import Link from "next/link";
import { ArrowUpRight, Megaphone } from "lucide-react";
import { ModuleHeader } from "@/components/module-header";
import { NewsSuggestionForm } from "@/components/news-suggestion-form";
import { NEWS_CATEGORIES, NEWS_SOURCES, getNewsItems, type NewsCategory, type NewsSource } from "@/lib/news";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Novidades — EduConecta GPPE" };
export const dynamic = "force-dynamic";

const CATEGORY_STYLE: Record<NewsCategory, string> = {
  "Adesão": "bg-sme-red text-white",
  "Prazo": "bg-sme-yellow/30 text-sme-navy ring-1 ring-sme-yellow",
  "Repasse": "bg-emerald-100 text-emerald-900",
  "Resolução": "bg-sme-blue-soft text-sme-blue",
  "Novidade": "bg-sme-surface text-sme-navy ring-1 ring-sme-line",
  "Evento": "bg-violet-100 text-violet-900",
  "Formação": "bg-sky-100 text-sky-900"
};

export default async function NovidadesPage({
  searchParams
}: {
  searchParams?: Promise<{ fonte?: string; categoria?: string; busca?: string }>;
}) {
  const params = (await searchParams) ?? {};
  const fonte = (params.fonte ?? "") as NewsSource | "";
  const categoria = (params.categoria ?? "") as NewsCategory | "";
  const busca = (params.busca ?? "").trim().toLowerCase();

  const all = await getNewsItems(100);
  const items = all.filter((item) => {
    if (fonte && item.source !== fonte) return false;
    if (categoria && item.category !== categoria) return false;
    if (busca && !`${item.title} ${item.summary ?? ""}`.toLowerCase().includes(busca)) return false;
    return true;
  });
  const highlights = items.filter((item) => item.isHighlight);

  return (
    <div className="space-y-6">
      <ModuleHeader
        title="Novidades"
        description="FNDE, MEC e Undime em primeira mão: adesões, prazos, repasses e resoluções, sempre com o link para a fonte oficial."
        icon={Megaphone}
      />

      <form method="get" className="flex flex-wrap gap-2 rounded-2xl border border-sme-line bg-white p-4 shadow-soft-sm">
        <select name="fonte" defaultValue={fonte} className="h-10 rounded-xl border border-sme-line bg-white px-3 text-sm font-semibold text-sme-navy" aria-label="Fonte">
          <option value="">Todas as fontes</option>
          {(Object.keys(NEWS_SOURCES) as NewsSource[]).map((key) => (
            <option key={key} value={key}>{NEWS_SOURCES[key]}</option>
          ))}
        </select>
        <select name="categoria" defaultValue={categoria} className="h-10 rounded-xl border border-sme-line bg-white px-3 text-sm font-semibold text-sme-navy" aria-label="Etiqueta">
          <option value="">Todas as etiquetas</option>
          {NEWS_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </select>
        <input
          name="busca"
          defaultValue={params.busca ?? ""}
          placeholder="Buscar por palavra..."
          className="h-10 min-w-52 flex-1 rounded-xl border border-sme-line px-3 text-sm text-sme-ink"
        />
        <button type="submit" className="inline-flex h-10 items-center rounded-xl bg-sme-navy px-4 text-sm font-semibold text-white hover:bg-sme-blue">
          Filtrar
        </button>
        {(fonte || categoria || busca) && (
          <Link href="/novidades" className="inline-flex h-10 items-center rounded-xl border border-sme-line px-4 text-sm font-semibold text-sme-navy">
            Limpar
          </Link>
        )}
      </form>

      {highlights.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display font-bold text-sme-navy">Em destaque</h2>
          {highlights.map((item) => (
            <NewsCard key={item.id} item={item} highlight />
          ))}
        </section>
      )}

      <section className="space-y-3">
        <h2 className="font-display font-bold text-sme-navy">
          {highlights.length > 0 ? "Todas as novidades" : "Últimas novidades"} ({items.length})
        </h2>
        {items.length ? (
          items.map((item) => <NewsCard key={item.id} item={item} />)
        ) : (
          <div className="rounded-2xl border border-sme-line bg-white p-8 text-center text-sm text-sme-muted shadow-soft-sm">
            Nenhuma novidade encontrada com esses filtros. A coleta traz FNDE, MEC e Undime duas vezes ao dia.
          </div>
        )}
      </section>
      <section className="rounded-2xl border border-sme-line bg-white p-5 shadow-soft-sm">
        <h2 className="font-display font-bold text-sme-navy">Sugerir uma notícia</h2>
        <p className="mt-1 text-sm text-sme-muted">Viu uma notícia do FNDE, do MEC ou da Undime que a rede precisa saber? Envie aqui.</p>
        <div className="mt-4 max-w-2xl">
          <NewsSuggestionForm />
        </div>
      </section>
      <p className="text-xs text-sme-muted">
        Fonte: páginas oficiais de notícias do FNDE, do MEC e da Undime. O título abre a notícia original.
      </p>
    </div>
  );
}

function NewsCard({ item, highlight = false }: { item: Awaited<ReturnType<typeof getNewsItems>>[number]; highlight?: boolean }) {
  return (
    <article className={`rounded-2xl border bg-white p-5 shadow-soft-sm ${highlight ? "border-sme-yellow ring-1 ring-sme-yellow" : "border-sme-line"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-sme-navy px-2 py-1 text-xs font-bold text-white">{NEWS_SOURCES[item.source]}</span>
        <span className={`rounded-full px-2 py-1 text-xs font-bold ${CATEGORY_STYLE[item.category]}`}>{item.category}</span>
        {item.isHighlight && <span className="rounded-full bg-sme-red px-2 py-1 text-xs font-bold text-white">Destaque</span>}
        {item.publishedAt && <span className="text-xs font-semibold text-sme-muted">{formatDate(item.publishedAt)}</span>}
      </div>
      <a href={item.url} target="_blank" rel="noopener noreferrer" className="mt-3 flex items-start justify-between gap-3 hover:underline">
        <h3 className="font-display text-lg font-bold leading-snug text-sme-navy">{item.title}</h3>
        <ArrowUpRight className="mt-1 h-5 w-5 shrink-0 text-sme-blue" aria-hidden="true" />
      </a>
      {item.summary && <p className="mt-2 text-sm leading-6 text-sme-muted">{item.summary}</p>}
    </article>
  );
}
