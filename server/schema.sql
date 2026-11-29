CREATE TABLE IF NOT EXISTS players (
  id uuid PRIMARY KEY,
  nickname varchar(10) NOT NULL CHECK (nickname ~ '^[가-힣a-zA-Z0-9]{2,10}$'),
  best_time_ms integer CHECK (best_time_ms > 0 AND best_time_ms <= 86400000),
  achieved_at timestamptz,
  CHECK ((best_time_ms IS NULL) = (achieved_at IS NULL))
);
CREATE INDEX IF NOT EXISTS players_ranking_idx
  ON players (best_time_ms, achieved_at, id) WHERE best_time_ms IS NOT NULL;


