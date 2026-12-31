-- The auto_hidden_at that the owner was last told about. A report restored and
-- then hidden again has a new auto_hidden_at, so it is announced again.
ALTER TABLE reports ADD COLUMN summarized_hidden_at timestamptz;
