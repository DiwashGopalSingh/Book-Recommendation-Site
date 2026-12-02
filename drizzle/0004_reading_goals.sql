CREATE TABLE reading_goals (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  target integer NOT NULL CHECK (target BETWEEN 1 AND 10000),
  deadline date NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now()
);
