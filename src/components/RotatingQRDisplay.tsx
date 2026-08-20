import React, { useState, useEffect, useRef, useCallback } from 'react';
import QRCode from 'qrcode';
import { generateSessionToken } from '../functions/generateSessionToken.js';
import { dbService } from '../services/db.js';
import { useAttendanceSubscription } from '../services/realtime.js';
import { Session, Course } from '../types.js';
import { GatePassLoader } from './GatePassLoader.js';
import {
  Maximize2,
  Minimize2,
  Users,
  ShieldCheck,
  MapPin,
  Clock,
  CheckCircle2,
  AlertCircle,
  X,
  RefreshCw,
  PowerOff,
  Radio,
  Sparkles,
  Ticket
} from 'lucide-react';

interface RotatingQRDisplayProps {
  session: Session;
  course?: Course;
  onClose: () => void;
  onSessionEnded: () => void;
}

const ROTATION_INTERVAL_SECONDS = 8; // Refresh token every 8 seconds (window: ~10s)

export const RotatingQRDisplay: React.FC<RotatingQRDisplayProps> = ({
  session,
  course,
  onClose,
  onSessionEnded,
}) => {
  const [token, setToken] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [secondsRemaining, setSecondsRemaining] = useState<number>(ROTATION_INTERVAL_SECONDS);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isEnding, setIsEnding] = useState<boolean>(false);
  const [isSessionEnded, setIsSessionEnded] = useState<boolean>(session.status === 'ended');
  const [endingConfirmOpen, setEndingConfirmOpen] = useState<boolean>(false);
  const [tokenCount, setTokenCount] = useState<number>(0);
  const [isPulsing, setIsPulsing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Real-time live attendance subscription via isolated service
  const { records, presentCount, totalEnrolled, percentage, isConnected, refresh } =
    useAttendanceSubscription(session.id);

  const containerRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<any>(null);
  const countdownIntervalRef = useRef<any>(null);

  // Fetch a new token and generate QR
  const rotateToken = useCallback(async () => {
    if (isEnding || isSessionEnded || session.status === 'ended') {
      return;
    }

    try {
      setErrorMessage(null);
      const res = await generateSessionToken(session.id);
      setToken(res.token);
      setTokenCount((prev) => prev + 1);
      setSecondsRemaining(ROTATION_INTERVAL_SECONDS);

      // Trigger amber pulse effect on token generation
      setIsPulsing(true);
      setTimeout(() => setIsPulsing(false), 1200);

      // Generate High Resolution QR Code
      const url = await QRCode.toDataURL(res.token, {
        width: 700,
        margin: 2,
        errorCorrectionLevel: 'H',
        color: {
          dark: '#161B26', // Chalkboard dark
          light: '#FFFFFF',
        },
      });
      setQrDataUrl(url);
    } catch (err: any) {
      const msg = err?.message || '';
      if (msg.toLowerCase().includes('already ended') || msg.toLowerCase().includes('ended')) {
        setIsSessionEnded(true);
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        if (countdownIntervalRef.current) {
          clearInterval(countdownIntervalRef.current);
          countdownIntervalRef.current = null;
        }
        return;
      }
      console.warn('Could not refresh rotating token:', err);
      setErrorMessage(msg || 'Failed to refresh token from server');
    }
  }, [isEnding, isSessionEnded, session.id, session.status]);

  // Handle Token Rotation & Countdown
  useEffect(() => {
    if (session.status === 'ended' || isSessionEnded) {
      return;
    }

    rotateToken();

    countdownIntervalRef.current = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          return ROTATION_INTERVAL_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);

    timerRef.current = setInterval(() => {
      rotateToken();
    }, ROTATION_INTERVAL_SECONDS * 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
    };
  }, [isSessionEnded, rotateToken, session.status]);

  // Fullscreen toggle
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen().catch((err) => {
        console.warn('Fullscreen request failed:', err);
      });
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch((err) => console.warn(err));
      setIsFullscreen(false);
    }
  };

  // End Session Routine
  const handleEndSession = async () => {
    setIsEnding(true);
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }

    try {
      await dbService.endSession(session.id);
      setIsSessionEnded(true);
      onSessionEnded();
      onClose();
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to end session');
    } finally {
      setIsEnding(false);
      setEndingConfirmOpen(false);
    }
  };

  const courseCode = course?.code || session.course_code || 'COURSE';
  const courseTitle = course?.name || session.course_name || 'Class Lecture';

  return (
    <div
      ref={containerRef}
      className={`fixed inset-0 z-50 flex flex-col bg-[#0F131C] text-slate-100 overflow-y-auto ${
        isFullscreen ? 'p-4 sm:p-8 lg:p-10' : 'p-3 sm:p-6'
      }`}
    >
      {/* Top Header & Status Bar */}
      <div className="max-w-7xl w-full mx-auto flex items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#E8A33D]/15 text-[#E8A33D] flex items-center justify-center border border-[#E8A33D]/30 flex-shrink-0">
            <Ticket className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display font-black text-xl tracking-wide text-white uppercase">
                GATE PASS ADMIT-ONE
              </span>
              {isSessionEnded ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-rose-900/30 text-rose-300 border border-rose-700/50">
                  SESSION CONCLUDED
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#1F7A5C]/20 text-[#2dd4bf] border border-[#1F7A5C]/40">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#2dd4bf] animate-ping"></span>
                  ACTIVE BROADCAST
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 font-mono">
              SESSION #{session.id.replace('sess_', '').toUpperCase()}
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            onClick={toggleFullscreen}
            id="btn-toggle-fullscreen"
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition-colors flex items-center gap-1.5"
            title="Toggle Auditorium Projector View"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            <span className="hidden sm:inline">{isFullscreen ? 'Exit Fullscreen' : 'Projector View'}</span>
          </button>

          {!isSessionEnded && (
            <button
              onClick={() => setEndingConfirmOpen(true)}
              id="btn-end-session"
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#B3402A] hover:bg-[#c84830] text-white text-xs font-bold transition-colors shadow-sm flex items-center gap-1.5"
            >
              <PowerOff className="w-4 h-4" />
              <span className="hidden sm:inline">End Session</span>
            </button>
          )}

          <button
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors flex items-center justify-center"
            title="Minimize"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Content: The Physical Ticket Layout ("Gate Pass") */}
      <div className="max-w-7xl w-full mx-auto flex-1 flex flex-col justify-center py-4 sm:py-6 space-y-6">
        {/* The Oversized Gate Pass Ticket Container */}
        <div className="w-full bg-[#161B26] border-2 border-slate-750 rounded-3xl shadow-2xl overflow-hidden relative">
          <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[480px]">
            {/* Left Third: Ticket Stub & Live Data */}
            <div className="lg:col-span-4 p-6 sm:p-8 flex flex-col justify-between space-y-6 bg-[#161B26]">
              {/* Header Info */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-[#E8A33D] uppercase tracking-widest">
                    ADMIT ONE • TICKET STUB
                  </span>
                  <span className="font-mono text-xs text-slate-400 font-semibold">
                    {new Date(session.started_at).toLocaleDateString()}
                  </span>
                </div>

                <div>
                  <h1 className="font-display font-black text-3xl sm:text-4xl text-white tracking-tight leading-none uppercase">
                    {courseCode}
                  </h1>
                  <p className="text-sm font-medium text-slate-300 mt-1">{courseTitle}</p>
                </div>

                {/* Session Serial & Geofence pill */}
                <div className="space-y-2 pt-2 border-t border-slate-800 text-xs font-mono">
                  <div className="flex justify-between text-slate-400">
                    <span>GATE CODE:</span>
                    <span className="text-white font-bold">{session.id}</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>GEOFENCE:</span>
                    <span className={session.geofence_enabled ? 'text-[#E8A33D]' : 'text-slate-400'}>
                      {session.geofence_enabled
                        ? `LOCKED (${session.geofence_radius_meters || 150}m)`
                        : 'OFF (VISUAL ONLY)'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Tally / Attendance Counter */}
              <div className="bg-[#0F131C] border border-slate-800 rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400 font-mono">
                  <span className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#2dd4bf]" />
                    ATTENDANCE TALLY
                  </span>
                  <span className="text-[#2dd4bf] font-bold text-sm">{percentage}%</span>
                </div>
                <div className="font-display font-black text-4xl sm:text-5xl text-white leading-none">
                  {presentCount}{' '}
                  <span className="text-xl font-normal text-slate-500 font-sans">/ {totalEnrolled}</span>
                </div>
                <p className="text-[11px] text-slate-400 font-mono">Enrolled students authenticated</p>
              </div>

              {/* Live Countdown Depleting Progress Bar */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs font-mono">
                  <div className="flex items-center gap-1.5 text-[#E8A33D] font-bold">
                    <Clock className="w-3.5 h-3.5" />
                    <span>NEXT REFRESH IN:</span>
                  </div>
                  <span className="font-bold text-white text-sm bg-slate-800 px-2 py-0.5 rounded">
                    00:{secondsRemaining < 10 ? `0${secondsRemaining}` : secondsRemaining}
                  </span>
                </div>

                {/* Thin Countdown Bar */}
                <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-[#E8A33D] transition-all duration-1000 ease-linear rounded-full"
                    style={{
                      width: `${(secondsRemaining / ROTATION_INTERVAL_SECONDS) * 100}%`,
                    }}
                  ></div>
                </div>

                <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span>HMAC-SHA256 • Token #{tokenCount}</span>
                  <button
                    onClick={rotateToken}
                    className="text-[#E8A33D] hover:underline flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Force
                  </button>
                </div>
              </div>
            </div>

            {/* Middle: Dashed Perforated Tear-Line with Cutout Notches */}
            <div className="hidden lg:block lg:col-span-1 relative">
              <div className="h-full border-l-2 border-dashed border-slate-700/80 mx-auto w-0 relative flex flex-col justify-between items-center py-6">
                <div className="ticket-notch-top"></div>
                <div className="ticket-notch-bottom"></div>
                <div className="text-[10px] font-mono uppercase text-slate-600 tracking-widest transform -rotate-90 origin-center whitespace-nowrap">
                  ••• TEAR LINE •••
                </div>
              </div>
            </div>

            {/* Right Section: Oversized QR Code Barcode Zone */}
            <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col items-center justify-center bg-[#131722] relative">
              {/* QR Box with Amber Regeneration Pulse */}
              <div
                className={`p-6 sm:p-8 bg-white rounded-3xl border-4 transition-all duration-300 ${
                  isPulsing
                    ? 'border-[#E8A33D] shadow-[0_0_35px_rgba(232,163,61,0.4)] animate-qr-pulse'
                    : 'border-slate-700 shadow-2xl'
                }`}
              >
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="Rotating Gate Pass QR"
                    className="w-64 h-64 sm:w-80 sm:h-80 md:w-96 md:h-96 object-contain select-none transition-opacity duration-150"
                  />
                ) : (
                  <div className="w-64 h-64 sm:w-80 sm:h-80 md:w-96 md:h-96 flex items-center justify-center">
                    <GatePassLoader label="GENERATING TOKEN..." size="lg" />
                  </div>
                )}
              </div>

              {/* Watermark / Anti-fraud instruction under QR */}
              <div className="mt-4 text-center space-y-1">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-800/90 border border-slate-700 text-xs font-mono text-slate-300">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#2dd4bf]" />
                  <span>Screenshots forwarded to absent peers expire in ~10s</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Real-Time Live Check-in Feed Strip */}
        <div className="bg-[#161B26] border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#2dd4bf] animate-pulse"></span>
              <h3 className="font-mono text-xs font-bold text-white uppercase tracking-wider">
                LIVE CHECK-IN LOG • REAL-TIME FEED
              </h3>
            </div>
            <span className="font-mono text-xs text-slate-400">
              {records.length} of {totalEnrolled} Scanned
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 max-h-48 overflow-y-auto custom-scrollbar">
            {records.length === 0 ? (
              <div className="col-span-full py-6 text-center text-slate-500 text-xs font-mono">
                Awaiting first scan from students in auditorium...
              </div>
            ) : (
              records.map((rec) => (
                <div
                  key={rec.id}
                  className="p-2.5 rounded-xl bg-[#0F131C] border border-slate-800 flex items-center justify-between text-xs animate-in fade-in"
                >
                  <div className="space-y-0.5 truncate pr-2">
                    <div className="font-semibold text-white truncate">{rec.student_name}</div>
                    <div className="text-[10px] font-mono text-slate-400">
                      {rec.student_id_number || 'STU-ID'} •{' '}
                      {new Date(rec.marked_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </div>
                  </div>
                  <span className="stamp-badge stamp-present text-[9px]">PRESENT</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* End Session Confirmation Modal */}
      {endingConfirmOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-[#161B26] border border-slate-700 rounded-3xl p-6 text-white space-y-4 shadow-2xl">
            <div className="flex items-center gap-3 text-[#B3402A]">
              <div className="w-10 h-10 rounded-xl bg-[#B3402A]/20 flex items-center justify-center">
                <AlertCircle className="w-5 h-5" />
              </div>
              <h3 className="font-display text-2xl font-bold text-white uppercase">
                Conclude Lecture Session?
              </h3>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed font-sans">
              Ending this session permanently stops the rotating QR code. Any enrolled students who did not
              scan ({totalEnrolled - presentCount} students) will be automatically stamped as{' '}
              <span className="stamp-badge stamp-absent text-[10px] ml-1">ABSENT</span> in the final ledger.
            </p>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEndingConfirmOpen(false)}
                className="min-h-[44px] flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300"
              >
                Keep Active
              </button>
              <button
                type="button"
                onClick={handleEndSession}
                disabled={isEnding}
                className="min-h-[44px] flex-1 py-2.5 rounded-xl bg-[#B3402A] hover:bg-[#c84830] text-xs font-bold text-white shadow-lg flex items-center justify-center gap-2"
              >
                {isEnding ? 'Closing Session...' : 'Confirm & End'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
