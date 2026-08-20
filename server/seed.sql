-- Optional demo seed data (matches the old built-in defaults).
-- Run AFTER schema.sql if you want sample lecturer/students/courses to log in with.
-- All demo accounts use the password: password123

insert into profiles (id, email, full_name, role, student_id_number, email_verified, password_hash, created_at) values
  ('usr_lecturer_1', 'lecturer@university.edu', 'Dr. Sarah Miller', 'lecturer', null, true, 'password123', '2026-01-10T08:00:00Z'),
  ('usr_student_1', 'alex.chen@student.university.edu', 'Alex Chen', 'student', 'STU-88214', true, 'password123', '2026-01-12T09:00:00Z'),
  ('usr_student_2', 'maya.patel@student.university.edu', 'Maya Patel', 'student', 'STU-88215', true, 'password123', '2026-01-12T09:15:00Z'),
  ('usr_student_3', 'liam.johnson@student.university.edu', 'Liam Johnson', 'student', 'STU-88216', true, 'password123', '2026-01-12T09:30:00Z'),
  ('usr_student_4', 'jordan.lee@student.university.edu', 'Jordan Lee', 'student', 'STU-88217', true, 'password123', '2026-01-12T10:00:00Z'),
  ('usr_student_5', 'emma.davis@student.university.edu', 'Emma Davis', 'student', 'STU-88218', true, 'password123', '2026-01-12T10:15:00Z')
on conflict (id) do nothing;

insert into courses (id, name, code, lecturer_id, lecturer_name, description, created_at) values
  ('crs_cs401', 'Distributed Systems & Cloud Computing', 'CS 401', 'usr_lecturer_1', 'Dr. Sarah Miller', 'Advanced distributed architectures, consensus protocols, and microservice topologies.', '2026-01-15T09:00:00Z'),
  ('crs_cs302', 'Software Engineering & System Architecture', 'CS 302', 'usr_lecturer_1', 'Dr. Sarah Miller', 'Design patterns, CI/CD pipelines, and enterprise application lifecycle.', '2026-01-16T11:00:00Z')
on conflict (id) do nothing;

insert into enrollments (id, course_id, student_id, student_name, student_id_number, student_email, status, enrolled_at) values
  ('enr_1', 'crs_cs401', 'usr_student_1', 'Alex Chen', 'STU-88214', 'alex.chen@student.university.edu', 'active', '2026-01-18T10:00:00Z'),
  ('enr_2', 'crs_cs401', 'usr_student_2', 'Maya Patel', 'STU-88215', 'maya.patel@student.university.edu', 'active', '2026-01-18T10:05:00Z'),
  ('enr_3', 'crs_cs401', 'usr_student_3', 'Liam Johnson', 'STU-88216', 'liam.johnson@student.university.edu', 'active', '2026-01-18T10:10:00Z'),
  ('enr_4', 'crs_cs401', 'usr_student_4', 'Jordan Lee', 'STU-88217', 'jordan.lee@student.university.edu', 'active', '2026-01-18T10:15:00Z'),
  ('enr_5', 'crs_cs302', 'usr_student_1', 'Alex Chen', 'STU-88214', 'alex.chen@student.university.edu', 'active', '2026-01-19T10:00:00Z'),
  ('enr_6', 'crs_cs302', 'usr_student_5', 'Emma Davis', 'STU-88218', 'emma.davis@student.university.edu', 'active', '2026-01-19T10:05:00Z'),
  ('enr_7_pending', 'crs_cs401', null, 'Lucas Wright (Invited)', 'STU-99001', 'lucas.wright@student.university.edu', 'pending', '2026-01-20T10:00:00Z')
on conflict (id) do nothing;
