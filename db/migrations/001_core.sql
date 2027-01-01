CREATE TABLE accounts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), username text UNIQUE NOT NULL,
 password_hash text NOT NULL, role text NOT NULL CHECK(role IN ('admin','analyst','viewer')),
 enabled boolean NOT NULL DEFAULT true
);
CREATE TABLE sessions(token_hash text PRIMARY KEY, account uuid NOT NULL REFERENCES accounts(id), expires timestamptz NOT NULL);
CREATE TABLE workspace(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), revision integer NOT NULL DEFAULT 0, body jsonb NOT NULL);
CREATE TABLE history(revision integer PRIMARY KEY, actor text NOT NULL, action text NOT NULL, recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(), body jsonb NOT NULL);
CREATE TABLE evidence(
 id uuid PRIMARY KEY, record_id text NOT NULL, filename text NOT NULL, mime text NOT NULL,
 object_key text UNIQUE NOT NULL, sha256 text NOT NULL, actor uuid NOT NULL REFERENCES accounts(id),
 captured_at timestamptz NOT NULL DEFAULT clock_timestamp(), source_url text NOT NULL, observed_at timestamptz
);
CREATE TABLE audit(id bigserial PRIMARY KEY, actor text NOT NULL, action text NOT NULL, detail jsonb NOT NULL, recorded_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE FUNCTION immutable_record() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'append-only record'; END; $$;
CREATE TRIGGER immutable_history BEFORE DELETE OR UPDATE ON history FOR EACH ROW EXECUTE FUNCTION immutable_record();
CREATE TRIGGER immutable_evidence BEFORE DELETE OR UPDATE ON evidence FOR EACH ROW EXECUTE FUNCTION immutable_record();
CREATE TRIGGER immutable_audit BEFORE DELETE OR UPDATE ON audit FOR EACH ROW EXECUTE FUNCTION immutable_record();
