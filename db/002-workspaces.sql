-- Independent, user-created reviews. Each row retains its sources and confirmed rounds.
CREATE TABLE IF NOT EXISTS quotepilot.workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  document jsonb NOT NULL CHECK (jsonb_typeof(document) = 'object' AND document ? 'title')
);
