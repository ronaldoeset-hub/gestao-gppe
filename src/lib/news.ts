import { createClient } from "@/lib/supabase/server";
import { isSupabaseEnabled } from "@/lib/supabase/config";

export type NewsSource = "fnde" | "mec" | "undime" | "undime_go" | "prefeitura" | "sme";
export type NewsCategory = "Adesão" | "Prazo" | "Repasse" | "Resolução" | "Novidade" | "Evento" | "Formação";

export type NewsItem = {
  id: string;
  source: NewsSource;
  sourceName: string;
  title: string;
  summary: string | null;
  url: string;
  publishedAt: string | null;
  category: NewsCategory;
  isHighlight: boolean;
};

export const NEWS_SOURCES: Record<NewsSource, string> = {
  fnde: "FNDE",
  mec: "MEC",
  undime: "Undime",
  undime_go: "Undime GO",
  prefeitura: "Prefeitura",
  sme: "SME"
};

export const NEWS_CATEGORIES: NewsCategory[] = ["Adesão", "Prazo", "Repasse", "Resolução", "Novidade", "Evento", "Formação"];

type NewsRow = {
  id: string;
  source: NewsSource;
  source_name: string;
  title: string;
  summary: string | null;
  url: string;
  published_at: string | null;
  category: NewsCategory;
  is_highlight: boolean;
};

function toNewsItem(row: NewsRow): NewsItem {
  return {
    id: row.id,
    source: row.source,
    sourceName: row.source_name,
    title: row.title,
    summary: row.summary,
    url: row.url,
    publishedAt: row.published_at,
    category: row.category,
    isHighlight: row.is_highlight
  };
}

export async function getNewsItems(limit = 50): Promise<NewsItem[]> {
  if (!isSupabaseEnabled()) return [];
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("gppe_news_items")
      .select("id,source,source_name,title,summary,url,published_at,category,is_highlight")
      .order("published_at", { ascending: false, nullsFirst: false })
      .order("fetched_at", { ascending: false })
      .limit(limit);
    if (error || !data?.length) return [];
    return (data as NewsRow[]).map(toNewsItem);
  } catch {
    return [];
  }
}

/** Destaques para o card no topo do Início: adesão/prazo em destaque, no máximo 3. */
export async function getNewsHighlights(limit = 3): Promise<NewsItem[]> {
  const items = await getNewsItems(50);
  const highlights = items.filter((item) => item.isHighlight);
  const urgent = items.filter(
    (item) => !item.isHighlight && (item.category === "Adesão" || item.category === "Prazo")
  );
  return [...highlights, ...urgent].slice(0, limit);
}
