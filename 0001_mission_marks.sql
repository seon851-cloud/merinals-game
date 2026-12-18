CREATE TABLE mission_marks (
  ward TEXT NOT NULL, staff TEXT NOT NULL, month INTEGER NOT NULL, marks TEXT NOT NULL,
  PRIMARY KEY (ward, staff, month)
);
