CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash text NOT NULL,
  token_version int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  identifier text NOT NULL UNIQUE,
  name text,
  secret_hash text,
  created_at timestamptz NOT NULL DEFAULT now(),
  erased_at timestamptz,
  UNIQUE (id, user_id),
  CHECK ((erased_at IS NULL) = (secret_hash IS NOT NULL))
);
CREATE INDEX ON devices (user_id);
CREATE TABLE device_state_history (
  id bigserial PRIMARY KEY,
  device_id uuid NOT NULL REFERENCES devices ON DELETE CASCADE,
  state text NOT NULL CHECK (state IN ('on','off')),
  changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX ON device_state_history (device_id, id DESC);
CREATE TABLE events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  device_id uuid NOT NULL,
  external_event_id text NOT NULL,
  captured_at timestamptz NOT NULL,
  payload text NOT NULL CHECK (char_length(payload) BETWEEN 1 AND 2000),
  sequence_number bigint NOT NULL CHECK (sequence_number >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (device_id, user_id) REFERENCES devices (id, user_id) ON DELETE CASCADE,
  UNIQUE (device_id, external_event_id)
);
CREATE INDEX ON events (user_id, captured_at, device_id, sequence_number);
CREATE TABLE memories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  memory_key text NOT NULL,
  content text NOT NULL,
  memory_type text NOT NULL CHECK (memory_type IN ('decision','intention','repeated')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, memory_key)
);
CREATE TABLE memory_sources (
  memory_id uuid NOT NULL REFERENCES memories ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES events ON DELETE CASCADE,
  PRIMARY KEY (memory_id, event_id)
);
CREATE INDEX ON memory_sources (event_id);
CREATE TABLE export_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','completed','failed')),
  file_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CREATE INDEX ON export_jobs (user_id, created_at DESC);
-- No FK on user_id: the record of an account erasure must outlive the account.
CREATE TABLE audit_logs (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('erase_events','erase_device','erase_account')),
  event_count int NOT NULL DEFAULT 0,
  memory_count int NOT NULL DEFAULT 0,
  device_count int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION audit_append_only() RETURNS trigger LANGUAGE plpgsql AS
$$ BEGIN RAISE EXCEPTION 'audit_logs is append-only'; END $$;
CREATE TRIGGER audit_immutable BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_append_only();
