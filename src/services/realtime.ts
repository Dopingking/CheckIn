import { useState, useEffect, useRef, useCallback } from 'react';
import { AttendanceRecord, Session } from '../types.js';
import { dbService } from './db.js';

export interface LiveAttendanceState {
  records: AttendanceRecord[];
  session: Session | null;
  presentCount: number;
  totalEnrolled: number;
  percentage: number;
  isConnected: boolean;
  lastUpdated: Date;
  refresh: () => Promise<void>;
}

/**
 * Hook providing real-time live attendance subscription using Server-Sent Events (SSE)
 * with robust polling fallback and automatic cleanup on unmount.
 */
export function useAttendanceSubscription(sessionId: string | null): LiveAttendanceState {
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [presentCount, setPresentCount] = useState<number>(0);
  const [totalEnrolled, setTotalEnrolled] = useState<number>(0);
  const [percentage, setPercentage] = useState<number>(0);
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const eventSourceRef = useRef<EventSource | null>(null);

  const fetchSnapshot = useCallback(async () => {
    if (!sessionId) return;
    try {
      const [currentSession, currentRecords] = await Promise.all([
        dbService.getSession(sessionId),
        dbService.getAttendanceRecords({ session_id: sessionId }),
      ]);

      const enrollments = await dbService.getEnrollments(currentSession.course_id);
      const present = currentRecords.filter(
        (r) => r.status === 'present' || r.status === 'manual_override'
      ).length;
      const total = enrollments.length;

      setSession(currentSession);
      setRecords(currentRecords);
      setPresentCount(present);
      setTotalEnrolled(total);
      setPercentage(total > 0 ? Math.round((present / total) * 100) : 0);
      setLastUpdated(new Date());
    } catch (err) {
      console.warn('Manual fetch snapshot error:', err);
    }
  }, [sessionId]);

  useEffect(() => {
    if (!sessionId) {
      setRecords([]);
      setSession(null);
      setPresentCount(0);
      setTotalEnrolled(0);
      setPercentage(0);
      setIsConnected(false);
      return;
    }

    // Initial fetch
    fetchSnapshot();

    // Setup SSE connection
    const sseUrl = `/api/realtime/sessions/${sessionId}/attendance`;
    let eventSource: EventSource | null = null;
    let fallbackInterval: any = null;

    try {
      eventSource = new EventSource(sseUrl);
      eventSourceRef.current = eventSource;

      eventSource.onopen = () => {
        setIsConnected(true);
      };

      eventSource.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          setLastUpdated(new Date());

          if (payload.type === 'snapshot') {
            if (payload.records) setRecords(payload.records);
            if (payload.session) setSession(payload.session);
            if (payload.stats) {
              setPresentCount(payload.stats.present_count);
              setTotalEnrolled(payload.stats.total_enrolled);
              setPercentage(payload.stats.percentage);
            }
          } else if (payload.type === 'attendance_marked' && payload.record) {
            setRecords((prev) => {
              const existingIdx = prev.findIndex((r) => r.id === payload.record.id || r.student_id === payload.record.student_id);
              if (existingIdx >= 0) {
                const next = [...prev];
                next[existingIdx] = payload.record;
                return next;
              }
              return [payload.record, ...prev];
            });
            if (payload.stats) {
              setPresentCount(payload.stats.present_count);
              setTotalEnrolled(payload.stats.total_enrolled);
              setPercentage(payload.stats.percentage);
            }
          } else if (payload.type === 'session_ended') {
            if (payload.session) setSession(payload.session);
            fetchSnapshot();
          }
        } catch (err) {
          console.error('Failed to parse realtime SSE message:', err);
        }
      };

      eventSource.onerror = () => {
        setIsConnected(false);
        // Fallback polling every 3 seconds if SSE fails or disconnects
        if (!fallbackInterval) {
          fallbackInterval = setInterval(fetchSnapshot, 3000);
        }
      };
    } catch (e) {
      console.warn('SSE not supported or failed to initialize, using polling fallback:', e);
      fallbackInterval = setInterval(fetchSnapshot, 3000);
    }

    return () => {
      if (eventSource) {
        eventSource.close();
      }
      if (fallbackInterval) {
        clearInterval(fallbackInterval);
      }
      setIsConnected(false);
    };
  }, [sessionId, fetchSnapshot]);

  return {
    records,
    session,
    presentCount,
    totalEnrolled,
    percentage,
    isConnected,
    lastUpdated,
    refresh: fetchSnapshot,
  };
}
