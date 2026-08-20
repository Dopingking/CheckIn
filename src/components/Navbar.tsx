import React from 'react';
import { Profile } from '../types.js';
import { QrCode, ShieldCheck, LogOut, GraduationCap, School, Ticket } from 'lucide-react';

interface NavbarProps {
  user: Profile | null;
  activeRole: 'lecturer' | 'student';
  currentTab: string;
  onTabChange: (tab: string) => void;
  onSignOut: () => void;
  onOpenAuth: () => void;
  onOpenDocs: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  user,
  activeRole,
  currentTab,
  onTabChange,
  onSignOut,
  onOpenAuth,
  onOpenDocs,
}) => {
  return (
    <header className="sticky top-0 z-40 bg-[#161B26] border-b border-slate-800 text-white shadow-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand */}
        <div className="flex items-center gap-6">
          <button
            onClick={() => onTabChange('dashboard')}
            className="flex items-center gap-3 group text-left focus:outline-none"
            id="brand-home-btn"
          >
            <div className="w-10 h-10 rounded-2xl bg-[#E8A33D] text-[#161B26] flex items-center justify-center font-black shadow-md group-hover:scale-105 transition-transform">
              <Ticket className="w-5 h-5 fill-current" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display font-black text-2xl tracking-wide text-white uppercase leading-none">
                  CHECKIN
                </span>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-800 text-[#E8A33D] border border-slate-700">
                  GATE PASS
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-mono tracking-tight">
                Anti-Fraud Attendance Ledger
              </p>
            </div>
          </button>

          {/* Navigation Links */}
          {user && (
            <nav className="hidden md:flex items-center gap-1 bg-[#0F131C] p-1 rounded-2xl border border-slate-800">
              <button
                onClick={() => onTabChange('dashboard')}
                id="nav-tab-dashboard"
                className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-mono font-bold uppercase transition-all ${
                  currentTab === 'dashboard'
                    ? 'bg-[#E8A33D] text-[#161B26] shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                }`}
              >
                {user.role === 'lecturer' ? 'Console' : 'Student Hub'}
              </button>

              {user.role === 'lecturer' && (
                <>
                  <button
                    onClick={() => onTabChange('courses')}
                    id="nav-tab-courses"
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-mono font-bold uppercase transition-all ${
                      currentTab === 'courses'
                        ? 'bg-[#E8A33D] text-[#161B26] shadow-sm'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                    }`}
                  >
                    Courses & Rosters
                  </button>
                  <button
                    onClick={() => onTabChange('records')}
                    id="nav-tab-records"
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-mono font-bold uppercase transition-all ${
                      currentTab === 'records'
                        ? 'bg-[#E8A33D] text-[#161B26] shadow-sm'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                    }`}
                  >
                    Ledger & CSV
                  </button>
                </>
              )}

              {user.role === 'student' && (
                <>
                  <button
                    onClick={() => onTabChange('scanner')}
                    id="nav-tab-scanner"
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-mono font-bold uppercase transition-all flex items-center gap-1.5 ${
                      currentTab === 'scanner'
                        ? 'bg-[#E8A33D] text-[#161B26] shadow-sm'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                    }`}
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    Scan Pass
                  </button>
                  <button
                    onClick={() => onTabChange('history')}
                    id="nav-tab-history"
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-mono font-bold uppercase transition-all ${
                      currentTab === 'history'
                        ? 'bg-[#E8A33D] text-[#161B26] shadow-sm'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                    }`}
                  >
                    My Log
                  </button>
                </>
              )}
            </nav>
          )}
        </div>

        {/* Right side controls */}
        <div className="flex items-center gap-3">
          <button
            onClick={onOpenDocs}
            id="btn-anti-fraud-info"
            className="min-h-[44px] flex items-center gap-1.5 text-xs font-mono px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-colors"
            title="View Anti-Fraud Architecture & Defense Guide"
          >
            <ShieldCheck className="w-4 h-4 text-[#E8A33D]" />
            <span className="hidden sm:inline">Anti-Fraud Specs</span>
          </button>

          {user ? (
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2.5 pl-2 border-l border-slate-700">
                <div className="w-8 h-8 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-300">
                  {user.role === 'lecturer' ? (
                    <School className="w-4 h-4 text-[#E8A33D]" />
                  ) : (
                    <GraduationCap className="w-4 h-4 text-[#1F7A5C]" />
                  )}
                </div>
                <div className="hidden lg:block text-left">
                  <div className="text-xs font-bold text-slate-200 leading-tight">{user.full_name}</div>
                  <div className="text-[10px] font-mono text-slate-400 flex items-center gap-1">
                    <span className="capitalize">{user.role}</span>
                    {user.student_id_number && (
                      <span className="text-slate-500">({user.student_id_number})</span>
                    )}
                  </div>
                </div>
              </div>

              <button
                onClick={onSignOut}
                id="btn-signout"
                className="min-h-[44px] min-w-[44px] p-2 rounded-xl text-slate-400 hover:text-[#B3402A] hover:bg-slate-800 transition-colors flex items-center justify-center"
                title="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={onOpenAuth}
              id="btn-nav-login"
              className="min-h-[44px] px-4 py-2 text-xs font-mono font-bold rounded-xl bg-[#E8A33D] hover:bg-[#d8932d] text-[#161B26] uppercase transition-colors shadow-sm"
            >
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
