-- "Still there" and "Cleared" replace confirm, dispute and resolved.
-- A dispute could mean "gone" or "never true", so it can't be converted: it is
-- dropped, and its report keeps its status and age.
ALTER TABLE confirmations DROP CONSTRAINT confirmations_vote_check;
DELETE FROM confirmations WHERE vote = 'dispute';
UPDATE confirmations SET vote = CASE vote
  WHEN 'confirm' THEN 'still_there'
  WHEN 'resolved' THEN 'cleared'
END;
ALTER TABLE confirmations ADD CONSTRAINT confirmations_vote_check
  CHECK (vote IN ('still_there', 'cleared'));
