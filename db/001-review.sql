-- Each statement runs in one transaction with the project seeds.
CREATE SCHEMA IF NOT EXISTS quotepilot;

CREATE TABLE IF NOT EXISTS quotepilot.projects (
  id text PRIMARY KEY,
  requirement jsonb NOT NULL CHECK (requirement->>'id' = id),
  version integer NOT NULL DEFAULT 0 CHECK (version >= 0),
  revision integer NOT NULL DEFAULT 0 CHECK (revision >= version)
);

CREATE TABLE IF NOT EXISTS quotepilot.drafts (
  project_id text PRIMARY KEY REFERENCES quotepilot.projects(id),
  id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  base_version integer NOT NULL CHECK (base_version >= 0),
  raw text NOT NULL,
  analysis jsonb NOT NULL CHECK (analysis->>'supplierId' IN ('A','B','C','D')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS quotepilot.reviews (
  project_id text NOT NULL REFERENCES quotepilot.projects(id),
  version integer NOT NULL CHECK (version > 0),
  draft_id uuid UNIQUE,
  raw text NOT NULL,
  analysis jsonb NOT NULL CHECK (analysis->>'supplierId' IN ('A','B','C','D')),
  reviewed jsonb NOT NULL CHECK (jsonb_typeof(reviewed) = 'object'),
  confirmed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, version)
);

CREATE TABLE IF NOT EXISTS quotepilot.decisions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id text NOT NULL,
  version integer NOT NULL,
  supplier text NOT NULL CHECK (supplier IN ('A','B','C','D')),
  reason text NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 1000),
  decided_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (project_id, version) REFERENCES quotepilot.reviews(project_id, version)
);

CREATE INDEX IF NOT EXISTS decisions_project_idx ON quotepilot.decisions(project_id, id);
