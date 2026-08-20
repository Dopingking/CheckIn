-- CheckIn attendance system schema (Postgres / Supabase)
-- Run this once against your database before first deploy.

create table if not exists profiles (
  id text primary key,
  email text unique not null,
  full_name text not null,
  role text not null check (role in ('lecturer', 'student')),
  student_id_number text,
  email_verified boolean not null default false,
  password_hash text,
  verification_token text,
  reset_token text,
  reset_token_expires timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists courses (
  id text primary key,
  name text not null,
  code text not null,
  lecturer_id text not null references profiles(id) on delete cascade,
  lecturer_name text,
  description text,
  created_at timestamptz not null default now()
);

create table if not exists enrollments (
  id text primary key,
  course_id text not null references courses(id) on delete cascade,
  student_id text references profiles(id) on delete set null,
  student_name text,
  student_id_number text,
  student_email text not null,
  status text not null check (status in ('pending', 'active')),
  enrolled_at timestamptz not null default now()
);

create table if not exists sessions (
  id text primary key,
  course_id text not null references courses(id) on delete cascade,
  course_name text,
  course_code text,
  lecturer_id text,
  started_at timestamptz not null default now(),
  expires_at timestamptz,
  status text not null check (status in ('active', 'ended')),
  location_lat double precision,
  location_lng double precision,
  geofence_enabled boolean not null default false,
  geofence_radius_meters integer
);

create table if not exists attendance_records (
  id text primary key,
  session_id text not null references sessions(id) on delete cascade,
  course_id text not null,
  student_id text not null,
  student_name text,
  student_id_number text,
  student_email text,
  marked_at timestamptz not null default now(),
  status text not null check (status in ('present', 'absent', 'late', 'manual_override')),
  scan_lat double precision,
  scan_lng double precision,
  verification_method text not null check (verification_method in ('qr_hmac', 'manual_override', 'auto_absent'))
);

create index if not exists idx_enrollments_course on enrollments(course_id);
create index if not exists idx_enrollments_student on enrollments(student_id);
create index if not exists idx_sessions_course on sessions(course_id);
create index if not exists idx_attendance_session on attendance_records(session_id);
create index if not exists idx_attendance_student on attendance_records(student_id);
