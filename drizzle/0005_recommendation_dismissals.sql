CREATE TABLE recommendation_dismissals (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  work_id uuid NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, work_id)
);
