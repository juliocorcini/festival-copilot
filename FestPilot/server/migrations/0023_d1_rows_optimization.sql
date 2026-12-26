-- D1 rows_read optimization: composite index eliminates TEMP B-TREE ORDER BY
-- on the guide catalog endpoint (the most frequent public query).
--
-- Before: SEARCH guide_article USING INDEX idx_guide_article_edition (edition_slug=?)
--         + USE TEMP B-TREE FOR ORDER BY
--
-- After:  SEARCH guide_article USING INDEX idx_guide_article_edition_status_page
--         (edition_slug=? AND summary_status=?)
--         + no temp sort (source_page is in index order)
--
-- Reversible: DROP INDEX idx_guide_article_edition_status_page;
-- The old idx_guide_article_edition remains as a prefix fallback for non-status queries.

CREATE INDEX IF NOT EXISTS idx_guide_article_edition_status_page
  ON guide_article(edition_slug, summary_status, source_page);
