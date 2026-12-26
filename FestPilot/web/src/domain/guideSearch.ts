import type { GuideArticle } from "./guide";

type BilingualText = { en: string; pt: string };

/** Normalize diacritics, punctuation, case, spaces and hyphens. */
export function normalize(text: string): string {
  return text.normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}
function tokenize(text: string): string[] { return normalize(text).split(" ").filter(Boolean); }

interface SearchSection {
  text: BilingualText;
  tokens: string[];
}
interface IndexEntry {
  slug: string;
  slugTokens: string[];
  titleNorm: BilingualText;
  titleTokens: string[];
  keywordTokens: string[];
  aliases: string[];
  aliasTokens: string[];
  summaryTokens: string[];
  sections: SearchSection[];
}
export interface SearchIndex { entries: IndexEntry[] }
export interface SearchResult { slug: string; score: number; snippet?: BilingualText }

function pairTokens(text: BilingualText): string[] { return [...tokenize(text.en), ...tokenize(text.pt)]; }
function section(text: BilingualText): SearchSection { return { text, tokens: pairTokens(text) }; }

/**
 * Index only supplied public-catalog material. Public API filters articles and
 * fragments by approval/validity; admin preview remains explicitly separate.
 * The page transcript belongs to the approved article. Do not index JS-only
 * visuals or arbitrary template payloads (they are not canonical editorial text).
 */
export function buildSearchIndex(articles: GuideArticle[]): SearchIndex {
  return { entries: articles.map(a => {
    const sections = a.blocks.map(b => section({
      en: [b.heading?.en, b.text.en].filter(Boolean).join(" — "),
      pt: [b.heading?.pt, b.text.pt].filter(Boolean).join(" — "),
    }));
    if (a.callout) sections.push(section({
      en: `${a.callout.title.en} — ${a.callout.text.en}`,
      pt: `${a.callout.title.pt} — ${a.callout.text.pt}`,
    }));
    if (a.pageContent) {
      // Keep bilingual page text together: PDF line counts/translation wrapping
      // may differ, so never assume the same line number translates a phrase.
      sections.push(section({
        en: a.pageContent.en.join("\n"),
        pt: a.pageContent.pt.join("\n"),
      }));
    }
    return {
      slug: a.slug, slugTokens: tokenize(a.slug),
      titleNorm: { en: normalize(a.title.en), pt: normalize(a.title.pt) },
      titleTokens: pairTokens(a.title),
      keywordTokens: tokenize(a.keywords),
      aliases: (a.aliases ?? []).map(normalize).filter(Boolean),
      aliasTokens: (a.aliases ?? []).flatMap(tokenize),
      summaryTokens: pairTokens(a.summary),
      sections,
    };
  }) };
}

const STOPWORDS = new Set([
  "a", "an", "the", "is", "it", "in", "on", "at", "to", "of", "or", "and", "for", "do", "i",
  "o", "e", "de", "da", "do", "em", "no", "na", "um", "uma", "que", "se", "eu", "pro", "por",
  "com", "my", "can", "how", "what", "where", "when", "which",
  // Connectors and question scaffolding add no topic. In particular "sem"
  // must not make every article about being without a signal match Pix sem CPF.
  "sem", "without", "with", "from", "per", "by", "into", "about", "as", "are", "does", "did",
  "me", "your", "you", "our", "minha", "meu", "meus", "minhas", "seu", "sua", "para",
  "nas", "nos", "das", "dos", "ao", "aos", "pelo", "pela", "como", "onde", "qual", "quais",
  "quanto", "quantos", "quanta", "quantas", "quando",
]);
function tokenMatch(queryToken: string, entryToken: string): boolean {
  if (queryToken === entryToken) return true;
  if (Math.min(queryToken.length, entryToken.length) < 4) return false;
  // Only a typed prefix of a longer word, or a simple plural, is a match.
  // A shorter unrelated indexed word is not evidence for a longer intent
  // (volta ≠ voltage, pass ≠ passport). Preserve prefixes for live typing.
  const plural = (a: string, b: string) => a === b + "s" || a === b + "es";
  return plural(queryToken, entryToken) || plural(entryToken, queryToken) ||
    (entryToken.startsWith(queryToken) && queryToken.length / entryToken.length >= 0.5);
}
function anyMatch(q: string, tokens: string[]): boolean { return tokens.some(t => tokenMatch(q,t)); }
function matches(queries: string[], tokens: string[]): number { return queries.filter(q => anyMatch(q,tokens)).length; }
function phraseContains(haystack: string, needle: string): boolean {
  return (` ${haystack} `).includes(` ${needle} `);
}

function excerpt(text: string, queries: string[]): string {
  const parts = text.split(/\n+|(?<=[.!?])\s+/).map(p => p.trim()).filter(Boolean);
  const best = parts.reduce((a,b) => matches(queries, tokenize(b)) > matches(queries, tokenize(a)) ? b : a, parts[0] ?? "");
  if (best.length <= 180) return best;
  const words = best.split(/\s+/);
  const firstMatch = words.findIndex(w => queries.some(q => anyMatch(q, tokenize(w))));
  const start = Math.max(0, firstMatch - 5);
  const candidate = words.slice(start).join(" ");
  const cut = candidate.length > 175 ? candidate.slice(0,175).replace(/\s+\S*$/, "") + "…" : candidate;
  return `${start > 0 ? "…" : ""}${cut}`;
}

export function searchGuide(index: SearchIndex, query: string): SearchResult[] {
  const normQuery = normalize(query);
  const queries = [...new Set(tokenize(normQuery).filter(t => t.length >= 2 && !STOPWORDS.has(t)))];
  if (!queries.length) return [];
  const results: Array<SearchResult & { coverage: number }> = [];
  for (const entry of index.entries) {
    const body = entry.sections.flatMap(s => s.tokens);
    let coverage = 0, substantive = 0, score = 0;
    for (const q of queries) {
      const title = anyMatch(q,entry.titleTokens);
      const keywords = anyMatch(q,entry.keywordTokens);
      const summary = anyMatch(q,entry.summaryTokens);
      const inBody = anyMatch(q,body);
      const alias = anyMatch(q,entry.aliasTokens);
      const slug = anyMatch(q,entry.slugTokens);
      if (title || keywords || summary || inBody) substantive++;
      if (title || keywords || summary || inBody || alias || slug) coverage++;
      // Maximum field weight per term. Repetition or generic aliases cannot
      // multiply a score merely by appearing in several places.
      score += Math.max(title ? 60 : 0, keywords ? 45 : 0, summary ? 25 : 0, inBody ? 18 : 0, alias ? 28 : 0, slug ? 30 : 0);
    }
    if (!coverage) continue;
    // Partial results must cover a meaningful portion of the intent and
    // match actual title/keywords/summary/body, not just a loose alias.
    if (coverage < queries.length &&
        (substantive === 0 || coverage < Math.ceil(queries.length / 2))) continue;
    score += Math.round(100 * coverage / queries.length);
    if (coverage === queries.length && queries.length > 1) score += 900;
    if (Object.values(entry.titleNorm).includes(normQuery)) score += 1000;
    else if (Object.values(entry.titleNorm).some(t => phraseContains(t,normQuery))) score += 450;
    const slugNorm = normalize(entry.slug);
    if (slugNorm === normQuery) score += 400;
    if (entry.aliases.includes(normQuery)) score += 350;
    else if (queries.length > 1 && entry.aliases.some(a => matches(queries,tokenize(a)) === queries.length)) score += 180;

    // Snippet only when a published section answers more query terms than
    // the visible summary. Never invent an anchor or infer an answer.
    const best = entry.sections.reduce<SearchSection | undefined>((a,b) => !a || matches(queries,b.tokens) > matches(queries,a.tokens) ? b : a, undefined);
    const summaryCoverage = matches(queries,entry.summaryTokens);
    const sectionCoverage = best ? matches(queries,best.tokens) : 0;
    let snippet: BilingualText | undefined;
    if (best && sectionCoverage > summaryCoverage && sectionCoverage > 0) {
      const en = excerpt(best.text.en,queries), pt = excerpt(best.text.pt,queries);
      if (en && pt) snippet = { en,pt };
    }
    results.push({ slug: entry.slug, score, coverage, ...(snippet ? { snippet } : {}) });
  }
  // If a complete intent match exists, don't dilute it with partial matches
  // solely because they share a common word. Otherwise use the best available
  // coverage as a deliberate fallback for natural-language questions.
  const bestCoverage = Math.max(0, ...results.map(r => r.coverage));
  return results.filter(r => r.coverage === bestCoverage)
    .sort((a,b) => b.score-a.score || a.slug.localeCompare(b.slug))
    .map(({ coverage: _coverage, ...result }) => result);
}
