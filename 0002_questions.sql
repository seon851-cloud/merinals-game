CREATE TABLE questions (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  visibility TEXT NOT NULL CHECK (visibility IN ('public', 'private')),
  ward TEXT NOT NULL,
  name TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  answer TEXT,
  answered_at INTEGER
);
--> statement-breakpoint
CREATE INDEX questions_owner_order ON questions(owner, created_at DESC);
--> statement-breakpoint
CREATE INDEX questions_visibility_order ON questions(visibility, created_at DESC);
