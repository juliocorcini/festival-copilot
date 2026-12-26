-- Group revision counter for ETag-based conditional GETs.
-- Bumped on every mutation (member join/leave, plan share, board post, etc.).
-- Allows the API to return 304 after auth + cheap revision check, BEFORE
-- running the expensive data-fetch queries — saving D1 rows_read.
ALTER TABLE app_group ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;
