CREATE TABLE research_jobs(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slot text UNIQUE NOT NULL, actor text NOT NULL,
 state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','done','failed')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), completed_at timestamptz, revision integer REFERENCES history(revision)
);
CREATE INDEX pending_jobs ON research_jobs(created_at) WHERE state='pending';
