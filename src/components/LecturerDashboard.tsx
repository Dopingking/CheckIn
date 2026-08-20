import React, { useState, useEffect, useCallback } from 'react';
import Papa from 'papaparse';
import { dbService } from '../services/db.js';
import { Course, Session, Enrollment, AttendanceRecord, Profile } from '../types.js';
import { GatePassLoader } from './GatePassLoader.js';
import {
  Plus,
  Play,
  Users,
  BookOpen,
  FileSpreadsheet,
  Download,
  Upload,
  Radio,
  Clock,
  MapPin,
  Trash2,
  Edit,
  Eye,
  RefreshCw,
  Search,
  AlertCircle,
  Sliders,
  ChevronRight,
  ShieldCheck,
  Award,
  Ticket,
  CheckCircle2,
  X
} from 'lucide-react';

interface LecturerDashboardProps {
  user: Profile;
  onLaunchLiveSession: (session: Session, course?: Course) => void;
  initialTab?: string;
}

export const LecturerDashboard: React.FC<LecturerDashboardProps> = ({
  user,
  onLaunchLiveSession,
  initialTab = 'overview',
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'overview' | 'courses' | 'records'>(
    (initialTab as any) || 'overview'
  );

  const [courses, setCourses] = useState<Course[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [courseEnrollments, setCourseEnrollments] = useState<Enrollment[]>([]);

  // Create Course Modal State
  const [isCreateCourseOpen, setIsCreateCourseOpen] = useState(false);
  const [newCourseName, setNewCourseName] = useState('');
  const [newCourseCode, setNewCourseCode] = useState('');
  const [newCourseDesc, setNewCourseDesc] = useState('');

  // Start Session Modal State
  const [isStartSessionOpen, setIsStartSessionOpen] = useState(false);
  const [sessionCourseId, setSessionCourseId] = useState('');
  const [geofenceEnabled, setGeofenceEnabled] = useState(false);
  const [geofenceRadius, setGeofenceRadius] = useState(150);
  const [currentGps, setCurrentGps] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsAcquiring, setGpsAcquiring] = useState(false);

  // Enroll Student Modal State
  const [isEnrollModalOpen, setIsEnrollModalOpen] = useState(false);
  const [singleStudentName, setSingleStudentName] = useState('');
  const [singleStudentEmail, setSingleStudentEmail] = useState('');
  const [singleStudentId, setSingleStudentId] = useState('');

  // CSV Bulk Import Modal State
  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false);
  const [csvParsedStudents, setCsvParsedStudents] = useState<
    Array<{ name: string; email: string; student_id_number: string }>
  >([]);
  const [csvFileName, setCsvFileName] = useState<string>('');
  const [csvError, setCsvError] = useState<string | null>(null);

  // Records / History Filtering State
  const [recordsFilterCourse, setRecordsFilterCourse] = useState<string>('all');
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [selectedSessionForDetail, setSelectedSessionForDetail] = useState<Session | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Fetch all initial data
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [fetchedCourses, fetchedSessions, fetchedAttendance] = await Promise.all([
        dbService.getCourses({ lecturer_id: user.id }),
        dbService.getSessions({ lecturer_id: user.id }),
        dbService.getAttendanceRecords(),
      ]);

      setCourses(fetchedCourses);
      setSessions(fetchedSessions);
      setAttendanceRecords(fetchedAttendance);

      if (fetchedCourses.length > 0 && !selectedCourse) {
        setSelectedCourse(fetchedCourses[0]);
      }
    } catch (err) {
      console.error('Failed to load lecturer data:', err);
    } finally {
      setLoading(false);
    }
  }, [user.id, selectedCourse]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Load enrollments whenever selectedCourse changes
  useEffect(() => {
    if (selectedCourse) {
      dbService
        .getEnrollments(selectedCourse.id)
        .then(setCourseEnrollments)
        .catch(console.warn);
    }
  }, [selectedCourse]);

  // Auto-dismiss status message after 4s
  useEffect(() => {
    if (statusMessage) {
      const t = setTimeout(() => setStatusMessage(null), 4000);
      return () => clearTimeout(t);
    }
  }, [statusMessage]);

  // Geolocation lookup for lecturer when starting geofenced session
  const acquireCurrentLocation = () => {
    if (!('geolocation' in navigator)) {
      setStatusMessage({ type: 'error', text: 'Geolocation is not supported in this browser' });
      return;
    }
    setGpsAcquiring(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCurrentGps({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setGpsAcquiring(false);
      },
      (err) => {
        console.warn('Could not acquire GPS:', err);
        setGpsAcquiring(false);
        setStatusMessage({
          type: 'error',
          text: 'Unable to acquire precise GPS coordinates. Geofencing will be disabled for this session.',
        });
        setGeofenceEnabled(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // Create Course Handler
  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCourseCode || !newCourseName) return;

    try {
      const course = await dbService.createCourse({
        code: newCourseCode.trim().toUpperCase(),
        name: newCourseName.trim(),
        description: newCourseDesc.trim(),
        lecturer_id: user.id,
      });

      setCourses((prev) => [...prev, course]);
      setSelectedCourse(course);
      setIsCreateCourseOpen(false);
      setNewCourseCode('');
      setNewCourseName('');
      setNewCourseDesc('');
      setStatusMessage({ type: 'success', text: `Course "${course.code}" created successfully!` });
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err.message || 'Failed to create course' });
    }
  };

  // Start Session Handler
  const handleStartSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionCourseId) return;

    const course = courses.find((c) => c.id === sessionCourseId);
    if (!course) return;

    try {
      const session = await dbService.createSession({
        course_id: course.id,
        lecturer_id: user.id,
        geofence_enabled: geofenceEnabled,
        location_lat: geofenceEnabled && currentGps ? currentGps.lat : null,
        location_lng: geofenceEnabled && currentGps ? currentGps.lng : null,
        geofence_radius_meters: geofenceEnabled ? Number(geofenceRadius) : undefined,
      });

      setSessions((prev) => [session, ...prev]);
      setIsStartSessionOpen(false);
      onLaunchLiveSession(session, course);
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err.message || 'Failed to start session' });
    }
  };

  // Single Student Enroll Handler
  const handleEnrollSingleStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourse || !singleStudentName || !singleStudentEmail) return;

    try {
      const enrollment = await dbService.enrollStudent(selectedCourse.id, {
        student_name: singleStudentName.trim(),
        student_email: singleStudentEmail.trim(),
        student_id_number: singleStudentId.trim(),
      });

      setCourseEnrollments((prev) => [...prev, enrollment]);
      setIsEnrollModalOpen(false);
      setSingleStudentName('');
      setSingleStudentEmail('');
      setSingleStudentId('');
      setStatusMessage({ type: 'success', text: `Student enrolled into ${selectedCourse.code}!` });
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err.message || 'Failed to enroll student' });
    }
  };

  // Handle CSV File Selection & Parse
  const handleCsvFile = (file: File) => {
    setCsvError(null);
    setCsvFileName(file.name);

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        if (results.errors.length > 0) {
          setCsvError(`CSV Parse Error: ${results.errors[0].message}`);
          return;
        }

        const data: any[] = results.data;
        if (data.length === 0) {
          setCsvError('The selected CSV file contains no data rows.');
          return;
        }

        const mapped = data
          .map((row) => {
            const name =
              row.name ||
              row.Name ||
              row['Full Name'] ||
              row['Student Name'] ||
              row.fullName ||
              '';
            const email =
              row.email ||
              row.Email ||
              row['Email Address'] ||
              row.student_email ||
              '';
            const student_id_number =
              row.student_id_number ||
              row.student_id ||
              row.id ||
              row.ID ||
              row['Student ID'] ||
              row.matric_no ||
              '';

            return {
              name: String(name).trim(),
              email: String(email).trim(),
              student_id_number: String(student_id_number).trim(),
            };
          })
          .filter((item) => item.name || item.email);

        if (mapped.length === 0) {
          setCsvError('Could not find required columns (name, email, student_id_number) in CSV.');
          return;
        }

        setCsvParsedStudents(mapped);
      },
      error: (err) => {
        setCsvError(`Failed to read CSV: ${err.message}`);
      },
    });
  };

  // Submit CSV Bulk Enroll
  const handleSubmitCsvEnrollment = async () => {
    if (!selectedCourse || csvParsedStudents.length === 0) return;

    try {
      const res = await dbService.bulkEnrollStudents(selectedCourse.id, csvParsedStudents);
      const updated = await dbService.getEnrollments(selectedCourse.id);
      setCourseEnrollments(updated);
      setIsCsvModalOpen(false);
      setCsvParsedStudents([]);
      setCsvFileName('');
      setStatusMessage({
        type: 'success',
        text: `Successfully imported and enrolled ${res.count} students into ${selectedCourse.code}!`,
      });
    } catch (err: any) {
      setCsvError(err.message || 'Bulk enrollment failed');
    }
  };

  // Remove Enrollment
  const handleRemoveStudent = async (studentId: string) => {
    if (!selectedCourse) return;
    if (!confirm('Are you sure you want to remove this student from the course?')) return;

    try {
      await dbService.removeEnrollment(selectedCourse.id, studentId);
      setCourseEnrollments((prev) => prev.filter((e) => e.student_id !== studentId));
      setStatusMessage({ type: 'success', text: 'Student removed from course roster.' });
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err.message || 'Failed to remove student' });
    }
  };

  // Manual Attendance Toggle
  const handleManualOverride = async (sessionId: string, studentId: string, currentStatus: string) => {
    const nextStatus = currentStatus === 'present' ? 'absent' : 'present';
    try {
      const updated = await dbService.manualMarkAttendance({
        session_id: sessionId,
        student_id: studentId,
        status: nextStatus,
      });

      setAttendanceRecords((prev) => {
        const idx = prev.findIndex((r) => r.session_id === sessionId && r.student_id === studentId);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = updated;
          return copy;
        }
        return [...prev, updated];
      });

      setStatusMessage({
        type: 'success',
        text: `Attendance record updated to ${nextStatus.toUpperCase()}.`,
      });
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err.message || 'Failed to update record' });
    }
  };

  // Export CSV Handler
  const handleDownloadCsv = (sessionId?: string, courseId?: string) => {
    const params = new URLSearchParams();
    if (sessionId) params.set('session_id', sessionId);
    if (courseId && courseId !== 'all') params.set('course_id', courseId);

    const exportUrl = `/api/export-attendance?${params.toString()}`;
    window.location.href = exportUrl;
  };

  // Compute Overview Statistics
  const activeSessionsCount = sessions.filter((s) => s.status === 'active').length;
  const totalCompletedSessions = sessions.filter((s) => s.status === 'ended').length;
  const totalVerifiedScans = attendanceRecords.filter(
    (r) => r.status === 'present' || r.status === 'manual_override'
  ).length;

  if (loading) {
    return <GatePassLoader label="SYNCHRONIZING LECTURE REGISTERS..." sublabel="Loading courses, active broadcast sessions, and attendance ledger" />;
  }

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {statusMessage && (
        <div
          className={`p-4 rounded-2xl flex items-center justify-between shadow-lg text-xs font-mono animate-in slide-in-from-top-3 ${
            statusMessage.type === 'success'
              ? 'bg-[#1F7A5C] text-white'
              : 'bg-[#B3402A] text-white'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : (
              <AlertCircle className="w-4 h-4" />
            )}
            <span>{statusMessage.text}</span>
          </div>
          <button onClick={() => setStatusMessage(null)} className="text-white hover:opacity-80">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Stats Header */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-mono mb-2">
            <span>ACTIVE LECTURE SESSIONS</span>
            <Radio className="w-4 h-4 text-[#1F7A5C] animate-pulse" />
          </div>
          <div className="font-display font-black text-4xl text-[#1C2333] leading-none">
            {activeSessionsCount}
          </div>
          <p className="text-[11px] text-slate-500 font-mono mt-1">Live rotating QR codes</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-mono mb-2">
            <span>TOTAL VERIFIED SCANS</span>
            <Award className="w-4 h-4 text-[#1F7A5C]" />
          </div>
          <div className="font-display font-black text-4xl text-[#1F7A5C] leading-none">
            {totalVerifiedScans}
          </div>
          <p className="text-[11px] text-slate-500 font-mono mt-1">Cryptographically authenticated</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-mono mb-2">
            <span>COURSES MANAGED</span>
            <BookOpen className="w-4 h-4 text-[#1C2333]" />
          </div>
          <div className="font-display font-black text-4xl text-[#1C2333] leading-none">
            {courses.length}
          </div>
          <p className="text-[11px] text-slate-500 font-mono mt-1">Active class rosters</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-mono mb-2">
            <span>CONCLUDED LECTURES</span>
            <Clock className="w-4 h-4 text-[#1C2333]" />
          </div>
          <div className="font-display font-black text-4xl text-[#1C2333] leading-none">
            {totalCompletedSessions}
          </div>
          <p className="text-[11px] text-slate-500 font-mono mt-1">Ready for CSV export</p>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-300 pb-3">
        <button
          onClick={() => setActiveSubTab('overview')}
          className={`min-h-[44px] px-4 py-2 rounded-2xl text-xs font-mono font-bold uppercase transition-all ${
            activeSubTab === 'overview'
              ? 'bg-[#1C2333] text-white shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          Session Console & Quick Launch
        </button>

        <button
          onClick={() => setActiveSubTab('courses')}
          className={`min-h-[44px] px-4 py-2 rounded-2xl text-xs font-mono font-bold uppercase transition-all ${
            activeSubTab === 'courses'
              ? 'bg-[#1C2333] text-white shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          Courses & Student Rosters
        </button>

        <button
          onClick={() => setActiveSubTab('records')}
          className={`min-h-[44px] px-4 py-2 rounded-2xl text-xs font-mono font-bold uppercase transition-all ${
            activeSubTab === 'records'
              ? 'bg-[#1C2333] text-white shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          Attendance Logs & CSV Export
        </button>
      </div>

      {/* TAB 1: OVERVIEW & ACTIVE SESSIONS */}
      {activeSubTab === 'overview' && (
        <div className="space-y-6">
          {/* Active Live Broadcasts Panel */}
          {activeSessionsCount > 0 && (
            <div className="bg-[#161B26] border-2 border-[#E8A33D] rounded-3xl p-5 sm:p-6 text-white space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-[#E8A33D]/20 text-[#E8A33D] flex items-center justify-center animate-pulse">
                    <Ticket className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display font-black text-2xl uppercase">
                      ACTIVE GATE PASS BROADCASTS
                    </h3>
                    <p className="text-xs text-slate-400 font-mono">
                      Students in auditoriums can currently scan these live codes
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {sessions
                  .filter((s) => s.status === 'active')
                  .map((session) => (
                    <div
                      key={session.id}
                      className="bg-[#0F131C] border border-slate-700 rounded-2xl p-4.5 flex flex-col justify-between space-y-4"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="font-display font-bold text-lg text-white uppercase">
                            {session.course_code}
                          </span>
                          <span className="stamp-badge stamp-present text-[10px]">BROADCASTING</span>
                        </div>
                        <h4 className="text-sm font-semibold text-slate-200 mt-1">{session.course_name}</h4>
                        <div className="text-xs font-mono text-slate-400 mt-2 space-y-1">
                          <div>Started: {new Date(session.started_at).toLocaleTimeString()}</div>
                          <div>
                            Geofence:{' '}
                            <span className={session.geofence_enabled ? 'text-[#E8A33D]' : 'text-slate-500'}>
                              {session.geofence_enabled
                                ? `Active (${session.geofence_radius_meters}m)`
                                : 'Disabled'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() => {
                          const course = courses.find((c) => c.id === session.course_id);
                          onLaunchLiveSession(session, course);
                        }}
                        className="min-h-[44px] w-full py-2.5 rounded-xl bg-[#E8A33D] hover:bg-[#d8932d] text-[#161B26] font-mono font-bold text-xs uppercase flex items-center justify-center gap-2 shadow-md transition-all"
                      >
                        <Eye className="w-4 h-4" />
                        Open Auditorium Projector Screen
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* Quick Launch Section */}
          <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-5 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <h3 className="font-display font-black text-2xl text-[#1C2333] uppercase">
                  LAUNCH NEW ATTENDANCE SESSION
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  Generate rotating HMAC cryptographic tokens for classroom projection
                </p>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => setIsCreateCourseOpen(true)}
                  id="header-create-course-btn"
                  className="min-h-[44px] px-4 py-2 rounded-2xl bg-[#F1F4F6] hover:bg-slate-200 text-[#1C2333] font-mono font-bold text-xs uppercase flex items-center gap-1.5 transition-colors border border-slate-300"
                >
                  <Plus className="w-4 h-4" />
                  New Course
                </button>

                <button
                  onClick={() => {
                    if (courses.length > 0) {
                      setSessionCourseId(courses[0].id);
                      acquireCurrentLocation();
                      setIsStartSessionOpen(true);
                    } else {
                      setIsCreateCourseOpen(true);
                    }
                  }}
                  id="header-start-session-btn"
                  className="min-h-[44px] px-5 py-2 rounded-2xl bg-[#1C2333] hover:bg-[#2A3449] text-white font-mono font-bold text-xs uppercase flex items-center gap-2 shadow-md transition-all"
                >
                  <Play className="w-4 h-4 text-[#E8A33D] fill-current" />
                  Start Session
                </button>
              </div>
            </div>

            {/* Course Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {courses.map((course) => {
                const courseSessions = sessions.filter((s) => s.course_id === course.id);
                return (
                  <div
                    key={course.id}
                    className="bg-[#F1F4F6] border border-slate-300 rounded-2xl p-4.5 flex flex-col justify-between space-y-4 hover:border-slate-400 transition-colors"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-display font-bold text-xl text-[#1C2333] uppercase">
                          {course.code}
                        </span>
                        <span className="text-[10px] font-mono font-bold bg-white px-2 py-0.5 rounded border border-slate-200 text-slate-600">
                          {courseSessions.length} SESSIONS
                        </span>
                      </div>
                      <h4 className="text-sm font-semibold text-[#1C2333] mt-1">{course.name}</h4>
                      <p className="text-xs text-slate-500 font-mono mt-1 line-clamp-2">
                        {course.description || 'No description provided.'}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-slate-300">
                      <button
                        onClick={() => {
                          setSelectedCourse(course);
                          setActiveSubTab('courses');
                        }}
                        className="min-h-[40px] flex-1 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-xs font-mono font-bold text-[#1C2333] transition-colors"
                      >
                        Manage Roster
                      </button>

                      <button
                        onClick={() => {
                          setSessionCourseId(course.id);
                          acquireCurrentLocation();
                          setIsStartSessionOpen(true);
                        }}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#1C2333] hover:bg-[#2A3449] text-white text-xs font-mono font-bold flex items-center gap-1 shadow-sm"
                        title="Start Attendance Session"
                      >
                        <Play className="w-3.5 h-3.5 text-[#E8A33D] fill-current" />
                        Launch
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: COURSES & STUDENT ROSTERS */}
      {activeSubTab === 'courses' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Courses Selector */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-white border border-slate-200 rounded-3xl p-5 space-y-4 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-black text-xl text-[#1C2333] uppercase">YOUR COURSES</h3>
                <button
                  onClick={() => setIsCreateCourseOpen(true)}
                  id="create-new-course-btn"
                  className="min-h-[36px] px-2.5 py-1 rounded-xl bg-[#1C2333] text-white hover:bg-[#2A3449] text-xs font-mono font-bold flex items-center gap-1 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5 text-[#E8A33D]" />
                  <span>New Course</span>
                </button>
              </div>

              <div className="space-y-2">
                {courses.length === 0 ? (
                  <div className="p-6 text-center text-slate-500 text-xs font-mono">
                    No courses created yet. Click "+ New Course" to get started.
                  </div>
                ) : (
                  courses.map((course) => (
                    <button
                      key={course.id}
                      onClick={() => setSelectedCourse(course)}
                      className={`w-full p-3.5 rounded-2xl border text-left transition-all ${
                        selectedCourse?.id === course.id
                          ? 'bg-[#1C2333] text-white border-[#1C2333] shadow-sm'
                          : 'bg-[#F1F4F6] text-[#1C2333] border-slate-300 hover:bg-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`font-display font-bold text-lg ${
                            selectedCourse?.id === course.id ? 'text-[#E8A33D]' : 'text-[#1C2333]'
                          }`}
                        >
                          {course.code}
                        </span>
                        <span
                          className={`text-[10px] font-mono ${
                            selectedCourse?.id === course.id ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          {sessions.filter((s) => s.course_id === course.id).length} sessions
                        </span>
                      </div>
                      <h4 className="text-xs font-semibold mt-1 truncate">{course.name}</h4>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Right: Selected Course Roster & Student Management */}
          <div className="lg:col-span-8 space-y-4">
            {selectedCourse ? (
              <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-5 shadow-sm">
                {/* Course Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-display font-black text-2xl text-[#1C2333] uppercase">
                        {selectedCourse.code}
                      </span>
                      <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#F1F4F6] text-[#1C2333] font-mono font-bold border border-slate-300">
                        {courseEnrollments.length} Enrolled
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-slate-800 mt-1">{selectedCourse.name}</h3>
                    <p className="text-xs text-slate-500 font-mono mt-0.5">
                      {selectedCourse.description || 'No description provided.'}
                    </p>
                  </div>

                  {/* Actions for Course */}
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => setIsEnrollModalOpen(true)}
                      id="enroll-student-btn"
                      className="min-h-[44px] px-3.5 py-2 rounded-2xl bg-[#F1F4F6] hover:bg-slate-200 border border-slate-300 text-xs font-mono font-bold text-[#1C2333] flex items-center gap-1.5 transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                      Add Student
                    </button>

                    <button
                      onClick={() => {
                        setCsvParsedStudents([]);
                        setCsvError(null);
                        setCsvFileName('');
                        setIsCsvModalOpen(true);
                      }}
                      id="bulk-csv-import-btn"
                      className="min-h-[44px] px-3.5 py-2 rounded-2xl bg-[#F1F4F6] hover:bg-slate-200 border border-slate-300 text-xs font-mono font-bold text-[#1C2333] flex items-center gap-1.5 transition-colors"
                    >
                      <Upload className="w-4 h-4" />
                      Bulk CSV Import
                    </button>

                    <button
                      onClick={() => {
                        setSessionCourseId(selectedCourse.id);
                        acquireCurrentLocation();
                        setIsStartSessionOpen(true);
                      }}
                      className="min-h-[44px] px-4 py-2 rounded-2xl bg-[#1C2333] hover:bg-[#2A3449] text-white text-xs font-mono font-bold uppercase flex items-center gap-1.5 shadow-md transition-all"
                    >
                      <Play className="w-3.5 h-3.5 text-[#E8A33D] fill-current" />
                      Start Session
                    </button>
                  </div>
                </div>

                {/* Enrolled Students: Desktop Table (>768px) with Hairline Dividers */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-mono text-slate-500">
                    <span className="font-bold text-[#1C2333] uppercase">COURSE ROSTER</span>
                    <span>Total: {courseEnrollments.length} students</span>
                  </div>

                  <div className="hidden md:block overflow-hidden rounded-2xl border border-slate-200">
                    <table className="w-full text-left text-xs text-[#1C2333]">
                      <thead className="bg-[#F1F4F6] text-slate-600 uppercase text-[10px] font-mono tracking-wider border-b border-slate-300">
                        <tr>
                          <th className="px-4 py-3">#</th>
                          <th className="px-4 py-3">Student ID</th>
                          <th className="px-4 py-3">Full Name</th>
                          <th className="px-4 py-3">Email Address</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 font-medium">
                        {courseEnrollments.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-4 py-8 text-center text-slate-500 font-mono">
                              No students enrolled in this course yet. Use "Add Student" or "Bulk CSV Import".
                            </td>
                          </tr>
                        ) : (
                          courseEnrollments.map((enr, idx) => (
                            <tr key={enr.id} className="hover:bg-slate-50 transition-colors">
                              <td className="px-4 py-3 text-slate-400 font-mono">{idx + 1}</td>
                              <td className="px-4 py-3 font-mono font-bold text-[#1F7A5C]">
                                {enr.student_id_number || 'STU-UNASSIGNED'}
                              </td>
                              <td className="px-4 py-3 text-[#1C2333] font-semibold">{enr.student_name}</td>
                              <td className="px-4 py-3 text-slate-600 font-mono">{enr.student_email}</td>
                              <td className="px-4 py-3 text-right">
                                <button
                                  onClick={() => handleRemoveStudent(enr.student_id)}
                                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-slate-400 hover:text-[#B3402A] p-1 rounded-lg transition-colors"
                                  title="Remove from roster"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Stacked Card View (<768px) - No Horizontal Scrolling */}
                  <div className="md:hidden space-y-3">
                    {courseEnrollments.length === 0 ? (
                      <div className="p-6 text-center text-slate-500 text-xs font-mono bg-[#F1F4F6] rounded-2xl">
                        No students enrolled yet. Tap Add Student or Bulk CSV Import.
                      </div>
                    ) : (
                      courseEnrollments.map((enr, idx) => (
                        <div
                          key={enr.id}
                          className="bg-[#F1F4F6] border border-slate-300 rounded-2xl p-4 space-y-2 flex items-center justify-between"
                        >
                          <div className="space-y-1">
                            <div className="font-semibold text-sm text-[#1C2333]">{enr.student_name}</div>
                            <div className="text-xs font-mono text-slate-600 flex items-center gap-2">
                              <span className="font-bold text-[#1F7A5C]">
                                {enr.student_id_number || 'STU-UNASSIGNED'}
                              </span>
                              <span>•</span>
                              <span>{enr.student_email}</span>
                            </div>
                          </div>
                          <button
                            onClick={() => handleRemoveStudent(enr.student_id)}
                            className="min-h-[44px] min-w-[44px] p-2 text-slate-400 hover:text-[#B3402A] flex items-center justify-center"
                            title="Remove student"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center text-slate-500 font-mono">
                Select or create a course to view roster.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: RECORDS, LOGS & CSV EXPORT */}
      {activeSubTab === 'records' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-6 shadow-sm">
            {/* Header & Filter Controls */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <h3 className="font-display font-black text-2xl text-[#1C2333] uppercase">
                  ATTENDANCE LEDGER & CSV EXPORTS
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  Inspect verified student records or download raw ledger data
                </p>
              </div>

              <div className="flex items-center gap-3">
                <select
                  value={recordsFilterCourse}
                  onChange={(e) => setRecordsFilterCourse(e.target.value)}
                  className="min-h-[44px] px-3.5 py-2 rounded-2xl bg-[#F1F4F6] border border-slate-300 text-xs font-mono font-bold text-[#1C2333] focus:outline-none"
                >
                  <option value="all">ALL COURSES</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} - {c.name}
                    </option>
                  ))}
                </select>

                <button
                  onClick={() => handleDownloadCsv(undefined, recordsFilterCourse)}
                  id="export-full-csv-btn"
                  className="min-h-[44px] px-4 py-2 rounded-2xl bg-[#1C2333] hover:bg-[#2A3449] text-white font-mono font-bold text-xs uppercase flex items-center gap-2 shadow-md transition-all"
                >
                  <Download className="w-4 h-4 text-[#E8A33D]" />
                  Download Full CSV
                </button>
              </div>
            </div>

            {/* Sessions Breakdown List */}
            <div className="space-y-4">
              <h4 className="text-xs font-mono font-bold text-slate-500 uppercase tracking-wider">
                SESSIONS & ATTENDANCE RATES
              </h4>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {sessions
                  .filter((s) => recordsFilterCourse === 'all' || s.course_id === recordsFilterCourse)
                  .map((session) => {
                    const sessionRecords = attendanceRecords.filter((r) => r.session_id === session.id);
                    const presentCount = sessionRecords.filter(
                      (r) => r.status === 'present' || r.status === 'manual_override'
                    ).length;

                    return (
                      <div
                        key={session.id}
                        className="bg-[#F1F4F6] border border-slate-300 rounded-2xl p-4.5 space-y-3"
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <span className="font-display font-bold text-lg text-[#1C2333] uppercase">
                              {session.course_code}
                            </span>
                            <h5 className="text-xs font-semibold text-slate-800">{session.course_name}</h5>
                            <span className="text-[11px] text-slate-500 font-mono">
                              {new Date(session.started_at).toLocaleDateString()} at{' '}
                              {new Date(session.started_at).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>

                          {session.status === 'active' ? (
                            <span className="stamp-badge stamp-present text-[9px]">ACTIVE</span>
                          ) : (
                            <span className="stamp-badge stamp-late text-[9px]">CONCLUDED</span>
                          )}
                        </div>

                        <div className="flex items-center justify-between text-xs font-mono pt-2 border-t border-slate-300">
                          <div>
                            <span className="text-slate-500">ATTENDEES: </span>
                            <span className="font-bold text-[#1C2333]">{presentCount} RECORDED</span>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => setSelectedSessionForDetail(session)}
                              className="min-h-[36px] text-xs font-mono font-bold px-3 py-1 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-[#1C2333] transition-colors"
                            >
                              Inspect Log
                            </button>

                            <button
                              onClick={() => handleDownloadCsv(session.id)}
                              className="min-h-[36px] min-w-[36px] p-1.5 rounded-xl bg-white border border-slate-300 text-[#1C2333] hover:text-[#1F7A5C] transition-colors flex items-center justify-center"
                              title="Export session CSV"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Inspect Modal / Detailed Logs for Selected Session */}
            {selectedSessionForDetail && (
              <div className="bg-[#F1F4F6] border-2 border-slate-300 rounded-3xl p-5 sm:p-6 space-y-4 animate-in fade-in">
                <div className="flex items-center justify-between pb-3 border-b border-slate-300">
                  <div>
                    <h4 className="font-display font-black text-2xl text-[#1C2333] uppercase">
                      DETAILED SESSION LOG: {selectedSessionForDetail.course_code}
                    </h4>
                    <p className="text-xs font-mono text-slate-500">
                      Started: {new Date(selectedSessionForDetail.started_at).toLocaleString()}
                    </p>
                  </div>

                  <button
                    onClick={() => setSelectedSessionForDetail(null)}
                    className="min-h-[44px] px-3 text-xs font-mono font-bold text-slate-500 hover:text-[#1C2333]"
                  >
                    CLOSE LOG
                  </button>
                </div>

                {/* Detailed Session Table (>768px) with Hairline Dividers */}
                <div className="hidden md:block overflow-hidden rounded-2xl border border-slate-300 bg-white">
                  <table className="w-full text-left text-xs text-[#1C2333]">
                    <thead className="bg-[#F1F4F6] text-slate-600 uppercase text-[10px] font-mono tracking-wider border-b border-slate-300">
                      <tr>
                        <th className="px-4 py-2.5">Student ID</th>
                        <th className="px-4 py-2.5">Name</th>
                        <th className="px-4 py-2.5">Stamp Status</th>
                        <th className="px-4 py-2.5">Time Checked</th>
                        <th className="px-4 py-2.5">Method</th>
                        <th className="px-4 py-2.5 text-right">Manual Override</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 font-medium font-mono">
                      {attendanceRecords
                        .filter((r) => r.session_id === selectedSessionForDetail.id)
                        .map((rec) => (
                          <tr key={rec.id} className="hover:bg-slate-50 transition-colors">
                            <td className="px-4 py-2.5 font-bold text-[#1F7A5C]">
                              {rec.student_id_number || 'STU-ID'}
                            </td>
                            <td className="px-4 py-2.5 text-[#1C2333] font-sans font-semibold">
                              {rec.student_name}
                            </td>
                            <td className="px-4 py-2.5">
                              {rec.status === 'present' || rec.status === 'manual_override' ? (
                                <span className="stamp-badge stamp-present text-[9px]">PRESENT</span>
                              ) : (
                                <span className="stamp-badge stamp-absent text-[9px]">ABSENT</span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-slate-600">
                              {new Date(rec.marked_at).toLocaleTimeString()}
                            </td>
                            <td className="px-4 py-2.5 text-slate-600 text-[11px]">
                              {rec.verification_method}
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <button
                                onClick={() =>
                                  handleManualOverride(
                                    selectedSessionForDetail.id,
                                    rec.student_id,
                                    rec.status
                                  )
                                }
                                className="min-h-[32px] text-[10px] font-bold uppercase px-2.5 py-1 rounded-lg bg-[#F1F4F6] hover:bg-slate-200 border border-slate-300 text-[#1C2333] transition-colors"
                              >
                                Stamp {rec.status === 'present' ? 'Absent' : 'Present'}
                              </button>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Stacked Card View (<768px) */}
                <div className="md:hidden space-y-2.5">
                  {attendanceRecords
                    .filter((r) => r.session_id === selectedSessionForDetail.id)
                    .map((rec) => (
                      <div
                        key={rec.id}
                        className="bg-white border border-slate-300 rounded-2xl p-3.5 space-y-2 text-xs font-mono"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-sans font-bold text-sm text-[#1C2333]">{rec.student_name}</span>
                          {rec.status === 'present' || rec.status === 'manual_override' ? (
                            <span className="stamp-badge stamp-present text-[9px]">PRESENT</span>
                          ) : (
                            <span className="stamp-badge stamp-absent text-[9px]">ABSENT</span>
                          )}
                        </div>
                        <div className="flex items-center justify-between text-slate-600">
                          <span>{rec.student_id_number || 'STU-ID'}</span>
                          <span>{new Date(rec.marked_at).toLocaleTimeString()}</span>
                        </div>
                        <div className="pt-2 border-t border-slate-200 flex justify-end">
                          <button
                            onClick={() =>
                              handleManualOverride(
                                selectedSessionForDetail.id,
                                rec.student_id,
                                rec.status
                              )
                            }
                            className="min-h-[36px] text-[10px] font-bold uppercase px-3 py-1 rounded-lg bg-[#F1F4F6] border border-slate-300 text-[#1C2333]"
                          >
                            Stamp {rec.status === 'present' ? 'Absent' : 'Present'}
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL 1: Create Course */}
      {isCreateCourseOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-white border border-slate-300 rounded-3xl p-6 text-[#1C2333] space-y-4 shadow-2xl">
            <h3 className="font-display font-black text-2xl uppercase">CREATE NEW COURSE</h3>
            <form onSubmit={handleCreateCourse} className="space-y-3.5 font-mono text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  COURSE CODE <span className="text-[#1F7A5C]">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. CS 401"
                  value={newCourseCode}
                  onChange={(e) => setNewCourseCode(e.target.value)}
                  className="min-h-[44px] w-full px-3 py-2 rounded-xl bg-[#F1F4F6] border border-slate-300 text-[#1C2333] focus:outline-none focus:border-[#1C2333]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  COURSE TITLE <span className="text-[#1F7A5C]">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Distributed Systems & Cloud Computing"
                  value={newCourseName}
                  onChange={(e) => setNewCourseName(e.target.value)}
                  className="min-h-[44px] w-full px-3 py-2 rounded-xl bg-[#F1F4F6] border border-slate-300 text-[#1C2333] focus:outline-none focus:border-[#1C2333]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  DESCRIPTION / SYLLABUS NOTE
                </label>
                <textarea
                  rows={2}
                  placeholder="Optional brief description"
                  value={newCourseDesc}
                  onChange={(e) => setNewCourseDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F1F4F6] border border-slate-300 text-[#1C2333] focus:outline-none focus:border-[#1C2333]"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateCourseOpen(false)}
                  className="min-h-[44px] flex-1 py-2 rounded-xl bg-[#F1F4F6] text-xs font-bold text-slate-700"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 py-2 rounded-xl bg-[#1C2333] hover:bg-[#2A3449] text-white font-bold text-xs uppercase"
                >
                  CREATE COURSE
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Start Attendance Session with Geofencing Settings */}
      {isStartSessionOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-white border border-slate-300 rounded-3xl p-6 text-[#1C2333] space-y-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#E8A33D]/20 text-[#E8A33D] flex items-center justify-center">
                <Radio className="w-5 h-5 animate-pulse text-[#161B26]" />
              </div>
              <div>
                <h3 className="font-display font-black text-2xl uppercase">START SESSION</h3>
                <p className="text-xs text-slate-500 font-mono">Launch real-time rotating QR verification</p>
              </div>
            </div>

            <form onSubmit={handleStartSession} className="space-y-4 font-mono text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">SELECT COURSE</label>
                <select
                  value={sessionCourseId}
                  onChange={(e) => setSessionCourseId(e.target.value)}
                  className="min-h-[44px] w-full px-3 py-2 rounded-xl bg-[#F1F4F6] border border-slate-300 text-[#1C2333] font-bold"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} - {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Geofencing Switch */}
              <div className="bg-[#F1F4F6] border border-slate-300 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-[#1C2333]">
                    <MapPin className="w-4 h-4 text-[#1F7A5C]" />
                    <span>CLASSROOM GPS GEOFENCE</span>
                  </div>
                  <input
                    type="checkbox"
                    id="enable-geofence-checkbox"
                    checked={geofenceEnabled}
                    onChange={(e) => {
                      setGeofenceEnabled(e.target.checked);
                      if (e.target.checked) acquireCurrentLocation();
                    }}
                    className="w-4 h-4 accent-[#1F7A5C]"
                  />
                </div>

                {geofenceEnabled && (
                  <div className="space-y-2.5 pt-2 border-t border-slate-300 animate-in fade-in">
                    <div className="flex justify-between text-slate-600">
                      <span>Proximity Radius:</span>
                      <span className="font-bold text-[#1C2333]">{geofenceRadius} meters</span>
                    </div>
                    <input
                      type="range"
                      min="50"
                      max="500"
                      step="25"
                      value={geofenceRadius}
                      onChange={(e) => setGeofenceRadius(Number(e.target.value))}
                      className="w-full accent-[#1F7A5C]"
                    />
                    <div className="text-[11px] text-slate-500">
                      {gpsAcquiring ? (
                        <span className="text-[#E8A33D]">Acquiring classroom coordinates...</span>
                      ) : currentGps ? (
                        <span className="text-[#1F7A5C]">
                          Locked GPS: {currentGps.lat.toFixed(5)}, {currentGps.lng.toFixed(5)}
                        </span>
                      ) : (
                        <span className="text-[#B3402A]">Location permission needed for geofence</span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsStartSessionOpen(false)}
                  className="min-h-[44px] flex-1 py-2.5 rounded-xl bg-[#F1F4F6] font-bold text-slate-700"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 py-2.5 rounded-xl bg-[#1C2333] hover:bg-[#2A3449] text-white font-bold uppercase flex items-center justify-center gap-1.5 shadow-md"
                >
                  <Play className="w-3.5 h-3.5 text-[#E8A33D] fill-current" />
                  START & PROJECT
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Add Single Student */}
      {isEnrollModalOpen && selectedCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-white border border-slate-300 rounded-3xl p-6 text-[#1C2333] space-y-4 shadow-2xl">
            <h3 className="font-display font-black text-2xl uppercase">
              ADD STUDENT TO {selectedCourse.code}
            </h3>
            <form onSubmit={handleEnrollSingleStudent} className="space-y-3.5 font-mono text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  STUDENT FULL NAME <span className="text-[#1F7A5C]">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Alex Chen"
                  value={singleStudentName}
                  onChange={(e) => setSingleStudentName(e.target.value)}
                  className="min-h-[44px] w-full px-3 py-2 rounded-xl bg-[#F1F4F6] border border-slate-300 text-[#1C2333] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  EMAIL ADDRESS <span className="text-[#1F7A5C]">*</span>
                </label>
                <input
                  type="email"
                  required
                  placeholder="e.g. alex.chen@student.university.edu"
                  value={singleStudentEmail}
                  onChange={(e) => setSingleStudentEmail(e.target.value)}
                  className="min-h-[44px] w-full px-3 py-2 rounded-xl bg-[#F1F4F6] border border-slate-300 text-[#1C2333] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  STUDENT ID NUMBER (OPTIONAL)
                </label>
                <input
                  type="text"
                  placeholder="e.g. STU-94821"
                  value={singleStudentId}
                  onChange={(e) => setSingleStudentId(e.target.value)}
                  className="min-h-[44px] w-full px-3 py-2 rounded-xl bg-[#F1F4F6] border border-slate-300 text-[#1C2333] focus:outline-none"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEnrollModalOpen(false)}
                  className="min-h-[44px] flex-1 py-2 rounded-xl bg-[#F1F4F6] font-bold text-slate-700"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 py-2 rounded-xl bg-[#1C2333] hover:bg-[#2A3449] text-white font-bold uppercase"
                >
                  ENROLL STUDENT
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: CSV Bulk Import */}
      {isCsvModalOpen && selectedCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-lg bg-white border border-slate-300 rounded-3xl p-6 text-[#1C2333] space-y-4 shadow-2xl">
            <h3 className="font-display font-black text-2xl uppercase">
              BULK CSV IMPORT • {selectedCourse.code}
            </h3>

            <div className="space-y-3 font-mono text-xs">
              <p className="text-slate-600 leading-relaxed">
                Upload a CSV containing column headers: <code>name</code>, <code>email</code>,{' '}
                <code>student_id_number</code>.
              </p>

              <div className="border-2 border-dashed border-slate-300 rounded-2xl p-6 text-center hover:border-slate-400 bg-[#F1F4F6] transition-colors">
                <input
                  type="file"
                  id="csv-file-upload-input"
                  accept=".csv,text/csv"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleCsvFile(f);
                  }}
                  className="hidden"
                />
                <label
                  htmlFor="csv-file-upload-input"
                  className="cursor-pointer flex flex-col items-center justify-center space-y-2"
                >
                  <Upload className="w-8 h-8 text-slate-500" />
                  <span className="font-bold text-[#1C2333]">Click to select .CSV file</span>
                  <span className="text-[11px] text-slate-500">
                    {csvFileName || 'Supports RFC 4180 format'}
                  </span>
                </label>
              </div>

              {csvError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-[#B3402A] text-xs">
                  {csvError}
                </div>
              )}

              {csvParsedStudents.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-[#1F7A5C]">
                    <span>Parsed {csvParsedStudents.length} Students from CSV</span>
                  </div>
                  <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-300 p-2 bg-white space-y-1">
                    {csvParsedStudents.map((s, idx) => (
                      <div key={idx} className="flex justify-between text-[11px] text-slate-600">
                        <span className="font-bold text-[#1C2333]">{s.name}</span>
                        <span>{s.email}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCsvModalOpen(false)}
                  className="min-h-[44px] flex-1 py-2 rounded-xl bg-[#F1F4F6] font-bold text-slate-700"
                >
                  CANCEL
                </button>
                <button
                  type="button"
                  disabled={csvParsedStudents.length === 0}
                  onClick={handleSubmitCsvEnrollment}
                  className="min-h-[44px] flex-1 py-2 rounded-xl bg-[#1C2333] hover:bg-[#2A3449] disabled:opacity-50 text-white font-bold uppercase shadow"
                >
                  IMPORT {csvParsedStudents.length} STUDENTS
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
