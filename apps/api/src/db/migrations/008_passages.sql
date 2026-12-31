-- "I got through" is an answer about a report, optionally with the vehicle.
ALTER TABLE confirmations DROP CONSTRAINT confirmations_vote_check;
ALTER TABLE confirmations ADD CONSTRAINT confirmations_vote_check
  CHECK (vote IN ('still_there', 'cleared', 'passage'));
ALTER TABLE confirmations ADD COLUMN vehicle text
  CHECK (vehicle IS NULL
    OR (vote = 'passage' AND vehicle IN ('car', 'high_vehicle')));

-- It replaces the "passable" severity. Those reports are not hazards, and
-- can't become passages, because there is no report they answer.
DELETE FROM reports WHERE severity = 'safe';
ALTER TABLE reports DROP CONSTRAINT reports_severity_check;
ALTER TABLE reports ADD CONSTRAINT reports_severity_check
  CHECK (severity IN ('caution', 'dangerous', 'blocked'));
