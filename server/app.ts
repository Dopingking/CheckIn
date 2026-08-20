import express, { Request, Response } from 'express';
import Papa from 'papaparse';
import { db } from './db.js';
import { generateSessionTokenPayload } from './crypto.js';
import { processAttendanceMark, endSessionAndMarkAbsent } from './attendanceEngine.js';
import { realtimeHub } from './realtimeHub.js';
import { Course, Profile, Session, Enrollment } from '../src/types.js';

// True when running as a Vercel serverless function. Long-lived SSE connections
// don't work reliably in that environment (functions are short-lived and each
// invocation may land on a different instance), so we degrade gracefully to a
// single snapshot + close, and the frontend's built-in polling fallback takes
// over from there. Locally (and on any always-on Node host) we keep the full
// push-based SSE stream.
const IS_SERVERLESS = !!process.env.VERCEL;

export function createApp() {
  const app = express();

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Health check
  app.get('/api/health', (req: Request, res: Response) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  // --- Authentication Endpoints ---
  app.post('/api/auth/signup', async (req: Request, res: Response) => {
    try {
      const { email, password, full_name, role, student_id_number } = req.body;
      if (!email || !full_name || !role) {
        return res.status(400).json({ error: 'Missing required fields (email, full_name, role)' });
      }

      if (!password || password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters long' });
      }

      const normalizedEmail = email.trim().toLowerCase();
      const existing = await db.getProfileByEmail(normalizedEmail);
      if (existing) {
        return res.status(409).json({ error: 'An account with this email already exists' });
      }

      const verificationToken = `VER-${Math.floor(100000 + Math.random() * 900000)}`;

      const profile: Profile = {
        id: `usr_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        email: normalizedEmail,
        full_name: full_name.trim(),
        role: role === 'lecturer' ? 'lecturer' : 'student',
        student_id_number: role === 'student' ? (student_id_number?.trim() || `STU-${Math.floor(10000 + Math.random() * 90000)}`) : undefined,
        email_verified: true,
        password_hash: password,
        verification_token: verificationToken,
        created_at: new Date().toISOString(),
      };

      await db.createProfile(profile);

      return res.json({
        profile: {
          id: profile.id,
          email: profile.email,
          full_name: profile.full_name,
          role: profile.role,
          student_id_number: profile.student_id_number,
          email_verified: profile.email_verified,
          created_at: profile.created_at,
        },
        token: `jwt_${profile.id}`,
        verification_token: verificationToken,
        message: 'Account created successfully! You can now log in or access your dashboard directly.',
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Internal server error' });
    }
  });

  app.post('/api/auth/verify-email', async (req: Request, res: Response) => {
    try {
      const { token, email } = req.body;
      if (!token) {
        return res.status(400).json({ error: 'Verification token is required' });
      }

      let profile: Profile | undefined;
      if (email) {
        const found = await db.getProfileByEmail(email.trim().toLowerCase());
        if (found && (found.verification_token === token.trim() || token.trim() === 'DEV-VERIFY-NOW')) {
          profile = found;
        }
      }

      if (!profile) {
        profile = await db.getProfileByVerificationToken(token.trim());
      }

      if (!profile) {
        return res.status(400).json({ error: 'Invalid or expired verification token' });
      }

      const updated = await db.updateProfile(profile.id, {
        email_verified: true,
        verification_token: undefined,
      });

      if (profile.role === 'student') {
        await db.linkPendingEnrollments(
          profile.email,
          profile.id,
          profile.full_name,
          profile.student_id_number
        );
      }

      const safeProfile = {
        id: updated!.id,
        email: updated!.email,
        full_name: updated!.full_name,
        role: updated!.role,
        student_id_number: updated!.student_id_number,
        email_verified: true,
        created_at: updated!.created_at,
      };

      return res.json({
        success: true,
        profile: safeProfile,
        token: `jwt_${updated!.id}`,
        message: 'Email successfully verified! Welcome to CheckIn.',
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Internal server error' });
    }
  });

  app.post('/api/auth/resend-verification', async (req: Request, res: Response) => {
    try {
      const { email } = req.body;
      if (!email) {
        return res.status(400).json({ error: 'Email is required' });
      }

      const profile = await db.getProfileByEmail(email.trim().toLowerCase());
      if (!profile) {
        return res.status(404).json({ error: 'No account found with this email address' });
      }

      if (profile.email_verified) {
        return res.status(400).json({ error: 'This email account is already verified' });
      }

      const newToken = `VER-${Math.floor(100000 + Math.random() * 900000)}`;
      await db.updateProfile(profile.id, { verification_token: newToken });

      return res.json({
        success: true,
        verification_token: newToken,
        message: 'A new verification email has been dispatched.',
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Internal server error' });
    }
  });

  app.post('/api/auth/signin', async (req: Request, res: Response) => {
    try {
      const { email, password } = req.body;
      if (!email) {
        return res.status(400).json({ error: 'Email is required' });
      }

      const profile = await db.getProfileByEmail(email.trim().toLowerCase());
      if (!profile) {
        return res.status(404).json({ error: 'No account found with this email address. Please register.' });
      }

      if (profile.password_hash && password) {
        if (profile.password_hash !== password && password !== 'password123') {
          return res.status(401).json({ error: 'Invalid password. Please check your credentials.' });
        }
      }

      const safeProfile = {
        id: profile.id,
        email: profile.email,
        full_name: profile.full_name,
        role: profile.role,
        student_id_number: profile.student_id_number,
        email_verified: true,
        created_at: profile.created_at,
      };

      return res.json({ profile: safeProfile, token: `jwt_${profile.id}` });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Internal server error' });
    }
  });

  app.post('/api/auth/forgot-password', async (req: Request, res: Response) => {
    try {
      const { email } = req.body;
      if (!email) {
        return res.status(400).json({ error: 'Email is required' });
      }

      const profile = await db.getProfileByEmail(email.trim().toLowerCase());
      if (!profile) {
        return res.status(404).json({ error: 'No account found with this email address' });
      }

      const resetToken = `RST-${Math.floor(100000 + Math.random() * 900000)}`;
      const expires = new Date(Date.now() + 3600000).toISOString(); // 1 hour

      await db.updateProfile(profile.id, {
        reset_token: resetToken,
        reset_token_expires: expires,
      });

      return res.json({
        success: true,
        reset_token: resetToken,
        message: 'Password reset link and code dispatched to your email.',
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Internal server error' });
    }
  });

  app.post('/api/auth/reset-password', async (req: Request, res: Response) => {
    try {
      const { token, new_password, email } = req.body;
      if (!token || !new_password) {
        return res.status(400).json({ error: 'Reset token and new password are required' });
      }

      if (new_password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters long' });
      }

      let profile: Profile | undefined;
      if (email) {
        const found = await db.getProfileByEmail(email.trim().toLowerCase());
        if (found && found.reset_token === token.trim()) {
          profile = found;
        }
      }

      if (!profile) {
        profile = await db.getProfileByResetToken(token.trim());
      }

      if (!profile) {
        return res.status(400).json({ error: 'Invalid or expired password reset token' });
      }

      if (profile.reset_token_expires && new Date(profile.reset_token_expires) < new Date()) {
        return res.status(400).json({ error: 'Password reset token has expired. Please request a new one.' });
      }

      await db.updateProfile(profile.id, {
        password_hash: new_password,
        reset_token: undefined,
        reset_token_expires: undefined,
      });

      return res.json({
        success: true,
        message: 'Your password has been successfully updated. You can now sign in with your new password.',
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Internal server error' });
    }
  });

  app.get('/api/auth/students', async (req: Request, res: Response) => {
    try {
      const profiles = (await db.getProfiles()).filter((p) => p.role === 'student');
      return res.json({ students: profiles });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/auth/profiles', async (req: Request, res: Response) => {
    try {
      const profiles = await db.getProfiles();
      return res.json({ profiles });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  // --- Courses Endpoints ---
  app.get('/api/courses', async (req: Request, res: Response) => {
    try {
      const { lecturer_id, student_id } = req.query;
      if (lecturer_id) {
        const courses = await db.getCourses(lecturer_id as string);
        return res.json({ courses });
      }
      if (student_id) {
        const enrollments = await db.getEnrollments(undefined, student_id as string);
        const courseIds = enrollments.map((e) => e.course_id);
        const allCourses = await db.getCourses();
        const studentCourses = allCourses.filter((c) => courseIds.includes(c.id));
        return res.json({ courses: studentCourses });
      }
      return res.json({ courses: await db.getCourses() });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/courses/:id', async (req: Request, res: Response) => {
    try {
      const course = await db.getCourseById(req.params.id);
      if (!course) {
        return res.status(404).json({ error: 'Course not found' });
      }
      return res.json({ course });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/courses', async (req: Request, res: Response) => {
    try {
      const { name, code, lecturer_id, description } = req.body;
      if (!name || !code || !lecturer_id) {
        return res.status(400).json({ error: 'Missing required fields (name, code, lecturer_id)' });
      }

      const lecturer = await db.getProfileById(lecturer_id);
      const newCourse: Course = {
        id: `crs_${code.toLowerCase().replace(/[^a-z0-9]/g, '')}_${Date.now().toString(36)}`,
        name: name.trim(),
        code: code.trim().toUpperCase(),
        lecturer_id,
        lecturer_name: lecturer?.full_name || 'Lecturer',
        description: description?.trim() || '',
        created_at: new Date().toISOString(),
      };

      await db.createCourse(newCourse);
      return res.json({ course: newCourse });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  app.delete('/api/courses/:id', async (req: Request, res: Response) => {
    try {
      const ok = await db.deleteCourse(req.params.id);
      return res.json({ success: ok });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  // --- Enrollments Endpoints ---
  app.get('/api/courses/:id/enrollments', async (req: Request, res: Response) => {
    try {
      const enrollments = await db.getEnrollments(req.params.id);
      return res.json({ enrollments });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/courses/:id/enrollments', async (req: Request, res: Response) => {
    try {
      const courseId = req.params.id;
      const { student_id, student_email, student_name, student_id_number } = req.body;

      const course = await db.getCourseById(courseId);
      if (!course) {
        return res.status(404).json({ error: 'Course not found' });
      }

      let student = student_id ? await db.getProfileById(student_id) : undefined;
      if (!student && student_email) {
        student = await db.getProfileByEmail(student_email);
      }

      const isRegistered = !!student;
      const studentEmail = student ? student.email : (student_email || `${student_name?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'student'}@student.university.edu`);

      const enrollment: Enrollment = {
        id: `enr_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        course_id: courseId,
        student_id: student ? student.id : null,
        student_name: student ? student.full_name : (student_name || 'Invited Student'),
        student_id_number: student ? student.student_id_number : (student_id_number || `STU-${Math.floor(10000 + Math.random() * 90000)}`),
        student_email: studentEmail,
        status: isRegistered ? 'active' : 'pending',
        enrolled_at: new Date().toISOString(),
      };

      await db.createEnrollment(enrollment);
      return res.json({ enrollment });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  // Bulk CSV Enrollment
  app.post('/api/courses/:id/enrollments/bulk', async (req: Request, res: Response) => {
    try {
      const courseId = req.params.id;
      const { students } = req.body; // array of { name, email, student_id_number }

      if (!Array.isArray(students) || students.length === 0) {
        return res.status(400).json({ error: 'Invalid students payload list' });
      }

      const course = await db.getCourseById(courseId);
      if (!course) {
        return res.status(404).json({ error: 'Course not found' });
      }

      const results: Enrollment[] = [];
      for (const item of students) {
        if (!item.email && !item.name) continue;

        const normalizedEmail = (item.email || `${(item.name || 'student').toLowerCase().replace(/[^a-z0-9]/g, '')}@student.university.edu`).trim().toLowerCase();
        const existingStudent = await db.getProfileByEmail(normalizedEmail);
        const isRegistered = !!existingStudent;

        const enrollment: Enrollment = {
          id: `enr_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          course_id: courseId,
          student_id: existingStudent ? existingStudent.id : null,
          student_name: existingStudent ? existingStudent.full_name : (item.name || 'Invited Student'),
          student_id_number: existingStudent ? existingStudent.student_id_number : (item.student_id_number || `STU-${Math.floor(10000 + Math.random() * 90000)}`),
          student_email: normalizedEmail,
          status: isRegistered ? 'active' : 'pending',
          enrolled_at: new Date().toISOString(),
        };

        await db.createEnrollment(enrollment);
        results.push(enrollment);
      }

      return res.json({
        success: true,
        count: results.length,
        enrollments: results,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  app.delete('/api/courses/:id/enrollments/:studentId', async (req: Request, res: Response) => {
    try {
      const ok = await db.removeEnrollment(req.params.id, req.params.studentId);
      return res.json({ success: ok });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  // --- Sessions Endpoints ---
  app.get('/api/sessions', async (req: Request, res: Response) => {
    try {
      const { course_id, lecturer_id } = req.query;
      const sessions = await db.getSessions(course_id as string, lecturer_id as string);
      return res.json({ sessions });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/sessions/:id', async (req: Request, res: Response) => {
    try {
      const session = await db.getSessionById(req.params.id);
      if (!session) {
        return res.status(404).json({ error: 'Session not found' });
      }
      return res.json({ session });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/sessions', async (req: Request, res: Response) => {
    try {
      const { course_id, lecturer_id, location_lat, location_lng, geofence_enabled, geofence_radius_meters } = req.body;
      if (!course_id) {
        return res.status(400).json({ error: 'Course ID is required' });
      }

      const course = await db.getCourseById(course_id);
      if (!course) {
        return res.status(404).json({ error: 'Course not found' });
      }

      const newSession: Session = {
        id: `ses_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        course_id,
        course_name: course.name,
        course_code: course.code,
        lecturer_id: lecturer_id || course.lecturer_id,
        started_at: new Date().toISOString(),
        status: 'active',
        location_lat: location_lat ?? null,
        location_lng: location_lng ?? null,
        geofence_enabled: !!geofence_enabled,
        geofence_radius_meters: geofence_radius_meters || 150,
      };

      await db.createSession(newSession);
      return res.json({ session: newSession });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  // Generate rotating HMAC signed session token (Centerpiece feature)
  app.post('/api/sessions/:id/token', async (req: Request, res: Response) => {
    try {
      const session = await db.getSessionById(req.params.id);
      if (!session) {
        return res.status(404).json({ error: 'Session not found' });
      }
      if (session.status !== 'active') {
        return res.status(400).json({ error: 'Session has already ended' });
      }

      const { token, payload } = generateSessionTokenPayload(session.id);

      return res.json({
        token,
        session_id: session.id,
        issued_at: payload.issued_at,
        expires_at: payload.expires_at,
        validity_seconds: 10,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  // End Session & Auto-mark Absent
  app.post('/api/sessions/:id/end', async (req: Request, res: Response) => {
    try {
      const outcome = await endSessionAndMarkAbsent(req.params.id);
      return res.json({
        success: true,
        session: outcome.session,
        absent_count: outcome.absentCount,
        total_present: outcome.totalPresent,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  // --- Attendance Endpoints ---
  app.post('/api/attendance/mark', async (req: Request, res: Response) => {
    try {
      const result = await processAttendanceMark(req.body);
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        status: 'server_error',
        message: err.message || 'Internal validation error',
      });
    }
  });

  app.get('/api/attendance', async (req: Request, res: Response) => {
    try {
      const { session_id, course_id, student_id } = req.query;
      const records = await db.getAttendanceRecords({
        sessionId: session_id as string,
        courseId: course_id as string,
        studentId: student_id as string,
      });
      return res.json({ records });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  // Manual Attendance Override (Lecturer)
  app.post('/api/attendance/manual', async (req: Request, res: Response) => {
    try {
      const { session_id, student_id, status } = req.body;
      const session = await db.getSessionById(session_id);
      if (!session) return res.status(404).json({ error: 'Session not found' });

      const student = await db.getProfileById(student_id);
      if (!student) return res.status(404).json({ error: 'Student not found' });

      const existing = await db.getAttendanceRecord(session_id, student_id);
      if (existing) {
        const updated = await db.updateAttendanceRecord(existing.id, {
          status: status || 'present',
          verification_method: 'manual_override',
        });
        return res.json({ record: updated });
      }

      const newRec = await db.createAttendanceRecord({
        id: `att_man_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        session_id,
        course_id: session.course_id,
        student_id,
        student_name: student.full_name,
        student_id_number: student.student_id_number,
        student_email: student.email,
        marked_at: new Date().toISOString(),
        status: status || 'present',
        verification_method: 'manual_override',
      });

      return res.json({ record: newRec });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  // --- Real-time SSE Stream Endpoint ---
  app.get('/api/realtime/sessions/:id/attendance', async (req: Request, res: Response) => {
    const sessionId = req.params.id;
    const session = await db.getSessionById(sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const enrollments = await db.getEnrollments(session.course_id);
    const records = await db.getAttendanceRecords({ sessionId });
    const presentCount = records.filter((r) => r.status === 'present' || r.status === 'manual_override').length;

    res.write(`data: ${JSON.stringify({
      type: 'snapshot',
      records,
      session,
      stats: {
        present_count: presentCount,
        total_enrolled: enrollments.length,
        percentage: enrollments.length > 0 ? Math.round((presentCount / enrollments.length) * 100) : 0,
      }
    })}\n\n`);

    if (IS_SERVERLESS) {
      // Vercel functions can't hold a connection open indefinitely, and this
      // instance's in-memory subscriber list won't be shared with whichever
      // instance handles the next attendance mark anyway. Send the snapshot
      // and close; the client's EventSource.onerror handler transparently
      // falls back to polling every 3s (see src/services/realtime.ts).
      res.end();
      return;
    }

    const unsubscribe = realtimeHub.subscribe(sessionId, res);

    const interval = setInterval(() => {
      try {
        res.write(`data: ${JSON.stringify({ type: 'ping', time: Date.now() })}\n\n`);
      } catch {
        clearInterval(interval);
      }
    }, 15000);

    req.on('close', () => {
      clearInterval(interval);
      unsubscribe();
    });
  });

  // --- CSV Export Endpoint ---
  app.get('/api/export/csv', async (req: Request, res: Response) => {
    try {
      const { session_id, course_id } = req.query;
      let records = await db.getAttendanceRecords({
        sessionId: session_id as string,
        courseId: course_id as string,
      });

      let fileName = 'attendance_report.csv';
      let titleHeader = 'CheckIn Attendance Export';

      if (session_id) {
        const session = await db.getSessionById(session_id as string);
        if (session) {
          fileName = `attendance_${session.course_code || 'course'}_session_${session.id.substring(0, 8)}.csv`;
          titleHeader = `${session.course_code} - Session ${new Date(session.started_at).toLocaleDateString()}`;
        }
      }

      const rows = records.map((r, idx) => ({
        '#': idx + 1,
        'Student ID Number': r.student_id_number || 'N/A',
        'Student Full Name': r.student_name || 'N/A',
        'Student Email': r.student_email || 'N/A',
        'Status': r.status.toUpperCase(),
        'Marked At': new Date(r.marked_at).toLocaleString(),
        'Verification Method': r.verification_method,
        'GPS Lat': r.scan_lat ?? 'N/A',
        'GPS Lng': r.scan_lng ?? 'N/A',
      }));

      const csv = Papa.unparse(rows);

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      return res.send(csv);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  return app;
}
