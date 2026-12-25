-- Additive migration: add valid_until to guide_article for public expiration.
-- Fragment already has valid_until (0017); article-level expiry was deferred.
-- No data loss, no column drops, no table renames — strictly additive.
-- Rollback: ALTER TABLE guide_article DROP COLUMN valid_until; (SQLite 3.35+)

ALTER TABLE guide_article ADD COLUMN valid_until TEXT;
