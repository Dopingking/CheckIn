import React, { useState, useEffect, useCallback } from 'react';
import { dbService } from '../services/db.js';
import { Course, Session, AttendanceRecord, Profile } from '../types.js';
import { GatePassLoader } from './GatePassLoader.js';
import {
  QrCode,
  CheckCircle2,
  BookOpen,
  Calendar,
  Sparkles,
  MapPin,
  ShieldCheck,
  ArrowRight,
  Radio,
  Clock,
  Ticket
} from 'lucide-react';

interface StudentDashboardProps {
  user: Profile;
  onOpenScanner: () => void;
}

export const StudentDashboard: React.FC<StudentDashboardProps> = ({ user, onOpenScanner }) => {
  const [courses, setCourses] = useState<Course[]>([]);
  const [activeSessions, setActiveSessions] = useState<Session[]>([]);
  const [myAttendance, setMyAttendance] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const fetchStudentData = useCallback(async () => {
    setLoading(true);
    try {
      const [allCourses, allSessions, allAttendance] = await Promise.all([
        dbService.getCourses({ student_id: user.id }),
        dbService.getSessions(),
        dbService.getAttendanceRecords({ student_id: user.id }),
      ]);

      setCourses(allCourses);
      const enrolledCourseIds = new Set(allCourses.map((c) => c.id));
      const relevantActive = allSessions.filter(
        (s) => s.status === 'active' && enrolledCourseIds.has(s.course_id)
      );
      setActiveSessions(relevantActive);
      setMyAttendance(allAttendance);
    } catch (err) {
      console.warn('Failed to load student hub data:', err);
    } finally {
      setLoading(false);
    }
  }, [user.id]);

  useEffect(() => {
    fetchStudentData();
  }, [fetchStudentData]);

  const presentCount = myAttendance.filter(
    (r) => r.status === 'present' || r.status === 'manual_override'
  ).length;
  const totalRecords = myAttendance.length;
  const overallRate = totalRecords > 0 ? Math.round((presentCount / totalRecords) * 100) : 100;

  if (loading) {
    return <GatePassLoader label="SYNCHRONIZING STUDENT LEDGER..." sublabel="Fetching enrolled course registers and attendance logs" />;
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Active Lecture Alert Banner */}
      {activeSessions.length > 0 && (
        <div className="bg-[#161B26] border-2 border-[#E8A33D] rounded-3xl p-5 sm:p-6 shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-in fade-in text-white">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#E8A33D]/20 text-[#E8A33D] flex items-center justify-center border border-[#E8A33D]/40 animate-pulse flex-shrink-0">
              <Radio className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#E8A33D] text-[#161B26] uppercase">
                  ATTENDANCE OPEN
                </span>
                <span className="text-xs text-slate-400 font-mono">Live Lecture Broadcasting</span>
              </div>
              <h3 className="font-display font-black text-2xl sm:text-3xl text-white mt-1 uppercase">
                {activeSessions[0].course_code} • {activeSessions[0].course_name}
              </h3>
            </div>
          </div>

          <button
            onClick={onOpenScanner}
            id="student-banner-scan-btn"
            className="min-h-[48px] w-full sm:w-auto px-6 py-3 rounded-2xl bg-[#E8A33D] hover:bg-[#d8932d] text-[#161B26] font-mono font-bold text-xs uppercase shadow-lg shadow-[#E8A33D]/25 flex items-center justify-center gap-2 transition-all active:scale-98"
          >
            <QrCode className="w-4 h-4" />
            Scan Gate Pass Now
          </button>
        </div>
      )}

      {/* Student Overview Header Card */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <h2 className="font-display font-black text-3xl text-[#1C2333] tracking-tight uppercase leading-none">
                {user.full_name}
              </h2>
              <span className="px-2.5 py-0.5 rounded-lg bg-[#F1F4F6] text-[#1C2333] text-xs font-mono font-bold border border-slate-300">
                {user.student_id_number || 'STU-STUDENT'}
              </span>
            </div>
            <p className="text-xs text-slate-500 font-mono">{user.email}</p>
          </div>

          <button
            onClick={onOpenScanner}
            id="student-header-scan-btn"
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-[#1C2333] hover:bg-[#2A3449] text-white font-mono font-bold text-xs uppercase transition-all shadow-md active:scale-98"
          >
            <QrCode className="w-4 h-4 text-[#E8A33D]" />
            Open Camera Scanner
          </button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-mono mb-2">
            <span>ATTENDANCE RATE</span>
            <CheckCircle2 className="w-4 h-4 text-[#1F7A5C]" />
          </div>
          <div className="font-display font-black text-4xl sm:text-5xl text-[#1C2333] leading-none">
            {overallRate}%
          </div>
          <p className="text-[11px] text-slate-500 font-mono mt-1">
            {presentCount} of {totalRecords} recorded sessions
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-mono mb-2">
            <span>ENROLLED ROSTERS</span>
            <BookOpen className="w-4 h-4 text-[#1C2333]" />
          </div>
          <div className="font-display font-black text-4xl sm:text-5xl text-[#1C2333] leading-none">
            {courses.length}
          </div>
          <p className="text-[11px] text-slate-500 font-mono mt-1">Active class rosters</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-mono mb-2">
            <span>SECURITY PIPELINE</span>
            <ShieldCheck className="w-4 h-4 text-[#1F7A5C]" />
          </div>
          <div className="font-display font-black text-2xl sm:text-3xl text-[#1F7A5C] mt-1 uppercase">
            HMAC VERIFIED
          </div>
          <p className="text-[11px] text-slate-500 font-mono mt-1">Anti-replay signatures active</p>
        </div>
      </div>

      {/* Enrolled Courses Grid */}
      <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-4 shadow-sm">
        <h3 className="font-display font-black text-2xl text-[#1C2333] uppercase">
          YOUR ENROLLED COURSES
        </h3>

        {courses.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-xs font-mono">
            You are not currently enrolled in any courses. Ask your lecturer to add your Student ID (
            <code className="text-[#1F7A5C] font-bold">{user.student_id_number || user.email}</code>) to their
            class roster.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {courses.map((c) => {
              const courseRecords = myAttendance.filter((r) => r.course_id === c.id);
              const coursePresent = courseRecords.filter(
                (r) => r.status === 'present' || r.status === 'manual_override'
              ).length;
              const coursePct =
                courseRecords.length > 0
                  ? Math.round((coursePresent / courseRecords.length) * 100)
                  : 100;

              return (
                <div
                  key={c.id}
                  className="bg-[#F1F4F6] border border-slate-300 rounded-2xl p-4.5 space-y-2.5 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display font-bold text-lg text-[#1C2333] uppercase">
                      {c.code}
                    </span>
                    <span className="font-mono text-xs font-bold text-[#1F7A5C] bg-white px-2 py-0.5 rounded border border-slate-200">
                      {coursePct}% ATTENDANCE
                    </span>
                  </div>
                  <h4 className="text-sm font-semibold text-[#1C2333]">{c.name}</h4>
                  <p className="text-xs text-slate-600 font-mono">
                    {c.description || 'Lecturer: ' + c.lecturer_name}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Personal Attendance History Table / Cards */}
      <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <h3 className="font-display font-black text-2xl text-[#1C2333] uppercase">
            ATTENDANCE LEDGER LOG
          </h3>
          <span className="text-xs font-mono text-slate-500">
            {myAttendance.length} Entries Recorded
          </span>
        </div>

        {/* Desktop Table (>768px) with Hairline Dividers */}
        <div className="hidden md:block overflow-hidden rounded-2xl border border-slate-200">
          <table className="w-full text-left text-xs text-[#1C2333]">
            <thead className="bg-[#F1F4F6] text-slate-600 uppercase text-[10px] font-mono tracking-wider border-b border-slate-300">
              <tr>
                <th className="px-4 py-3">Course</th>
                <th className="px-4 py-3">Date & Time</th>
                <th className="px-4 py-3">Stamp Status</th>
                <th className="px-4 py-3">Verification Method</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-medium">
              {myAttendance.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-500 font-mono">
                    No attendance records yet. Scan an active session QR code to record your first check-in.
                  </td>
                </tr>
              ) : (
                myAttendance.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3 font-mono font-bold text-[#1C2333]">
                      {rec.course_id.replace('crs_', '').toUpperCase()}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600">
                      {new Date(rec.marked_at).toLocaleDateString()} at{' '}
                      {new Date(rec.marked_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="px-4 py-3">
                      {rec.status === 'present' || rec.status === 'manual_override' ? (
                        <span className="stamp-badge stamp-present text-[10px]">PRESENT</span>
                      ) : rec.status === 'late' ? (
                        <span className="stamp-badge stamp-late text-[10px]">LATE</span>
                      ) : (
                        <span className="stamp-badge stamp-absent text-[10px]">ABSENT</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                      {rec.verification_method}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Stacked Card View (<768px) - No Horizontal Scroll */}
        <div className="md:hidden space-y-3">
          {myAttendance.length === 0 ? (
            <div className="p-6 text-center text-slate-500 text-xs font-mono bg-[#F1F4F6] rounded-2xl">
              No attendance records yet. Scan an active session QR code to check in.
            </div>
          ) : (
            myAttendance.map((rec) => (
              <div
                key={rec.id}
                className="bg-[#F1F4F6] border border-slate-300 rounded-2xl p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-sm text-[#1C2333]">
                    {rec.course_id.replace('crs_', '').toUpperCase()}
                  </span>
                  {rec.status === 'present' || rec.status === 'manual_override' ? (
                    <span className="stamp-badge stamp-present text-[10px]">PRESENT</span>
                  ) : rec.status === 'late' ? (
                    <span className="stamp-badge stamp-late text-[10px]">LATE</span>
                  ) : (
                    <span className="stamp-badge stamp-absent text-[10px]">ABSENT</span>
                  )}
                </div>
                <div className="text-xs font-mono text-slate-600 flex justify-between">
                  <span>
                    {new Date(rec.marked_at).toLocaleDateString()} •{' '}
                    {new Date(rec.marked_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  <span className="text-[10px] bg-white px-1.5 py-0.5 rounded border border-slate-200">
                    {rec.verification_method}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
