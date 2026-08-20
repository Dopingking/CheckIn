import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { markAttendance } from '../functions/markAttendance.js';
import { Profile, MarkAttendanceResponse } from '../types.js';
import { GatePassLoader } from './GatePassLoader.js';
import {
  Camera,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  MapPin,
  HelpCircle,
  Clock,
  ShieldAlert,
  WifiOff,
  SwitchCamera,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Zap
} from 'lucide-react';

interface StudentScannerProps {
  user: Profile;
  onViewHistory?: () => void;
}

export const StudentScanner: React.FC<StudentScannerProps> = ({ user, onViewHistory }) => {
  const [scannerState, setScannerState] = useState<
    'idle' | 'starting' | 'scanning' | 'processing' | 'result' | 'camera_error'
  >('idle');
  const [cameraErrorMsg, setCameraErrorMsg] = useState<string | null>(null);
  const [resultData, setResultData] = useState<MarkAttendanceResponse | null>(null);
  const [showTroubleHint, setShowTroubleHint] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [availableCameras, setAvailableCameras] = useState<Array<{ id: string; label: string }>>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string | null>(null);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [locationStatus, setLocationStatus] = useState<'prompt' | 'granted' | 'denied'>('prompt');

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const readerElementId = 'qr-reader-container';
  const troubleTimerRef = useRef<any>(null);
  const isStoppingRef = useRef<boolean>(false);

  // Request GPS location proactively for geofence-enabled sessions
  const requestLocation = useCallback(() => {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserLocation({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          });
          setLocationStatus('granted');
        },
        (err) => {
          console.warn('Geolocation denied or unavailable:', err);
          setLocationStatus('denied');
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 10000 }
      );
    }
  }, []);

  // Discover available cameras
  useEffect(() => {
    requestLocation();
    Html5Qrcode.getCameras()
      .then((cameras) => {
        if (cameras && cameras.length > 0) {
          setAvailableCameras(cameras);
          const backCam = cameras.find(
            (c) =>
              c.label.toLowerCase().includes('back') ||
              c.label.toLowerCase().includes('rear') ||
              c.label.toLowerCase().includes('environment')
          );
          if (backCam) {
            setSelectedCameraId(backCam.id);
          } else {
            setSelectedCameraId(cameras[0].id);
          }
        }
      })
      .catch((err) => {
        console.warn('Could not enumerate cameras upfront:', err);
      });
  }, [requestLocation]);

  // Safe camera stop routine
  const stopCameraSafe = useCallback(async () => {
    if (isStoppingRef.current) return;
    if (troubleTimerRef.current) {
      clearTimeout(troubleTimerRef.current);
      troubleTimerRef.current = null;
    }

    if (scannerRef.current) {
      try {
        isStoppingRef.current = true;
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        await scannerRef.current.clear();
      } catch (err) {
        console.warn('Error stopping scanner:', err);
      } finally {
        scannerRef.current = null;
        isStoppingRef.current = false;
      }
    }
  }, []);

  // Process decoded QR Token
  const handleDecodedText = useCallback(
    async (decodedText: string) => {
      await stopCameraSafe();
      setScannerState('processing');

      let currentLat = userLocation?.lat;
      let currentLng = userLocation?.lng;

      if (!currentLat && 'geolocation' in navigator) {
        try {
          const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              timeout: 2000,
              enableHighAccuracy: true,
            });
          });
          currentLat = pos.coords.latitude;
          currentLng = pos.coords.longitude;
        } catch {
          // Proceed with null GPS
        }
      }

      const response = await markAttendance({
        token: decodedText.trim(),
        student_id: user.id,
        scan_lat: currentLat || null,
        scan_lng: currentLng || null,
      });

      setResultData(response);
      setScannerState('result');
    },
    [stopCameraSafe, user.id, userLocation]
  );

  // Start Camera Scanning
  const startCamera = useCallback(async () => {
    await stopCameraSafe();
    setScannerState('starting');
    setCameraErrorMsg(null);
    setShowTroubleHint(false);

    troubleTimerRef.current = setTimeout(() => {
      setShowTroubleHint(true);
    }, 10000);

    // Yield a tick to guarantee the DOM element is ready
    await new Promise((resolve) => setTimeout(resolve, 50));

    try {
      let container = document.getElementById(readerElementId);
      if (!container) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        container = document.getElementById(readerElementId);
      }
      if (!container) {
        throw new Error('Scanner container element not found in DOM.');
      }

      const html5QrCode = new Html5Qrcode(readerElementId, {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        verbose: false,
      });
      scannerRef.current = html5QrCode;

      const config = {
        fps: 15,
        qrbox: { width: 260, height: 260 },
        aspectRatio: 1.0,
      };

      const cameraConstraint = selectedCameraId
        ? selectedCameraId
        : { facingMode: facingMode };

      await html5QrCode.start(
        cameraConstraint,
        config,
        (decodedText) => {
          handleDecodedText(decodedText);
        },
        () => {
          // Searching frame
        }
      );

      setScannerState('scanning');
    } catch (err: any) {
      console.error('Camera initialization failed:', err);
      let friendlyMessage = 'Unable to access your device camera.';

      const errString = String(err).toLowerCase();
      if (errString.includes('notallowederror') || errString.includes('permission denied')) {
        friendlyMessage =
          'Camera permission was denied. Tap the lock/settings icon in your browser URL bar and set Camera to Allow.';
      } else if (errString.includes('notfounderror') || errString.includes('devices not found')) {
        friendlyMessage =
          'No camera device found. If on a desktop, connect a camera or open this app on your mobile phone.';
      } else if (errString.includes('notsupportederror') || !window.isSecureContext) {
        friendlyMessage =
          'Camera access requires a secure HTTPS connection. Please ensure you are viewing over HTTPS.';
      }

      setCameraErrorMsg(friendlyMessage);
      setScannerState('camera_error');
      if (troubleTimerRef.current) clearTimeout(troubleTimerRef.current);
    }
  }, [facingMode, handleDecodedText, selectedCameraId, stopCameraSafe]);

  useEffect(() => {
    return () => {
      stopCameraSafe();
    };
  }, [stopCameraSafe]);

  const toggleFacingMode = async () => {
    const nextMode = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextMode);
    setSelectedCameraId(null);
    if (scannerState === 'scanning') {
      await stopCameraSafe();
      setTimeout(startCamera, 300);
    }
  };

  const handleScanAgain = async () => {
    setResultData(null);
    await startCamera();
  };

  return (
    <div className="w-full max-w-xl mx-auto space-y-5">
      {/* Header Info */}
      <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#1C2333] text-white flex items-center justify-center flex-shrink-0">
              <Camera className="w-5 h-5 text-[#E8A33D]" />
            </div>
            <div>
              <h2 className="font-display font-black text-2xl text-[#1C2333] tracking-tight uppercase leading-none">
                ATTENDANCE SCANNER
              </h2>
              <p className="text-xs text-slate-500 font-medium mt-1">
                Aim at the live rotating QR on the projection screen
              </p>
            </div>
          </div>

          {locationStatus === 'granted' && (
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-[#1F7A5C] text-xs font-mono font-semibold border border-emerald-200">
              <MapPin className="w-3.5 h-3.5" />
              GPS READY
            </div>
          )}
        </div>
      </div>

      {/* Main Scanner Container */}
      <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm p-4 sm:p-6">
        {/* State: IDLE */}
        {scannerState === 'idle' && (
          <div className="py-10 px-4 text-center space-y-5">
            <div className="w-20 h-20 mx-auto rounded-3xl bg-[#F1F4F6] border-2 border-slate-300 flex items-center justify-center text-[#1C2333]">
              <Camera className="w-10 h-10 text-[#1C2333]" />
            </div>

            <div className="max-w-md mx-auto space-y-1.5">
              <h3 className="font-display font-black text-3xl text-[#1C2333] uppercase">
                AUTHENTICATE CHECK-IN
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Tokens rotate every 8 seconds with HMAC cryptographic signatures. Position your phone camera
                towards the lecture screen.
              </p>
            </div>

            <button
              onClick={startCamera}
              id="start-camera-scan-btn"
              className="min-h-[48px] inline-flex items-center justify-center gap-2.5 px-8 py-3 rounded-2xl bg-[#1C2333] hover:bg-[#2A3449] text-white font-mono font-bold text-xs uppercase tracking-wider transition-all shadow-md active:scale-98"
            >
              <Camera className="w-4 h-4 text-[#E8A33D]" />
              LAUNCH CAMERA SCANNER
            </button>
          </div>
        )}

        {/* State: STARTING / SCANNING (Container always kept in DOM) */}
        <div
          className={`space-y-4 ${
            scannerState === 'starting' || scannerState === 'scanning' ? 'block' : 'hidden'
          }`}
        >
          <div className="relative rounded-2xl overflow-hidden bg-[#161B26] aspect-square max-w-sm mx-auto border-2 border-slate-700 shadow-inner">
            <div id={readerElementId} className="w-full h-full object-cover"></div>

            {/* Viewfinder Target Overlays */}
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <div className="w-60 h-60 border-2 border-[#E8A33D]/90 rounded-2xl relative">
                <div className="absolute -top-1 -left-1 w-5 h-5 border-t-4 border-l-4 border-[#E8A33D] rounded-tl"></div>
                <div className="absolute -top-1 -right-1 w-5 h-5 border-t-4 border-r-4 border-[#E8A33D] rounded-tr"></div>
                <div className="absolute -bottom-1 -left-1 w-5 h-5 border-b-4 border-l-4 border-[#E8A33D] rounded-bl"></div>
                <div className="absolute -bottom-1 -right-1 w-5 h-5 border-b-4 border-r-4 border-[#E8A33D] rounded-br"></div>

                <div className="w-full h-0.5 bg-[#E8A33D] shadow-[0_0_8px_#E8A33D] animate-bounce absolute top-1/2 -translate-y-1/2"></div>
              </div>
            </div>

            {/* Camera Switch button */}
            <div className="absolute top-3 right-3 flex items-center gap-2">
              <button
                type="button"
                onClick={toggleFacingMode}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#161B26]/85 hover:bg-slate-800 text-white backdrop-blur-md border border-slate-700 shadow-md text-xs font-mono flex items-center gap-1.5"
                title="Switch Camera (Front/Rear)"
              >
                <SwitchCamera className="w-4 h-4 text-[#E8A33D]" />
                <span className="text-[10px] uppercase">{facingMode}</span>
              </button>
            </div>

            {/* Status pill */}
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-full bg-[#161B26]/90 backdrop-blur-md border border-slate-700 text-white text-[11px] font-mono font-semibold flex items-center gap-2 shadow-lg">
              <div className="w-2 h-2 rounded-full bg-[#E8A33D] animate-ping"></div>
              {scannerState === 'starting' ? 'INITIALIZING LENS...' : 'SCANNING FOR QR...'}
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center justify-between text-xs font-mono max-w-sm mx-auto px-2">
            <button
              type="button"
              onClick={stopCameraSafe}
              className="min-h-[44px] py-2 text-slate-500 hover:text-[#B3402A] transition-colors"
            >
              STOP CAMERA
            </button>

            <div className="text-slate-500 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#E8A33D]" />
              <span>ROTATING TOKENS</span>
            </div>
          </div>

          {/* 10-Second Troubleshooting Prompt */}
          {showTroubleHint && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 max-w-sm mx-auto text-xs text-amber-900 space-y-1.5">
              <div className="flex items-center gap-2 font-bold font-mono text-[#E8A33D]">
                <HelpCircle className="w-4 h-4" />
                SCANNING TIP
              </div>
              <p className="text-[11px] text-amber-800 leading-normal">
                • Avoid glare from room lights on the projection screen.
                <br />
                • Move within 2–3 meters and steady your device.
                <br />• If blurred, tap the camera flip button above.
              </p>
            </div>
          )}
        </div>

        {/* State: PROCESSING */}
        {scannerState === 'processing' && (
          <div className="py-10">
            <GatePassLoader
              label="AUTHENTICATING GATE PASS"
              sublabel="Verifying cryptographic HMAC signature, anti-replay window & roster enrollment..."
              size="lg"
            />
          </div>
        )}

        {/* State: CAMERA ERROR */}
        {scannerState === 'camera_error' && (
          <div className="py-8 px-4 text-center space-y-5 max-w-md mx-auto">
            <div className="w-16 h-16 mx-auto rounded-3xl bg-rose-50 border border-rose-200 flex items-center justify-center text-[#B3402A]">
              <AlertTriangle className="w-8 h-8" />
            </div>

            <div className="space-y-1.5">
              <h3 className="font-display font-black text-2xl text-[#1C2333] uppercase">
                CAMERA ACCESS REQUIRED
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                {cameraErrorMsg || 'Please grant camera access in your browser to scan the attendance QR.'}
              </p>
            </div>

            <div className="bg-[#F1F4F6] rounded-2xl p-4 text-left border border-slate-200 text-xs space-y-2 text-slate-700">
              <div className="font-bold text-[#1C2333] font-mono">HOW TO ENABLE:</div>
              <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-600 font-mono">
                <li>Tap the lock/permission icon 🔒 in the URL address bar</li>
                <li>Set <strong>Camera</strong> to <strong>Allow</strong></li>
                <li>Return here and tap Try Again below</li>
              </ol>
            </div>

            <button
              onClick={startCamera}
              className="min-h-[44px] w-full py-3 rounded-2xl bg-[#1C2333] hover:bg-[#2A3449] text-white font-mono font-bold text-xs uppercase flex items-center justify-center gap-2 transition-all shadow-md"
            >
              <RefreshCw className="w-4 h-4 text-[#E8A33D]" />
              TRY AGAIN / REQUEST PERMISSION
            </button>
          </div>
        )}

        {/* State: RESULT FEEDBACK */}
        {scannerState === 'result' && resultData && (
          <div className="py-4 px-2 sm:px-4 space-y-6">
            {/* 1. SUCCESS */}
            {resultData.status === 'success' && (
              <div className="space-y-6 text-center animate-in zoom-in-95 duration-150">
                <div className="space-y-3">
                  <div className="stamp-badge stamp-present text-sm py-1 px-4 text-base">
                    PRESENT • VERIFIED
                  </div>
                  <h3 className="font-display font-black text-3xl sm:text-4xl text-[#1C2333] tracking-tight uppercase">
                    ATTENDANCE RECORDED!
                  </h3>
                  <p className="text-xs text-slate-600 max-w-sm mx-auto">{resultData.message}</p>
                </div>

                {/* Ledger Ticket Breakdown */}
                <div className="bg-[#F1F4F6] border border-slate-300 rounded-2xl p-4 text-left text-xs font-mono space-y-2 max-w-sm mx-auto">
                  <div className="flex justify-between py-1 border-b border-slate-300">
                    <span className="text-slate-500">STUDENT:</span>
                    <span className="font-bold text-[#1C2333]">{user.full_name}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-300">
                    <span className="text-slate-500">STUDENT ID:</span>
                    <span className="font-bold text-[#1F7A5C]">
                      {user.student_id_number || 'STU-VERIFIED'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-300">
                    <span className="text-slate-500">COURSE:</span>
                    <span className="font-bold text-[#1C2333]">
                      {resultData.course?.code || 'ENROLLED'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-500">TIMESTAMP:</span>
                    <span className="font-medium text-slate-700">
                      {new Date().toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 max-w-sm mx-auto">
                  {onViewHistory && (
                    <button
                      onClick={onViewHistory}
                      className="min-h-[44px] flex-1 py-2.5 px-4 rounded-2xl bg-white hover:bg-slate-50 border border-slate-300 text-xs font-mono font-bold text-[#1C2333] transition-all flex items-center justify-center gap-1.5"
                    >
                      VIEW MY LOGS
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    onClick={handleScanAgain}
                    className="min-h-[44px] flex-1 py-2.5 px-4 rounded-2xl bg-[#1C2333] hover:bg-[#2A3449] text-white text-xs font-mono font-bold uppercase transition-all shadow-md"
                  >
                    SCAN ANOTHER
                  </button>
                </div>
              </div>
            )}

            {/* 2. EXPIRED CODE */}
            {resultData.status === 'expired_code' && (
              <div className="space-y-5 text-center">
                <div className="stamp-badge stamp-absent text-sm py-1 px-4">
                  EXPIRED TOKEN
                </div>
                <div className="space-y-1">
                  <h3 className="font-display font-black text-3xl text-[#1C2333] uppercase">
                    CODE EXPIRED
                  </h3>
                  <p className="text-xs text-slate-600 max-w-md mx-auto">{resultData.message}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-left text-xs text-amber-900 max-w-sm mx-auto font-mono">
                  <p className="text-[11px] leading-normal">
                    💡 <strong>Anti-Fraud Protection:</strong> QR codes rotate every ~8 seconds to prevent
                    forwarded screenshots. Aim at the current live QR on screen.
                  </p>
                </div>
                <button
                  onClick={handleScanAgain}
                  className="min-h-[44px] w-full max-w-sm mx-auto py-3 rounded-2xl bg-[#1C2333] hover:bg-[#2A3449] text-white font-mono font-bold text-xs uppercase flex items-center justify-center gap-2 transition-all shadow"
                >
                  <RefreshCw className="w-4 h-4 text-[#E8A33D]" />
                  SCAN FRESH CODE
                </button>
              </div>
            )}

            {/* 3. ALREADY MARKED */}
            {resultData.status === 'already_marked' && (
              <div className="space-y-5 text-center">
                <div className="stamp-badge stamp-present text-sm py-1 px-4">
                  RECORDED
                </div>
                <div className="space-y-1">
                  <h3 className="font-display font-black text-3xl text-[#1C2333] uppercase">
                    ALREADY CHECKED IN
                  </h3>
                  <p className="text-xs text-slate-600 max-w-md mx-auto">{resultData.message}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200 text-left text-xs text-sky-900 max-w-sm mx-auto font-mono">
                  <p className="text-[11px]">
                    Your presence is already locked into the attendance ledger for this session.
                  </p>
                </div>
                <button
                  onClick={handleScanAgain}
                  className="min-h-[44px] w-full max-w-sm mx-auto py-3 rounded-2xl bg-[#1C2333] hover:bg-[#2A3449] text-white font-mono font-bold text-xs uppercase"
                >
                  BACK TO SCANNER
                </button>
              </div>
            )}

            {/* 4. NOT ENROLLED */}
            {resultData.status === 'not_enrolled' && (
              <div className="space-y-5 text-center">
                <div className="stamp-badge stamp-absent text-sm py-1 px-4">
                  UNREGISTERED
                </div>
                <div className="space-y-1">
                  <h3 className="font-display font-black text-3xl text-[#1C2333] uppercase">
                    NOT ON COURSE ROSTER
                  </h3>
                  <p className="text-xs text-slate-600 max-w-md mx-auto">{resultData.message}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-left text-xs text-rose-900 max-w-sm mx-auto font-mono">
                  <p className="text-[11px]">
                    Only students registered in the course roster can check in. Ask your lecturer to add
                    student ID ({user.student_id_number || user.email}) to this course.
                  </p>
                </div>
                <button
                  onClick={handleScanAgain}
                  className="min-h-[44px] w-full max-w-sm mx-auto py-3 rounded-2xl bg-white hover:bg-slate-100 border border-slate-300 text-[#1C2333] font-mono font-bold text-xs uppercase"
                >
                  DISMISS
                </button>
              </div>
            )}

            {/* 5. GEOFENCE FAILED */}
            {resultData.status === 'geofence_failed' && (
              <div className="space-y-5 text-center">
                <div className="stamp-badge stamp-late text-sm py-1 px-4">
                  LOCATION REQUIRED
                </div>
                <div className="space-y-1">
                  <h3 className="font-display font-black text-3xl text-[#1C2333] uppercase">
                    CLASSROOM PROXIMITY FAILED
                  </h3>
                  <p className="text-xs text-slate-600 max-w-md mx-auto">{resultData.message}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-left text-xs text-amber-900 max-w-sm mx-auto font-mono">
                  <p className="text-[11px]">
                    The lecturer enabled physical classroom proximity verification. Enable GPS and scan while
                    inside the classroom.
                  </p>
                </div>
                <button
                  onClick={async () => {
                    requestLocation();
                    await handleScanAgain();
                  }}
                  className="min-h-[44px] w-full max-w-sm mx-auto py-3 rounded-2xl bg-[#1C2333] hover:bg-[#2A3449] text-white font-mono font-bold text-xs uppercase flex items-center justify-center gap-2"
                >
                  <RefreshCw className="w-4 h-4 text-[#E8A33D]" />
                  ENABLE LOCATION & RETRY
                </button>
              </div>
            )}

            {/* 6. OTHER ERRORS */}
            {(resultData.status === 'network_error' ||
              resultData.status === 'server_error' ||
              resultData.status === 'invalid_signature' ||
              resultData.status === 'session_ended') && (
              <div className="space-y-5 text-center">
                <div className="stamp-badge stamp-absent text-sm py-1 px-4">
                  {resultData.status === 'session_ended' ? 'SESSION CLOSED' : 'VERIFICATION ERROR'}
                </div>
                <div className="space-y-1">
                  <h3 className="font-display font-black text-3xl text-[#1C2333] uppercase">
                    {resultData.status === 'session_ended' ? 'SESSION CONCLUDED' : 'SCAN FAILED'}
                  </h3>
                  <p className="text-xs text-slate-600 max-w-md mx-auto">{resultData.message}</p>
                </div>
                <button
                  onClick={handleScanAgain}
                  className="min-h-[44px] w-full max-w-sm mx-auto py-3 rounded-2xl bg-[#1C2333] hover:bg-[#2A3449] text-white font-mono font-bold text-xs uppercase flex items-center justify-center gap-2"
                >
                  <RefreshCw className="w-4 h-4 text-[#E8A33D]" />
                  TRY AGAIN
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Security Info Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 text-xs text-slate-600 flex items-start gap-3 shadow-sm">
        <ShieldCheck className="w-4 h-4 text-[#1F7A5C] flex-shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <p className="font-bold text-[#1C2333] font-mono text-[11px]">HMAC-SHA256 ANTI-FRAUD VERIFICATION</p>
          <p className="text-[11px] text-slate-500 leading-relaxed font-sans">
            Every scan is validated against a secret session salt on the backend. No personal telemetry or
            camera feeds are stored.
          </p>
        </div>
      </div>
    </div>
  );
};
