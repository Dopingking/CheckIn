import { db } from './db.js';
import { verifySessionToken, calculateHaversineDistanceMeters } from './crypto.js';
import { realtimeHub } from './realtimeHub.js';
import { MarkAttendanceRequest, MarkAttendanceResponse, AttendanceRecord, Session } from '../src/types.js';

export async function processAttendanceMark(req: MarkAttendanceRequest): Promise<MarkAttendanceResponse> {
  const { token, student_id, scan_lat, scan_lng } = req;

  if (!token || !student_id) {
    return {
      success: false,
      status: 'server_error',
      message: 'Missing required token or student identification.',
    };
  }

  // 1. Verify student profile exists
  const student = await db.getProfileById(student_id);
  if (!student) {
    return {
      success: false,
      status: 'server_error',
      message: 'Student account not found in system database.',
    };
  }

  // 2. Verify HMAC Token & Expiry
  const tokenVerification = verifySessionToken(token);

  if (tokenVerification.status === 'malformed' || tokenVerification.status === 'invalid_signature') {
    return {
      success: false,
      status: 'invalid_signature',
      message: 'Cryptographic signature invalid or token was tampered with.',
      debug_info: {
        token_age_seconds: tokenVerification.ageSeconds,
      }
    };
  }

  if (tokenVerification.status === 'expired') {
    return {
      success: false,
      status: 'expired_code',
      message: `QR code expired (${tokenVerification.ageSeconds || 10}s old). Please scan the freshly rotating QR on the lecturer screen.`,
      debug_info: {
        token_age_seconds: tokenVerification.ageSeconds,
      }
    };
  }

  const sessionId = tokenVerification.payload!.session_id;

  // 3. Verify Session exists and is active
  const session = await db.getSessionById(sessionId);
  if (!session) {
    return {
      success: false,
      status: 'server_error',
      message: 'Attendance session not found.',
    };
  }

  if (session.status !== 'active') {
    return {
      success: false,
      status: 'session_ended',
      message: 'This attendance session has already been concluded by the lecturer.',
      session,
    };
  }

  const course = await db.getCourseById(session.course_id);

  // 4. Verify Student is enrolled in this course
  const isEnrolled = await db.isStudentEnrolled(session.course_id, student_id);
  if (!isEnrolled) {
    return {
      success: false,
      status: 'not_enrolled',
      message: `You are not enrolled in ${course?.code || 'this course'} (${course?.name || ''}). Please contact the lecturer to enroll.`,
      session,
      course,
    };
  }

  // 5. Verify Student has NOT already been marked for this session
  const existingRecord = await db.getAttendanceRecord(sessionId, student_id);
  if (existingRecord) {
    return {
      success: false,
      status: 'already_marked',
      message: `Attendance already recorded at ${new Date(existingRecord.marked_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}.`,
      record: existingRecord,
      session,
      course,
    };
  }

  // 6. Optional Geofence validation
  if (session.geofence_enabled && session.location_lat != null && session.location_lng != null) {
    if (scan_lat == null || scan_lng == null) {
      return {
        success: false,
        status: 'geofence_failed',
        message: 'This session requires GPS location verification. Please allow location permissions and try again.',
        session,
        course,
      };
    }

    const distance = calculateHaversineDistanceMeters(
      session.location_lat,
      session.location_lng,
      scan_lat,
      scan_lng
    );

    const allowedRadius = session.geofence_radius_meters || 150;
    if (distance > allowedRadius) {
      return {
        success: false,
        status: 'geofence_failed',
        message: `Location check failed. You are ${distance}m away from the classroom (max allowed: ${allowedRadius}m).`,
        session,
        course,
        debug_info: {
          distance_meters: distance,
        }
      };
    }
  }

  // 7. Success: Create Attendance Record
  const newRecord: AttendanceRecord = {
    id: `att_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    session_id: sessionId,
    course_id: session.course_id,
    student_id: student.id,
    student_name: student.full_name,
    student_id_number: student.student_id_number,
    student_email: student.email,
    marked_at: new Date().toISOString(),
    status: 'present',
    scan_lat: scan_lat || null,
    scan_lng: scan_lng || null,
    verification_method: 'qr_hmac',
  };

  await db.createAttendanceRecord(newRecord);

  // Broadcast real-time update to lecturer's live dashboard (best-effort; only
  // reaches clients connected to this same server instance).
  const allEnrolled = await db.getEnrollments(session.course_id);
  const allMarked = await db.getAttendanceRecords({ sessionId });
  const presentCount = allMarked.filter((r) => r.status === 'present' || r.status === 'manual_override').length;
  const totalEnrolled = allEnrolled.length;
  const percentage = totalEnrolled > 0 ? Math.round((presentCount / totalEnrolled) * 100) : 0;

  realtimeHub.broadcastToSession(sessionId, {
    type: 'attendance_marked',
    record: newRecord,
    session,
    stats: {
      present_count: presentCount,
      total_enrolled: totalEnrolled,
      percentage,
    }
  });

  return {
    success: true,
    status: 'success',
    message: `Attendance confirmed! You are marked present for ${course?.code || ''} - ${course?.name || ''}.`,
    record: newRecord,
    session,
    course,
  };
}

export async function endSessionAndMarkAbsent(sessionId: string): Promise<{
  session: Session;
  absentCount: number;
  totalPresent: number;
}> {
  const session = await db.getSessionById(sessionId);
  if (!session) {
    throw new Error('Session not found');
  }

  session.status = 'ended';
  session.expires_at = new Date().toISOString();
  await db.updateSession(sessionId, session);

  // Find all enrolled students who were NOT marked
  const enrollments = await db.getEnrollments(session.course_id);
  const existingRecords = await db.getAttendanceRecords({ sessionId });
  const markedStudentIds = new Set(existingRecords.map((r) => r.student_id));

  let absentCount = 0;
  for (const enr of enrollments) {
    if (enr.student_id && !markedStudentIds.has(enr.student_id)) {
      const student = await db.getProfileById(enr.student_id);
      const absentRecord: AttendanceRecord = {
        id: `att_abs_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        session_id: sessionId,
        course_id: session.course_id,
        student_id: enr.student_id,
        student_name: student?.full_name || enr.student_name || 'Enrolled Student',
        student_id_number: student?.student_id_number || enr.student_id_number,
        student_email: student?.email || enr.student_email,
        marked_at: new Date().toISOString(),
        status: 'absent',
        verification_method: 'auto_absent',
      };
      await db.createAttendanceRecord(absentRecord);
      absentCount++;
    }
  }

  const updatedRecords = await db.getAttendanceRecords({ sessionId });
  const totalPresent = updatedRecords.filter((r) => r.status === 'present' || r.status === 'manual_override').length;

  realtimeHub.broadcastToSession(sessionId, {
    type: 'session_ended',
    session,
    stats: {
      present_count: totalPresent,
      total_enrolled: enrollments.length,
      percentage: enrollments.length > 0 ? Math.round((totalPresent / enrollments.length) * 100) : 0,
    }
  });

  return {
    session,
    absentCount,
    totalPresent,
  };
}
