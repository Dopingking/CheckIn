import pg from 'pg';
import { Profile, Course, Enrollment, Session, AttendanceRecord } from '../src/types.js';

const { Pool } = pg;

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error(
    'DATABASE_URL is not set. Point it at your Postgres/Supabase connection string (see server/schema.sql for the schema to run first).'
  );
}

// Supabase (and most managed Postgres providers) require SSL. Vercel serverless
// functions are short-lived, so keep the pool small.
const pool = new Pool({
  connectionString,
  ssl: connectionString.includes('localhost') ? false : { rejectUnauthorized: false },
  max: 5,
});

function toProfile(row: any): Profile {
  return {
    id: row.id,
    email: row.email,
    full_name: row.full_name,
    role: row.role,
    student_id_number: row.student_id_number ?? undefined,
    email_verified: row.email_verified,
    password_hash: row.password_hash ?? undefined,
    verification_token: row.verification_token ?? undefined,
    reset_token: row.reset_token ?? undefined,
    reset_token_expires: row.reset_token_expires ? new Date(row.reset_token_expires).toISOString() : undefined,
    created_at: new Date(row.created_at).toISOString(),
  };
}

function toCourse(row: any): Course {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    lecturer_id: row.lecturer_id,
    lecturer_name: row.lecturer_name ?? undefined,
    description: row.description ?? undefined,
    created_at: new Date(row.created_at).toISOString(),
  };
}

function toEnrollment(row: any): Enrollment {
  return {
    id: row.id,
    course_id: row.course_id,
    student_id: row.student_id,
    student_name: row.student_name ?? undefined,
    student_id_number: row.student_id_number ?? undefined,
    student_email: row.student_email,
    status: row.status,
    enrolled_at: new Date(row.enrolled_at).toISOString(),
  };
}

function toSession(row: any): Session {
  return {
    id: row.id,
    course_id: row.course_id,
    course_name: row.course_name ?? undefined,
    course_code: row.course_code ?? undefined,
    lecturer_id: row.lecturer_id ?? undefined,
    started_at: new Date(row.started_at).toISOString(),
    expires_at: row.expires_at ? new Date(row.expires_at).toISOString() : undefined,
    status: row.status,
    location_lat: row.location_lat,
    location_lng: row.location_lng,
    geofence_enabled: row.geofence_enabled,
    geofence_radius_meters: row.geofence_radius_meters ?? undefined,
  };
}

function toAttendance(row: any): AttendanceRecord {
  return {
    id: row.id,
    session_id: row.session_id,
    course_id: row.course_id,
    student_id: row.student_id,
    student_name: row.student_name ?? undefined,
    student_id_number: row.student_id_number ?? undefined,
    student_email: row.student_email ?? undefined,
    marked_at: new Date(row.marked_at).toISOString(),
    status: row.status,
    scan_lat: row.scan_lat,
    scan_lng: row.scan_lng,
    verification_method: row.verification_method,
  };
}

class Database {
  // --- Profiles ---
  async getProfiles(): Promise<Profile[]> {
    const { rows } = await pool.query('select * from profiles order by created_at asc');
    return rows.map(toProfile);
  }

  async getProfileById(id: string): Promise<Profile | undefined> {
    const { rows } = await pool.query('select * from profiles where id = $1', [id]);
    return rows[0] ? toProfile(rows[0]) : undefined;
  }

  async getProfileByEmail(email: string): Promise<Profile | undefined> {
    const { rows } = await pool.query('select * from profiles where lower(email) = lower($1)', [email]);
    return rows[0] ? toProfile(rows[0]) : undefined;
  }

  async getProfileByVerificationToken(token: string): Promise<Profile | undefined> {
    const { rows } = await pool.query('select * from profiles where verification_token = $1', [token]);
    return rows[0] ? toProfile(rows[0]) : undefined;
  }

  async getProfileByResetToken(token: string): Promise<Profile | undefined> {
    const { rows } = await pool.query('select * from profiles where reset_token = $1', [token]);
    return rows[0] ? toProfile(rows[0]) : undefined;
  }

  async updateProfile(id: string, updates: Partial<Profile>): Promise<Profile | undefined> {
    const existing = await this.getProfileById(id);
    if (!existing) return undefined;
    const merged = { ...existing, ...updates };
    await pool.query(
      `update profiles set email_verified = $2, password_hash = $3, verification_token = $4,
        reset_token = $5, reset_token_expires = $6, student_id_number = $7 where id = $1`,
      [
        id,
        merged.email_verified,
        merged.password_hash ?? null,
        merged.verification_token ?? null,
        merged.reset_token ?? null,
        merged.reset_token_expires ?? null,
        merged.student_id_number ?? null,
      ]
    );
    return this.getProfileById(id);
  }

  async linkPendingEnrollments(
    email: string,
    studentId: string,
    studentName?: string,
    studentIdNumber?: string
  ): Promise<Enrollment[]> {
    const { rows } = await pool.query(
      `update enrollments set student_id = $2, status = 'active',
        student_name = coalesce($3, student_name),
        student_id_number = coalesce($4, student_id_number)
        where lower(student_email) = lower($1) returning *`,
      [email, studentId, studentName ?? null, studentIdNumber ?? null]
    );
    return rows.map(toEnrollment);
  }

  async createProfile(profile: Profile): Promise<Profile> {
    await pool.query(
      `insert into profiles (id, email, full_name, role, student_id_number, email_verified,
        password_hash, verification_token, created_at)
        values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        profile.id,
        profile.email,
        profile.full_name,
        profile.role,
        profile.student_id_number ?? null,
        profile.email_verified,
        profile.password_hash ?? null,
        profile.verification_token ?? null,
        profile.created_at,
      ]
    );
    if (profile.role === 'student') {
      await this.linkPendingEnrollments(profile.email, profile.id, profile.full_name, profile.student_id_number);
    }
    return profile;
  }

  // --- Courses ---
  async getCourses(lecturerId?: string): Promise<Course[]> {
    if (lecturerId) {
      const { rows } = await pool.query('select * from courses where lecturer_id = $1 order by created_at desc', [lecturerId]);
      return rows.map(toCourse);
    }
    const { rows } = await pool.query('select * from courses order by created_at desc');
    return rows.map(toCourse);
  }

  async getCourseById(id: string): Promise<Course | undefined> {
    const { rows } = await pool.query('select * from courses where id = $1', [id]);
    return rows[0] ? toCourse(rows[0]) : undefined;
  }

  async createCourse(course: Course): Promise<Course> {
    await pool.query(
      `insert into courses (id, name, code, lecturer_id, lecturer_name, description, created_at)
        values ($1, $2, $3, $4, $5, $6, $7)`,
      [course.id, course.name, course.code, course.lecturer_id, course.lecturer_name ?? null, course.description ?? null, course.created_at]
    );
    return course;
  }

  async deleteCourse(id: string): Promise<boolean> {
    const { rowCount } = await pool.query('delete from courses where id = $1', [id]);
    return (rowCount ?? 0) > 0;
  }

  // --- Enrollments ---
  async getEnrollments(courseId?: string, studentId?: string): Promise<Enrollment[]> {
    const conditions: string[] = [];
    const params: any[] = [];
    if (courseId) {
      params.push(courseId);
      conditions.push(`course_id = $${params.length}`);
    }
    if (studentId) {
      params.push(studentId);
      conditions.push(`student_id = $${params.length}`);
    }
    const where = conditions.length ? `where ${conditions.join(' and ')}` : '';
    const { rows } = await pool.query(`select * from enrollments ${where} order by enrolled_at asc`, params);
    return rows.map(toEnrollment);
  }

  async isStudentEnrolled(courseId: string, studentId: string): Promise<boolean> {
    const { rows } = await pool.query(
      'select 1 from enrollments where course_id = $1 and student_id = $2 limit 1',
      [courseId, studentId]
    );
    return rows.length > 0;
  }

  async createEnrollment(enrollment: Enrollment): Promise<Enrollment> {
    const exists = await pool.query(
      'select 1 from enrollments where course_id = $1 and student_id = $2 limit 1',
      [enrollment.course_id, enrollment.student_id]
    );
    if (exists.rows.length === 0) {
      await pool.query(
        `insert into enrollments (id, course_id, student_id, student_name, student_id_number, student_email, status, enrolled_at)
          values ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          enrollment.id,
          enrollment.course_id,
          enrollment.student_id,
          enrollment.student_name ?? null,
          enrollment.student_id_number ?? null,
          enrollment.student_email,
          enrollment.status,
          enrollment.enrolled_at,
        ]
      );
    }
    return enrollment;
  }

  async removeEnrollment(courseId: string, studentId: string): Promise<boolean> {
    const { rowCount } = await pool.query(
      'delete from enrollments where course_id = $1 and student_id = $2',
      [courseId, studentId]
    );
    return (rowCount ?? 0) > 0;
  }

  // --- Sessions ---
  async getSessions(courseId?: string, lecturerId?: string): Promise<Session[]> {
    const conditions: string[] = [];
    const params: any[] = [];
    if (courseId) {
      params.push(courseId);
      conditions.push(`course_id = $${params.length}`);
    }
    if (lecturerId) {
      params.push(lecturerId);
      conditions.push(`lecturer_id = $${params.length}`);
    }
    const where = conditions.length ? `where ${conditions.join(' and ')}` : '';
    const { rows } = await pool.query(`select * from sessions ${where} order by started_at desc`, params);
    return rows.map(toSession);
  }

  async getSessionById(id: string): Promise<Session | undefined> {
    const { rows } = await pool.query('select * from sessions where id = $1', [id]);
    return rows[0] ? toSession(rows[0]) : undefined;
  }

  async createSession(session: Session): Promise<Session> {
    await pool.query(
      `insert into sessions (id, course_id, course_name, course_code, lecturer_id, started_at, expires_at,
        status, location_lat, location_lng, geofence_enabled, geofence_radius_meters)
        values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        session.id,
        session.course_id,
        session.course_name ?? null,
        session.course_code ?? null,
        session.lecturer_id ?? null,
        session.started_at,
        session.expires_at ?? null,
        session.status,
        session.location_lat ?? null,
        session.location_lng ?? null,
        session.geofence_enabled,
        session.geofence_radius_meters ?? null,
      ]
    );
    return session;
  }

  async updateSession(id: string, updates: Partial<Session>): Promise<Session | undefined> {
    const existing = await this.getSessionById(id);
    if (!existing) return undefined;
    const merged = { ...existing, ...updates };
    await pool.query(
      `update sessions set status = $2, expires_at = $3, location_lat = $4, location_lng = $5,
        geofence_enabled = $6, geofence_radius_meters = $7 where id = $1`,
      [
        id,
        merged.status,
        merged.expires_at ?? null,
        merged.location_lat ?? null,
        merged.location_lng ?? null,
        merged.geofence_enabled,
        merged.geofence_radius_meters ?? null,
      ]
    );
    return this.getSessionById(id);
  }

  // --- Attendance Records ---
  async getAttendanceRecords(filters?: { sessionId?: string; courseId?: string; studentId?: string }): Promise<AttendanceRecord[]> {
    const conditions: string[] = [];
    const params: any[] = [];
    if (filters?.sessionId) {
      params.push(filters.sessionId);
      conditions.push(`session_id = $${params.length}`);
    }
    if (filters?.courseId) {
      params.push(filters.courseId);
      conditions.push(`course_id = $${params.length}`);
    }
    if (filters?.studentId) {
      params.push(filters.studentId);
      conditions.push(`student_id = $${params.length}`);
    }
    const where = conditions.length ? `where ${conditions.join(' and ')}` : '';
    const { rows } = await pool.query(`select * from attendance_records ${where} order by marked_at asc`, params);
    return rows.map(toAttendance);
  }

  async getAttendanceRecord(sessionId: string, studentId: string): Promise<AttendanceRecord | undefined> {
    const { rows } = await pool.query(
      'select * from attendance_records where session_id = $1 and student_id = $2',
      [sessionId, studentId]
    );
    return rows[0] ? toAttendance(rows[0]) : undefined;
  }

  async createAttendanceRecord(record: AttendanceRecord): Promise<AttendanceRecord> {
    const existing = await this.getAttendanceRecord(record.session_id, record.student_id);
    if (existing) return existing;
    await pool.query(
      `insert into attendance_records (id, session_id, course_id, student_id, student_name, student_id_number,
        student_email, marked_at, status, scan_lat, scan_lng, verification_method)
        values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        record.id,
        record.session_id,
        record.course_id,
        record.student_id,
        record.student_name ?? null,
        record.student_id_number ?? null,
        record.student_email ?? null,
        record.marked_at,
        record.status,
        record.scan_lat ?? null,
        record.scan_lng ?? null,
        record.verification_method,
      ]
    );
    return record;
  }

  async updateAttendanceRecord(id: string, updates: Partial<AttendanceRecord>): Promise<AttendanceRecord | undefined> {
    const { rows } = await pool.query('select * from attendance_records where id = $1', [id]);
    if (!rows[0]) return undefined;
    const existing = toAttendance(rows[0]);
    const merged = { ...existing, ...updates };
    await pool.query(
      'update attendance_records set status = $2, verification_method = $3 where id = $1',
      [id, merged.status, merged.verification_method]
    );
    return this.getAttendanceRecord(merged.session_id, merged.student_id);
  }
}

export const db = new Database();
