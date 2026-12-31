-- Set when three people's flags hid the report, and empty when a moderator hid
-- it or it was restored.
ALTER TABLE reports ADD COLUMN auto_hidden_at timestamptz;

-- resolved_at now only says when a report was cleared, so that restoring can
-- tell. For reports hidden before, it was the time of hiding.
UPDATE reports SET resolved_at = NULL WHERE status = 'hidden';
