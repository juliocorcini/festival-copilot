-- Migration 0021: Guide template system (additive).
-- Adds template_type and template_payload to guide_article.
-- Does NOT modify existing rows — both columns are nullable.

ALTER TABLE guide_article ADD COLUMN template_type TEXT;
ALTER TABLE guide_article ADD COLUMN template_payload TEXT;

CREATE TABLE guide_template_version (
  template_type   TEXT NOT NULL,
  version         INTEGER NOT NULL DEFAULT 1,
  schema_json     TEXT NOT NULL,
  created_at_utc  TEXT NOT NULL,
  PRIMARY KEY (template_type, version)
);

CREATE INDEX idx_guide_article_template ON guide_article(template_type)
  WHERE template_type IS NOT NULL;
