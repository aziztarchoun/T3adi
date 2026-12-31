-- Blocks are worked out from the reports that flags hid, so that restoring one
-- lifts them. This field was never used.
ALTER TABLE devices DROP COLUMN is_banned;

-- Read before every write.
CREATE INDEX reports_auto_hidden_idx ON reports (reporter_device_id, auto_hidden_at)
  WHERE auto_hidden_at IS NOT NULL;
