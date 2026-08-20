import React, { useState, useEffect } from 'react';
import { Profile, Session, Course } from './types.js';
import { onAuthStateChanged, signOut, getCurrentUserSync } from './services/auth.js';
import { Navbar } from './components/Navbar.js';
import { AuthModal } from './components/AuthModal.js';
import { LecturerDashboard } from './components/LecturerDashboard.js';
import { StudentDashboard } from './components/StudentDashboard.js';
import { StudentScanner } from './components/StudentScanner.js';
import { RotatingQRDisplay } from './components/RotatingQRDisplay.js';
import { AntiFraudDocsModal } from './components/AntiFraudDocsModal.js';
import { ShieldCheck } from 'lucide-react';

export default function App() {
  const [user, setUser] = useState<Profile | null>(getCurrentUserSync());
  const [currentTab, setCurrentTab] = useState<string>('dashboard');
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [isDocsModalOpen, setIsDocsModalOpen] = useState<boolean>(false);

  // Active projection session modal
  const [liveSessionState, setLiveSessionState] = useState<{
    session: Session;
    course?: Course;
  } | null>(null);

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged((currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        // Enforce valid default tab based on user role
        if (currentUser.role === 'student' && (currentTab === 'courses' || currentTab === 'records')) {
          setCurrentTab('dashboard');
        } else if (currentUser.role === 'lecturer' && currentTab === 'scanner') {
          setCurrentTab('dashboard');
        }
      }
    });
    return () => unsubscribe();
  }, [currentTab]);

  const handleTabChange = (tab: string) => {
    if (!user) {
      setIsAuthModalOpen(true);
      return;
    }

    // Role-based route guard
    if (user.role === 'student' && (tab === 'courses' || tab === 'records')) {
      alert('Access Restricted: Only lecturers have access to course rosters and attendance ledgers.');
      return;
    }
    if (user.role === 'lecturer' && (tab === 'scanner' || tab === 'history')) {
      // Lecturers manage sessions and view records rather than scanning student passes
      setCurrentTab('dashboard');
      return;
    }

    setCurrentTab(tab);
  };

  const handleSignOut = async () => {
    await signOut();
    setUser(null);
    setCurrentTab('dashboard');
  };

  const handleLaunchLiveSession = (session: Session, course?: Course) => {
    setLiveSessionState({ session, course });
  };

  return (
    <div className="min-h-screen bg-[#F1F4F6] text-[#1C2333] flex flex-col font-sans selection:bg-[#E8A33D]/30 selection:text-[#161B26]">
      {/* Top Navigation */}
      <Navbar
        user={user}
        activeRole={user?.role || 'lecturer'}
        currentTab={currentTab}
        onTabChange={handleTabChange}
        onSignOut={handleSignOut}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onOpenDocs={() => setIsDocsModalOpen(true)}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {/* View Router */}
        {user?.role === 'lecturer' ? (
          <>
            {currentTab === 'dashboard' && (
              <LecturerDashboard
                user={user}
                onLaunchLiveSession={handleLaunchLiveSession}
                initialTab="overview"
              />
            )}
            {currentTab === 'courses' && (
              <LecturerDashboard
                user={user}
                onLaunchLiveSession={handleLaunchLiveSession}
                initialTab="courses"
              />
            )}
            {currentTab === 'records' && (
              <LecturerDashboard
                user={user}
                onLaunchLiveSession={handleLaunchLiveSession}
                initialTab="records"
              />
            )}
          </>
        ) : user?.role === 'student' ? (
          <>
            {currentTab === 'dashboard' && (
              <StudentDashboard
                user={user}
                onOpenScanner={() => setCurrentTab('scanner')}
              />
            )}
            {currentTab === 'scanner' && (
              <StudentScanner
                user={user}
                onViewHistory={() => setCurrentTab('history')}
              />
            )}
            {currentTab === 'history' && (
              <StudentDashboard
                user={user}
                onOpenScanner={() => setCurrentTab('scanner')}
              />
            )}
          </>
        ) : (
          <div className="py-8 flex items-center justify-center">
            <AuthModal
              isOpen={true}
              isEmbedded={true}
              onSuccess={(profile) => {
                setUser(profile);
                setCurrentTab('dashboard');
              }}
            />
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="mt-auto border-t border-slate-300 bg-white py-6 text-center text-xs text-slate-500 font-mono">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#1F7A5C]" />
            <span>CheckIn QR Attendance System • Academic Capstone Specification</span>
          </div>
          <div className="flex items-center gap-4 text-slate-600">
            <button
              onClick={() => setIsDocsModalOpen(true)}
              className="hover:text-[#1C2333] font-bold transition-colors"
            >
              Anti-Fraud Architecture
            </button>
            <span>•</span>
            <span>Zero-Lockin Portable Services</span>
          </div>
        </div>
      </footer>

      {/* Modals & Overlays */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onSuccess={(profile) => {
          setUser(profile);
          setCurrentTab('dashboard');
        }}
      />

      {liveSessionState && (
        <RotatingQRDisplay
          session={liveSessionState.session}
          course={liveSessionState.course}
          onClose={() => setLiveSessionState(null)}
          onSessionEnded={() => {
            setLiveSessionState(null);
            setCurrentTab('records');
          }}
        />
      )}

      <AntiFraudDocsModal
        isOpen={isDocsModalOpen}
        onClose={() => setIsDocsModalOpen(false)}
      />
    </div>
  );
}
