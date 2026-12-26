-- D1 optimization: guide catalog query indexes (EXPLAIN-verified).
-- Diagnosis: QA-Editor D1-GUIDE-DIAGNOSIS.md (2026-12-24).
-- Impact: Eliminates full table scans on 3 tables + removes TEMP B-TREE sorts.
-- Measured: guide queries = 2.36M rows_read/day (47% of 5M limit).
-- Risk: ZERO — additive indexes only, no schema change, no data change.
-- Rollback: DROP INDEX IF EXISTS for each.

-- P0: Fragment covering index (edition_slug, article_slug, sort_order)
-- Fixes: listAllFragmentsByEdition full table scan (977K rows_read/day)
-- BEFORE: SCAN TABLE guide_fragment USING INDEX idx_guide_fragment_article + TEMP B-TREE
-- AFTER:  SEARCH guide_fragment USING idx_guide_fragment_edition_order (edition_slug=?)
CREATE INDEX IF NOT EXISTS idx_guide_fragment_edition_order
ON guide_fragment(edition_slug, article_slug, sort_order);

-- P0: Category edition + sort index
-- Fixes: listCategories full table scan (139K rows_read/day)
-- BEFORE: SCAN TABLE guide_category + TEMP B-TREE FOR ORDER BY
-- AFTER:  SEARCH guide_category USING idx_guide_category_edition (edition_slug=?)
CREATE INDEX IF NOT EXISTS idx_guide_category_edition
ON guide_category(edition_slug, sort_order);

-- P1: Evidence edition + id index
-- Fixes: listEvidence scan (612K rows_read/day)
-- BEFORE: SCAN guide_evidence USING sqlite_autoindex_guide_evidence_1
-- AFTER:  SEARCH guide_evidence USING idx_guide_evidence_edition_id (edition_slug=?)
-- Note: with 1 edition, per-call rows stay ~110; savings grow with 2+ editions.
CREATE INDEX IF NOT EXISTS idx_guide_evidence_edition_id
ON guide_evidence(edition_slug, id);
