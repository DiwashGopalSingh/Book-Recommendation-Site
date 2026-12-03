CREATE TABLE reader_marks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  work_id uuid NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('bookmark', 'highlight')),
  chapter integer NOT NULL,
  paragraph integer NOT NULL,
  start_offset integer NOT NULL,
  end_offset integer NOT NULL,
  quote text NOT NULL,
  note text NOT NULL DEFAULT ''
);
--> statement-breakpoint
CREATE UNIQUE INDEX reader_marks_location ON reader_marks (user_id, work_id, chapter, paragraph, kind, start_offset, end_offset);
