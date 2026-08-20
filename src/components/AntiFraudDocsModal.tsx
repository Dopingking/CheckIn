import React from 'react';
import { ShieldCheck, Lock, RefreshCw, Database, MapPin, Layers, X, Ticket } from 'lucide-react';

interface AntiFraudDocsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AntiFraudDocsModal: React.FC<AntiFraudDocsModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in overflow-y-auto">
      <div className="relative w-full max-w-3xl bg-white border border-slate-300 rounded-3xl shadow-2xl p-6 sm:p-8 text-[#1C2333] max-h-[90vh] overflow-y-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#E8A33D] text-[#161B26] flex items-center justify-center font-black shadow-md flex-shrink-0">
              <Ticket className="w-5 h-5 fill-current" />
            </div>
            <div>
              <h2 className="font-display font-black text-2xl sm:text-3xl text-[#1C2333] tracking-tight uppercase leading-none">
                ANTI-FRAUD ARCHITECTURE & DEFENSE NOTES
              </h2>
              <p className="text-xs text-slate-500 font-mono mt-0.5">
                Academic Capstone System Specification • Project "CheckIn"
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] p-2 rounded-xl text-slate-400 hover:text-[#1C2333] transition-colors flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Pillar 1: Rotating HMAC-SHA256 Signed Tokens */}
        <div className="bg-[#F1F4F6] border border-slate-300 rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-[#1F7A5C] font-mono font-bold text-xs uppercase">
            <RefreshCw className="w-4 h-4" />
            <span>1. Rotating Tokens Defeat Screenshot-and-Forward Attacks</span>
          </div>
          <p className="text-xs text-slate-700 leading-relaxed font-sans">
            In static QR systems, a physically present student takes a photo of the QR code and sends it via WhatsApp
            or Telegram to absent peers. <strong>CheckIn</strong> completely eliminates this vector by issuing fresh,
            server-signed tokens every <strong>8–10 seconds</strong> with a strict time-to-live (TTL). Any screenshotted code
            transmitted off-site expires before it can be scanned and verified.
          </p>
        </div>

        {/* Pillar 2: Server-Side HMAC Cryptographic Verification */}
        <div className="bg-[#F1F4F6] border border-slate-300 rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-[#161B26] font-mono font-bold text-xs uppercase">
            <Lock className="w-4 h-4 text-[#E8A33D]" />
            <span>2. Server-Side HMAC Cryptographic Verification</span>
          </div>
          <p className="text-xs text-slate-700 leading-relaxed font-sans">
            The payload <code className="bg-white px-1 py-0.5 rounded border border-slate-200 font-mono text-[11px]">`session_id:issued_at:expires_at:nonce`</code> is signed
            server-side using an HMAC-SHA256 secret stored strictly in the backend environment. Client devices cannot forge
            valid tokens, modify timestamps, or manufacture spoofed sessions. Validation uses constant-time byte
            comparisons (<code className="bg-white px-1 py-0.5 rounded border border-slate-200 font-mono text-[11px]">crypto.timingSafeEqual</code>) to prevent timing attacks.
          </p>
        </div>

        {/* Pillar 3: Database-Level Duplicate & Enrollment Protection */}
        <div className="bg-[#F1F4F6] border border-slate-300 rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-[#1F7A5C] font-mono font-bold text-xs uppercase">
            <Database className="w-4 h-4" />
            <span>3. Database-Level Duplicate Prevention Blocks API Replay</span>
          </div>
          <p className="text-xs text-slate-700 leading-relaxed font-sans">
            Even if an attacker captures network traffic or spams the <code className="bg-white px-1 py-0.5 rounded border border-slate-200 font-mono text-[11px]">/api/attendance/mark</code> endpoint,
            the backend enforces multi-layer atomic constraints: checking active session status, formal course roster enrollment,
            and an existing record index. Once a student is marked, subsequent attempts return an <code className="bg-white px-1 py-0.5 rounded border border-slate-200 font-mono text-[11px]">already_marked</code> notice
            and do not duplicate or alter records.
          </p>
        </div>

        {/* Pillar 4: Optional Geofencing Proximity */}
        <div className="bg-[#F1F4F6] border border-slate-300 rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-[#161B26] font-mono font-bold text-xs uppercase">
            <MapPin className="w-4 h-4 text-[#1F7A5C]" />
            <span>4. Geofencing as a Configurable Second Factor (Trade-Off Analysis)</span>
          </div>
          <p className="text-xs text-slate-700 leading-relaxed font-sans">
            Lecturers can optionally activate GPS proximity verification (default: <strong>OFF</strong>). When enabled,
            the student’s client captures device coordinates and the server calculates the Haversine spherical distance
            against the classroom anchor. In your academic defense, note the trade-off: GPS provides location assurance
            but can suffer from indoor multipath reflection and battery/privacy constraints, making it best suited as an optional toggle.
          </p>
        </div>

        {/* Pillar 5: Portability Architecture */}
        <div className="bg-[#F1F4F6] border border-slate-300 rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-[#161B26] font-mono font-bold text-xs uppercase">
            <Layers className="w-4 h-4 text-[#E8A33D]" />
            <span>5. Zero Platform Lock-in (Portability Requirement)</span>
          </div>
          <p className="text-xs text-slate-700 leading-relaxed font-sans">
            All platform-specific code is strictly isolated into 5 dedicated service/function files:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono">
            <div className="p-2 rounded-xl bg-white border border-slate-300 text-slate-800 font-bold">
              <code>/src/services/auth.ts</code> (Auth operations)
            </div>
            <div className="p-2 rounded-xl bg-white border border-slate-300 text-slate-800 font-bold">
              <code>/src/services/db.ts</code> (Data client & CRUD)
            </div>
            <div className="p-2 rounded-xl bg-white border border-slate-300 text-slate-800 font-bold">
              <code>/src/functions/generateSessionToken.ts</code>
            </div>
            <div className="p-2 rounded-xl bg-white border border-slate-300 text-slate-800 font-bold">
              <code>/src/functions/markAttendance.ts</code>
            </div>
            <div className="sm:col-span-2 p-2 rounded-xl bg-white border border-slate-300 text-slate-800 font-bold">
              <code>/src/services/realtime.ts</code> (Live attendance stream)
            </div>
          </div>
        </div>

        <div className="pt-2 text-right">
          <button
            onClick={onClose}
            className="min-h-[44px] px-6 py-2.5 rounded-2xl bg-[#1C2333] hover:bg-[#2A3449] text-white font-mono font-bold text-xs uppercase transition-colors shadow-md"
          >
            Close Documentation
          </button>
        </div>
      </div>
    </div>
  );
};
