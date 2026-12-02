CREATE TABLE reading_positions (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  work_id uuid NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  chapter integer NOT NULL,
  offset_percent real NOT NULL,
  saved_at timestamp with time zone NOT NULL,
  PRIMARY KEY (user_id, work_id)
);
