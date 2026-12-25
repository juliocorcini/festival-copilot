/**
 * Local bilingual guide search engine (Step 05 — LEIA).
 *
 * Runs entirely in the client. Indexes article titles, summaries, keywords,
 * body text and aliases in both EN and PT. Normalizes Unicode, diacritics,
 * case, spaces and hyphens. Ordering: exact title > phrase/alias > term
 * coverage in title+keywords > body. Stable tiebreak by slug.
 *
 * No external AI service. Cross-language: search in PT, display in chosen lang.
 */

import type { GuideArticle } from "./guide";

// ---------------------------------------------------------------------------
// Normalization
// ---------------------------------------------------------------------------

/** Strip diacritics, lowercase, collapse whitespace/hyphens. */
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Split normalized text into unique tokens. */
function tokenize(text: string): string[] {
  return normalize(text).split(" ").filter(Boolean);
}

// ---------------------------------------------------------------------------
// Index
// ---------------------------------------------------------------------------

interface IndexEntry {
  slug: string;
  titleTokensEn: string[];
  titleTokensPt: string[];
  titleNormEn: string;
  titleNormPt: string;
  keywordTokens: string[];
  aliasTokens: string[];
  summaryTokensEn: string[];
  summaryTokensPt: string[];
  bodyTokensEn: string[];
  bodyTokensPt: string[];
}

export interface SearchIndex {
  entries: IndexEntry[];
}

/** Build a search index from a list of articles. Call once after fetch. */
export function buildSearchIndex(articles: GuideArticle[]): SearchIndex {
  const entries: IndexEntry[] = articles.map((a) => {
    const bodyEn = a.blocks.map((b) => [b.heading?.en ?? "", b.text.en].join(" ")).join(" ");
    const bodyPt = a.blocks.map((b) => [b.heading?.pt ?? "", b.text.pt].join(" ")).join(" ");
    const calloutEn = a.callout ? `${a.callout.title.en} ${a.callout.text.en}` : "";
    const calloutPt = a.callout ? `${a.callout.title.pt} ${a.callout.text.pt}` : "";

    return {
      slug: a.slug,
      titleNormEn: normalize(a.title.en),
      titleNormPt: normalize(a.title.pt),
      titleTokensEn: tokenize(a.title.en),
      titleTokensPt: tokenize(a.title.pt),
      keywordTokens: tokenize(a.keywords),
      aliasTokens: (a.aliases ?? []).flatMap((alias) => tokenize(alias)),
      summaryTokensEn: tokenize(a.summary.en),
      summaryTokensPt: tokenize(a.summary.pt),
      bodyTokensEn: tokenize(`${bodyEn} ${calloutEn}`),
      bodyTokensPt: tokenize(`${bodyPt} ${calloutPt}`),
    };
  });
  return { entries };
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

export interface SearchResult {
  slug: string;
  score: number;
}

// Minimum token length for substring matching. Shorter tokens require exact match.
const MIN_PARTIAL_LEN = 3;

// Common stopwords excluded from scoring (both EN and PT).
const STOPWORDS = new Set([
  "a", "an", "the", "is", "it", "in", "on", "at", "to", "of", "or", "and", "for", "do", "i",
  "o", "e", "de", "da", "do", "em", "no", "na", "um", "uma", "que", "se", "eu", "pro", "por",
  "com", "my", "can", "how", "what", "where", "when", "which",
]);

/**
 * Match a query token against an entry token. Short tokens (< MIN_PARTIAL_LEN)
 * require an exact match. Substring containment requires both tokens to be at
 * least MIN_PARTIAL_LEN and the shorter side to be at least 4 chars (avoids
 * "theorem" matching "the" or "quantum" matching "an").
 */
function tokenMatch(queryToken: string, entryToken: string): boolean {
  if (queryToken === entryToken) return true;
  if (queryToken.length < MIN_PARTIAL_LEN || entryToken.length < MIN_PARTIAL_LEN) return false;
  const shorter = Math.min(queryToken.length, entryToken.length);
  if (shorter < 4) return false;
  return entryToken.includes(queryToken) || queryToken.includes(entryToken);
}

/** Check if any entry token matches the query token. */
function anyMatch(queryToken: string, entryTokens: string[]): boolean {
  return entryTokens.some((t) => tokenMatch(queryToken, t));
}

/** Search the index. Returns sorted results (highest score first, slug tiebreak). */
export function searchGuide(index: SearchIndex, query: string): SearchResult[] {
  const normQuery = normalize(query);
  if (!normQuery) return [];

  // Filter out stopwords from query tokens for scoring (but keep for phrase matching).
  const allTokens = normQuery.split(" ").filter(Boolean);
  const queryTokens = allTokens.filter((t) => !STOPWORDS.has(t) && t.length >= 2);
  if (queryTokens.length === 0) return [];

  const results: SearchResult[] = [];

  for (const entry of index.entries) {
    let score = 0;

    // 1. Exact title match (highest priority)
    if (entry.titleNormEn === normQuery || entry.titleNormPt === normQuery) {
      score += 1000;
    }

    // 2. Title contains the full query as a substring (only for multi-word queries)
    if (normQuery.length >= MIN_PARTIAL_LEN) {
      if (entry.titleNormEn.includes(normQuery) || entry.titleNormPt.includes(normQuery)) {
        score += 500;
      }
    }

    // 3. Alias/slug match
    let metadataMatched = false;
    const slugNorm = normalize(entry.slug);
    if (queryTokens.some((qt) => tokenMatch(qt, slugNorm))) {
      score += 400;
      metadataMatched = true;
    }
    for (const aliasToken of entry.aliasTokens) {
      if (queryTokens.some((qt) => tokenMatch(qt, aliasToken))) {
        score += 300;
        metadataMatched = true;
        break;
      }
    }

    // 4. Per-token scoring (only non-stopword tokens)
    let matchedCount = 0;
    for (const qt of queryTokens) {
      let tokenScore = 0;

      // Title tokens (highest weight)
      if (anyMatch(qt, entry.titleTokensEn) || anyMatch(qt, entry.titleTokensPt)) {
        tokenScore += 50;
      }

      // Keyword tokens
      if (anyMatch(qt, entry.keywordTokens)) {
        tokenScore += 40;
      }

      // Summary tokens
      if (anyMatch(qt, entry.summaryTokensEn) || anyMatch(qt, entry.summaryTokensPt)) {
        tokenScore += 20;
      }

      // Body tokens
      if (anyMatch(qt, entry.bodyTokensEn) || anyMatch(qt, entry.bodyTokensPt)) {
        tokenScore += 10;
      }

      if (tokenScore > 0) {
        matchedCount++;
        score += tokenScore;
      }
    }

    // 5. Coverage bonus: all significant query tokens matched
    if (matchedCount === queryTokens.length && queryTokens.length > 1) {
      score += 100;
    }

    // Only include if at least one meaningful token matched (content or metadata).
    if (score > 0 && (matchedCount > 0 || metadataMatched)) {
      results.push({ slug: entry.slug, score });
    }
  }

  // Sort by score desc, then by slug asc (stable tiebreak)
  results.sort((a, b) => b.score - a.score || a.slug.localeCompare(b.slug));

  return results;
}
