import type { GuideArticle, GuideCatalog } from "./guide";

/** Resolve only links in the current edition's catalog. A public catalog
 * contains approved and unexpired articles. Admin previews must not derive
 * backlinks from drafts. Keep the canonical next chain separate. */
export function relatedArticleLinks(
  catalog: GuideCatalog | null | undefined, editionSlug: string, articleSlug: string, includeReverse = true,
): GuideArticle[] {
  if (!catalog || catalog.edition !== editionSlug) return [];
  const current = catalog.articles.find(a => a.slug === articleSlug);
  if (!current) return [];
  const seen = new Set([articleSlug, current.next].filter((s): s is string => !!s));
  const links: GuideArticle[] = [];
  const add = (article: GuideArticle | undefined) => {
    if (!article || seen.has(article.slug)) return;
    seen.add(article.slug);
    links.push(article);
  };
  add(catalog.articles.find(a => a.slug === current.related));
  if (includeReverse) {
    // An emergency contact is explicitly referenced by Help but has Medical
    // as its canonical editorial parent. Surface it directly as well, only
    // from this very edition's public/approved catalog and never in a draft preview.
    if (articleSlug === "help") {
      add(catalog.articles.find(a => a.slug === "brazil-emergency-numbers" &&
        (!("status" in a) || (a as GuideArticle & { status?: string }).status === "approved")));
    }
    const approvedChildren = catalog.articles.filter(a =>
      a.related === articleSlug &&
      (!("status" in a) || (a as GuideArticle & {status?: string}).status === "approved"),
    );
    for (const child of approvedChildren) add(child);
  }
  return links;
}
