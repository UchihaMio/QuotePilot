CREATE SCHEMA IF NOT EXISTS quotepilot;

-- The two shared examples are immutable. The first edit creates a private copy.
CREATE TABLE IF NOT EXISTS quotepilot.online_workspaces (
  owner_key text NOT NULL,
  id uuid NOT NULL,
  revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  document jsonb NOT NULL CHECK (document ? 'title'),
  PRIMARY KEY(owner_key,id)
);

CREATE TABLE IF NOT EXISTS quotepilot.usage_limits (
  bucket text PRIMARY KEY,
  window_start bigint NOT NULL,
  used integer NOT NULL CHECK (used > 0)
);
