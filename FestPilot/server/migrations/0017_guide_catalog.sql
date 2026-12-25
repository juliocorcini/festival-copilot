-- Guide catalog schema (Step 04 — LEIA).
-- Editorial articles per edition, bilingual, with per-fragment review status.
-- Separate from lineup domain: guide_edition has no FK to festival.

-- ---------------------------------------------------------------------------
-- Edition (one per festival edition guide, e.g. "tomorrowland-brasil-2027")
-- ---------------------------------------------------------------------------

CREATE TABLE guide_edition (
  slug           TEXT PRIMARY KEY,
  origin         TEXT NOT NULL,
  revision       INTEGER NOT NULL DEFAULT 1,
  source_hash    TEXT,
  created_at_utc TEXT NOT NULL,
  updated_at_utc TEXT NOT NULL
);

-- ---------------------------------------------------------------------------
-- Categories (13 for TML Brasil, bilingual)
-- ---------------------------------------------------------------------------

CREATE TABLE guide_category (
  id             TEXT NOT NULL,
  edition_slug   TEXT NOT NULL REFERENCES guide_edition(slug),
  name_en        TEXT NOT NULL,
  name_pt        TEXT NOT NULL,
  sort_order     INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (id, edition_slug)
);

-- ---------------------------------------------------------------------------
-- Evidence sources (110 URLs for TML Brasil)
-- ---------------------------------------------------------------------------

CREATE TABLE guide_evidence (
  id             TEXT NOT NULL,
  edition_slug   TEXT NOT NULL REFERENCES guide_edition(slug),
  url            TEXT NOT NULL,
  title_en       TEXT,
  title_pt       TEXT,
  publisher      TEXT,
  checked_at_utc TEXT,
  valid_until    TEXT,
  PRIMARY KEY (id, edition_slug)
);

-- ---------------------------------------------------------------------------
-- Articles (58 for TML Brasil). One row per (slug, edition).
-- Summary is stored inline (exactly one per article).
-- ---------------------------------------------------------------------------

CREATE TABLE guide_article (
  slug              TEXT NOT NULL,
  edition_slug      TEXT NOT NULL REFERENCES guide_edition(slug),
  revision          INTEGER NOT NULL DEFAULT 1,
  category_id       TEXT NOT NULL,
  title_en          TEXT NOT NULL,
  title_pt          TEXT NOT NULL,
  summary_en        TEXT NOT NULL,
  summary_pt        TEXT NOT NULL,
  summary_kind      TEXT NOT NULL DEFAULT 'practical',
  summary_status    TEXT NOT NULL DEFAULT 'draft',
  keywords          TEXT,
  related_slug      TEXT,
  next_slug         TEXT,
  action_id         TEXT NOT NULL,
  source_page       INTEGER NOT NULL,
  aliases_json      TEXT NOT NULL DEFAULT '[]',
  source_ids_json   TEXT NOT NULL DEFAULT '[]',
  callout_kind      TEXT,
  callout_title_en  TEXT,
  callout_title_pt  TEXT,
  callout_text_en   TEXT,
  callout_text_pt   TEXT,
  page_content_en   TEXT,
  page_content_pt   TEXT,
  created_at_utc    TEXT NOT NULL,
  updated_at_utc    TEXT NOT NULL,
  PRIMARY KEY (slug, edition_slug)
);
CREATE INDEX idx_guide_article_edition ON guide_article(edition_slug);
CREATE INDEX idx_guide_article_category ON guide_article(category_id, edition_slug);

-- ---------------------------------------------------------------------------
-- Body fragments (blocks within an article, each with its own review status)
-- ---------------------------------------------------------------------------

CREATE TABLE guide_fragment (
  id               TEXT PRIMARY KEY,
  article_slug     TEXT NOT NULL,
  edition_slug     TEXT NOT NULL,
  sort_order       INTEGER NOT NULL,
  kind             TEXT NOT NULL DEFAULT 'practical',
  status           TEXT NOT NULL DEFAULT 'draft',
  heading_en       TEXT,
  heading_pt       TEXT,
  text_en          TEXT NOT NULL,
  text_pt          TEXT NOT NULL,
  source_ids_json  TEXT NOT NULL DEFAULT '[]',
  verified_at_utc  TEXT,
  valid_until      TEXT,
  FOREIGN KEY (article_slug, edition_slug) REFERENCES guide_article(slug, edition_slug)
);
CREATE INDEX idx_guide_fragment_article ON guide_fragment(article_slug, edition_slug);

-- ---------------------------------------------------------------------------
-- Import run tracking (idempotency + audit)
-- ---------------------------------------------------------------------------

CREATE TABLE guide_import_run (
  id               TEXT PRIMARY KEY,
  edition_slug     TEXT NOT NULL,
  source_hash      TEXT NOT NULL,
  status           TEXT NOT NULL DEFAULT 'running',
  articles_count   INTEGER NOT NULL DEFAULT 0,
  categories_count INTEGER NOT NULL DEFAULT 0,
  evidence_count   INTEGER NOT NULL DEFAULT 0,
  fragments_count  INTEGER NOT NULL DEFAULT 0,
  report_json      TEXT,
  started_at_utc   TEXT NOT NULL,
  finished_at_utc  TEXT
);
CREATE INDEX idx_guide_import_run_edition ON guide_import_run(edition_slug);
