CREATE TABLE trainees (
  ward TEXT NOT NULL, staff TEXT NOT NULL, name TEXT NOT NULL,
  attendance TEXT NOT NULL, january INTEGER, february INTEGER, march INTEGER, april INTEGER,
  PRIMARY KEY (ward, staff)
);
--> statement-breakpoint
CREATE TABLE login_attempts (window INTEGER PRIMARY KEY, attempts INTEGER NOT NULL);
