-- D1 optimization: group_member PK is (group_id, user_id) which indexes group_id first.
-- Queries filtering by user_id (e.g. listMyGroups, getGroupForUser, getGroupPresence)
-- do a full scan without this covering index.
-- Measured impact: 3,152 calls/day, 1.67M rows scanned (D1 analytics 2026-12-24).
CREATE INDEX IF NOT EXISTS idx_group_member_user ON group_member(user_id, group_id);
