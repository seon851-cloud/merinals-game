ALTER TABLE questions ADD COLUMN password_digest TEXT;
--> statement-breakpoint
ALTER TABLE questions ADD COLUMN password_window INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE questions ADD COLUMN password_attempts INTEGER NOT NULL DEFAULT 0;
