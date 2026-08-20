import { Course, Enrollment, Session, AttendanceRecord, Profile } from '../types.js';

export const dbService = {
  // --- Courses ---
  async getCourses(params?: { lecturer_id?: string; student_id?: string }): Promise<Course[]> {
    const query = new URLSearchParams();
    if (params?.lecturer_id) query.set('lecturer_id', params.lecturer_id);
    if (params?.student_id) query.set('student_id', params.student_id);

    const res = await fetch(`/api/courses?${query.toString()}`);
    if (!res.ok) throw new Error('Failed to fetch courses');
    const data = await res.json();
    return data.courses || [];
  },

  async getCourse(courseId: string): Promise<Course> {
    const res = await fetch(`/api/courses/${courseId}`);
    if (!res.ok) throw new Error('Course not found');
    const data = await res.json();
    return data.course;
  },

  async createCourse(course: {
    name: string;
    code: string;
    lecturer_id: string;
    description?: string;
  }): Promise<Course> {
    const res = await fetch('/api/courses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(course),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to create course');
    }
    const data = await res.json();
    return data.course;
  },

  async deleteCourse(courseId: string): Promise<boolean> {
    const res = await fetch(`/api/courses/${courseId}`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error('Failed to delete course');
    const data = await res.json();
    return !!data.success;
  },

  // --- Enrollments ---
  async getEnrollments(courseId: string): Promise<Enrollment[]> {
    const res = await fetch(`/api/courses/${courseId}/enrollments`);
    if (!res.ok) throw new Error('Failed to fetch enrollments');
    const data = await res.json();
    return data.enrollments || [];
  },

  async enrollStudent(courseId: string, studentData: {
    student_id?: string;
    student_email?: string;
    student_name?: string;
    student_id_number?: string;
  }): Promise<Enrollment> {
    const res = await fetch(`/api/courses/${courseId}/enrollments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(studentData),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to enroll student');
    }
    const data = await res.json();
    return data.enrollment;
  },

  async bulkEnrollStudents(courseId: string, students: Array<{
    name: string;
    email: string;
    student_id_number?: string;
  }>): Promise<{ count: number; enrollments: Enrollment[] }> {
    const res = await fetch(`/api/courses/${courseId}/enrollments/bulk`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ students }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to bulk enroll students');
    }
    return await res.json();
  },

  async removeEnrollment(courseId: string, studentId: string): Promise<boolean> {
    const res = await fetch(`/api/courses/${courseId}/enrollments/${studentId}`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error('Failed to remove enrollment');
    const data = await res.json();
    return !!data.success;
  },

  // --- Sessions ---
  async getSessions(params?: { course_id?: string; lecturer_id?: string }): Promise<Session[]> {
    const query = new URLSearchParams();
    if (params?.course_id) query.set('course_id', params.course_id);
    if (params?.lecturer_id) query.set('lecturer_id', params.lecturer_id);

    const res = await fetch(`/api/sessions?${query.toString()}`);
    if (!res.ok) throw new Error('Failed to fetch sessions');
    const data = await res.json();
    return data.sessions || [];
  },

  async getSession(sessionId: string): Promise<Session> {
    const res = await fetch(`/api/sessions/${sessionId}`);
    if (!res.ok) throw new Error('Session not found');
    const data = await res.json();
    return data.session;
  },

  async createSession(data: {
    course_id: string;
    lecturer_id?: string;
    location_lat?: number | null;
    location_lng?: number | null;
    geofence_enabled?: boolean;
    geofence_radius_meters?: number;
  }): Promise<Session> {
    const res = await fetch('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to create session');
    }
    const json = await res.json();
    return json.session;
  },

  async endSession(sessionId: string): Promise<{ session: Session; absent_count: number; total_present: number }> {
    const res = await fetch(`/api/sessions/${sessionId}/end`, {
      method: 'POST',
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to end session');
    }
    return await res.json();
  },

  // --- Attendance Records ---
  async getAttendanceRecords(params?: {
    session_id?: string;
    course_id?: string;
    student_id?: string;
  }): Promise<AttendanceRecord[]> {
    const query = new URLSearchParams();
    if (params?.session_id) query.set('session_id', params.session_id);
    if (params?.course_id) query.set('course_id', params.course_id);
    if (params?.student_id) query.set('student_id', params.student_id);

    const res = await fetch(`/api/attendance?${query.toString()}`);
    if (!res.ok) throw new Error('Failed to fetch attendance records');
    const data = await res.json();
    return data.records || [];
  },

  async manualMarkAttendance(data: {
    session_id: string;
    student_id: string;
    status: 'present' | 'absent' | 'late';
  }): Promise<AttendanceRecord> {
    const res = await fetch('/api/attendance/manual', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to manually update attendance');
    }
    const json = await res.json();
    return json.record;
  },
};
