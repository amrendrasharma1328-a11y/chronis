-- IDs only, never content. Stops a retried or replayed batch resurrecting erased events.
CREATE TABLE erased_events (
  device_id uuid NOT NULL REFERENCES devices ON DELETE CASCADE,
  external_event_id text NOT NULL,
  PRIMARY KEY (device_id, external_event_id)
);
