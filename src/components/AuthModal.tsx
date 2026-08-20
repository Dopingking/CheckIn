import React, { useState, useEffect } from 'react';
import {
  signUp,
  signIn,
  verifyEmail,
  resendVerificationEmail,
  forgotPassword,
  resetPassword,
  AuthError,
} from '../services/auth.js';
import { Profile } from '../types.js';
import { GatePassLoader } from './GatePassLoader.js';
import {
  School,
  GraduationCap,
  ArrowRight,
  AlertCircle,
  Ticket,
  X,
  Mail,
  Lock,
  CheckCircle2,
  KeyRound,
  RefreshCw,
  ArrowLeft,
  ShieldCheck,
  Eye,
  EyeOff,
} from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  onClose?: () => void;
  onSuccess: (user: Profile) => void;
  initialMode?: 'signin' | 'signup' | 'verify' | 'forgot';
  isEmbedded?: boolean;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialMode = 'signin',
  isEmbedded = false,
}) => {
  const [mode, setMode] = useState<'signin' | 'signup' | 'verify' | 'forgot' | 'reset-confirm'>(initialMode);
  const [role, setRole] = useState<'lecturer' | 'student'>('student');
  
  // Form fields
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [studentIdNumber, setStudentIdNumber] = useState('');
  const [verificationToken, setVerificationToken] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  
  // UI states
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Check URL parameters on mount (e.g. ?verify_token=... or ?reset_token=...)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const urlVerifyToken = params.get('verify_token') || params.get('token');
      const urlEmail = params.get('email');
      const urlResetToken = params.get('reset_token');

      if (urlVerifyToken) {
        setVerificationToken(urlVerifyToken);
        if (urlEmail) setEmail(urlEmail);
        setMode('verify');
      } else if (urlResetToken) {
        setResetToken(urlResetToken);
        if (urlEmail) setEmail(urlEmail);
        setMode('reset-confirm');
      }
    } catch {
      // ignore URL parsing in sandboxed environments
    }
  }, []);

  if (!isOpen) return null;

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    setLoading(true);

    try {
      if (!email.trim()) {
        throw new Error('Please enter your university email address.');
      }
      const user = await signIn(email.trim(), password || undefined);
      onSuccess(user);
      if (onClose) onClose();
    } catch (err: any) {
      if (err.code === 'EMAIL_NOT_VERIFIED') {
        setError('Your email is not verified yet. Verification is required to access your dashboard.');
        setMode('verify');
      } else {
        setError(err.message || 'Authentication failed. Please check your credentials.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    setLoading(true);

    try {
      if (!email.trim() || !fullName.trim() || !password) {
        throw new Error('Please fill in all required fields.');
      }
      if (password.length < 6) {
        throw new Error('Password must be at least 6 characters long.');
      }
      if (password !== confirmPassword) {
        throw new Error('Passwords do not match. Please re-type your password.');
      }

      const res = await signUp({
        email: email.trim(),
        password,
        full_name: fullName.trim(),
        role,
        student_id_number: role === 'student' ? (studentIdNumber.trim() || `STU-${Math.floor(10000 + Math.random() * 90000)}`) : undefined,
      });

      setSuccessMessage('Account created successfully! Logging you in to your dashboard...');
      setTimeout(() => {
        onSuccess(res.profile);
        if (onClose) onClose();
      }, 500);
    } catch (err: any) {
      setError(err.message || 'Failed to create account. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    setLoading(true);

    if (!verificationToken.trim()) {
      setError('Please enter the 6-digit verification code sent to your email.');
      setLoading(false);
      return;
    }

    try {
      const verifiedProfile = await verifyEmail(verificationToken.trim(), email.trim() || undefined);
      setSuccessMessage('Email verified successfully! Loading your dashboard...');
      setTimeout(() => {
        onSuccess(verifiedProfile);
        if (onClose) onClose();
      }, 600);
    } catch (err: any) {
      setError(err.message || 'Invalid or expired verification token. Please check your email inbox.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!email.trim()) {
      setError('Please provide your email address to resend verification.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await resendVerificationEmail(email.trim());
      setSuccessMessage('A fresh verification email and code has been sent to your inbox.');
    } catch (err: any) {
      setError(err.message || 'Failed to resend verification email.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    setLoading(true);

    try {
      if (!email.trim()) {
        throw new Error('Please enter your registered email address.');
      }
      await forgotPassword(email.trim());
      setSuccessMessage('Password reset code generated and sent to your email.');
      setMode('reset-confirm');
    } catch (err: any) {
      setError(err.message || 'Failed to initiate password reset.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    setLoading(true);

    try {
      if (!resetToken.trim()) {
        throw new Error('Please enter your password reset token.');
      }
      if (!newPassword || newPassword.length < 6) {
        throw new Error('New password must be at least 6 characters long.');
      }
      if (newPassword !== confirmNewPassword) {
        throw new Error('New passwords do not match.');
      }

      await resetPassword(resetToken.trim(), newPassword, email.trim() || undefined);
      setSuccessMessage('Password reset successfully! You can now log in with your new password.');
      setPassword(newPassword);
      setMode('signin');
    } catch (err: any) {
      setError(err.message || 'Failed to reset password. Please check your token.');
    } finally {
      setLoading(false);
    }
  };

  const content = (
    <div className="relative w-full max-w-lg bg-white border border-slate-300 rounded-3xl shadow-2xl p-6 sm:p-8 text-[#1C2333]">
      {/* Close button if not embedded */}
      {!isEmbedded && onClose && (
        <button
          type="button"
          onClick={onClose}
          id="auth-modal-close-btn"
          className="min-h-[44px] min-w-[44px] absolute top-4 right-4 text-slate-400 hover:text-[#1C2333] flex items-center justify-center rounded-xl transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      )}

      {/* Header */}
      <div className="text-center mb-6">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-[#E8A33D] text-[#161B26] mb-3 shadow-md">
          <Ticket className="w-6 h-6 fill-current" />
        </div>
        <h2 className="font-display font-black text-3xl tracking-tight text-[#1C2333] uppercase leading-none">
          {mode === 'signin' && 'GATE PASS ACCESS'}
          {mode === 'signup' && 'NEW USER REGISTRATION'}
          {mode === 'verify' && 'EMAIL VERIFICATION REQUIRED'}
          {mode === 'forgot' && 'ACCOUNT RECOVERY'}
          {mode === 'reset-confirm' && 'SET NEW PASSWORD'}
        </h2>
        <p className="text-xs text-slate-500 font-mono mt-1.5 max-w-sm mx-auto">
          {mode === 'signin' && 'Enter your university email and password to access your dashboard'}
          {mode === 'signup' && 'Register lecturer or student academic credentials to receive your Gate Pass'}
          {mode === 'verify' && 'Dashboard access is locked until your university email is confirmed'}
          {mode === 'forgot' && 'Enter your email address to receive password reset instructions'}
          {mode === 'reset-confirm' && 'Enter the reset code sent to your email along with your new password'}
        </p>
      </div>

      {/* Success Banner */}
      {successMessage && (
        <div className="mb-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 flex items-start gap-2.5 text-[#1F7A5C] text-xs font-mono">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <div className="flex-1 font-semibold">{successMessage}</div>
        </div>
      )}

      {/* Error Alert */}
      {error && (
        <div className="mb-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-[#B3402A] text-xs font-mono">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <div className="flex-1 font-semibold">{error}</div>
        </div>
      )}

      {/* Tab Selector (Sign In vs Sign Up) */}
      {(mode === 'signin' || mode === 'signup') && (
        <div className="flex bg-[#F1F4F6] p-1 rounded-2xl mb-5 border border-slate-300">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setError(null);
              setSuccessMessage(null);
            }}
            id="auth-toggle-signin"
            className={`min-h-[40px] flex-1 py-2 text-xs font-mono font-bold uppercase rounded-xl transition-all ${
              mode === 'signin'
                ? 'bg-[#1C2333] text-white shadow-sm'
                : 'text-slate-600 hover:text-[#1C2333]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError(null);
              setSuccessMessage(null);
            }}
            id="auth-toggle-signup"
            className={`min-h-[40px] flex-1 py-2 text-xs font-mono font-bold uppercase rounded-xl transition-all ${
              mode === 'signup'
                ? 'bg-[#1C2333] text-white shadow-sm'
                : 'text-slate-600 hover:text-[#1C2333]'
            }`}
          >
            Sign Up
          </button>
        </div>
      )}

      {/* --- SIGN IN FORM --- */}
      {mode === 'signin' && (
        <form onSubmit={handleSignIn} className="space-y-4 font-mono text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1 uppercase">
              EMAIL ADDRESS <span className="text-[#1F7A5C]">*</span>
            </label>
            <div className="relative">
              <input
                type="email"
                required
                id="signin-email-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. lecturer@university.edu"
                className="min-h-[44px] w-full px-3.5 py-2.5 pl-9 rounded-xl bg-[#F1F4F6] border border-slate-300 text-[#1C2333] text-xs focus:outline-none focus:border-[#1C2333] transition-colors"
              />
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block font-bold text-slate-700 uppercase">
                PASSWORD <span className="text-[#1F7A5C]">*</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  setMode('forgot');
                  setError(null);
                  setSuccessMessage(null);
                }}
                id="btn-forgot-password-link"
                className="text-[11px] font-mono text-slate-600 hover:text-[#1C2333] underline"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                id="signin-password-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your account password"
                className="min-h-[44px] w-full px-3.5 py-2.5 pl-9 pr-9 rounded-xl bg-[#F1F4F6] border border-slate-300 text-[#1C2333] text-xs focus:outline-none focus:border-[#1C2333] transition-colors"
              />
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-3.5 text-slate-400 hover:text-slate-600"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            id="btn-submit-signin"
            className="min-h-[48px] w-full py-3 px-4 rounded-xl bg-[#1C2333] hover:bg-[#2A3449] disabled:opacity-50 text-white font-mono font-bold text-xs uppercase flex items-center justify-center gap-2 transition-all shadow-md mt-2"
          >
            {loading ? (
              <GatePassLoader size="sm" label="AUTHENTICATING..." inline />
            ) : (
              <>
                <span>Sign In to Dashboard</span>
                <ArrowRight className="w-4 h-4 text-[#E8A33D]" />
              </>
            )}
          </button>
        </form>
      )}

      {/* --- SIGN UP FORM --- */}
      {mode === 'signup' && (
        <form onSubmit={handleSignUp} className="space-y-4 font-mono text-xs">
          {/* Role Selection */}
          <div>
            <label className="block font-bold text-slate-700 mb-1.5 uppercase">
              ACADEMIC ROLE <span className="text-[#1F7A5C]">*</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRole('student')}
                id="signup-role-student"
                className={`min-h-[48px] flex items-center justify-center gap-2 p-2.5 rounded-xl border text-xs font-bold uppercase transition-all ${
                  role === 'student'
                    ? 'bg-[#1F7A5C]/15 border-[#1F7A5C] text-[#1F7A5C] ring-2 ring-[#1F7A5C]/20 shadow-sm'
                    : 'bg-[#F1F4F6] border-slate-300 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <GraduationCap className="w-4 h-4" />
                Student
              </button>
              <button
                type="button"
                onClick={() => setRole('lecturer')}
                id="signup-role-lecturer"
                className={`min-h-[48px] flex items-center justify-center gap-2 p-2.5 rounded-xl border text-xs font-bold uppercase transition-all ${
                  role === 'lecturer'
                    ? 'bg-[#E8A33D]/25 border-[#E8A33D] text-[#161B26] ring-2 ring-[#E8A33D]/30 shadow-sm'
                    : 'bg-[#F1F4F6] border-slate-300 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <School className="w-4 h-4" />
                Lecturer
              </button>
            </div>
          </div>

          {/* Full Name */}
          <div>
            <label className="block font-bold text-slate-700 mb-1 uppercase">
              FULL NAME <span className="text-[#1F7A5C]">*</span>
            </label>
            <input
              type="text"
              required
              id="signup-fullname"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={role === 'lecturer' ? 'e.g. Dr. Robert Vance' : 'e.g. Samuel Okafor'}
              className="min-h-[44px] w-full px-3.5 py-2.5 rounded-xl bg-[#F1F4F6] border border-slate-300 text-[#1C2333] text-xs focus:outline-none focus:border-[#1C2333] transition-colors"
            />
          </div>

          {/* Student ID (Only for students) */}
          {role === 'student' && (
            <div>
              <label className="block font-bold text-slate-700 mb-1 uppercase">
                STUDENT ID / MATRIC NUMBER
              </label>
              <input
                type="text"
                id="signup-student-id"
                value={studentIdNumber}
                onChange={(e) => setStudentIdNumber(e.target.value)}
                placeholder="e.g. STU-2026-4421"
                className="min-h-[44px] w-full px-3.5 py-2.5 rounded-xl bg-[#F1F4F6] border border-slate-300 text-[#1C2333] text-xs focus:outline-none focus:border-[#1C2333] transition-colors"
              />
            </div>
          )}

          {/* Email */}
          <div>
            <label className="block font-bold text-slate-700 mb-1 uppercase">
              EMAIL ADDRESS <span className="text-[#1F7A5C]">*</span>
            </label>
            <div className="relative">
              <input
                type="email"
                required
                id="signup-email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={role === 'lecturer' ? 'prof.name@university.edu' : 'student.name@student.university.edu'}
                className="min-h-[44px] w-full px-3.5 py-2.5 pl-9 rounded-xl bg-[#F1F4F6] border border-slate-300 text-[#1C2333] text-xs focus:outline-none focus:border-[#1C2333] transition-colors"
              />
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
            </div>
          </div>

          {/* Password & Confirm Password */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1 uppercase">
                PASSWORD <span className="text-[#1F7A5C]">*</span>
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                id="signup-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 6 chars"
                className="min-h-[44px] w-full px-3.5 py-2.5 rounded-xl bg-[#F1F4F6] border border-slate-300 text-[#1C2333] text-xs focus:outline-none focus:border-[#1C2333] transition-colors"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1 uppercase">
                CONFIRM PASSWORD <span className="text-[#1F7A5C]">*</span>
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                id="signup-confirm-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat password"
                className="min-h-[44px] w-full px-3.5 py-2.5 rounded-xl bg-[#F1F4F6] border border-slate-300 text-[#1C2333] text-xs focus:outline-none focus:border-[#1C2333] transition-colors"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            id="btn-submit-signup"
            className="min-h-[48px] w-full py-3 px-4 rounded-xl bg-[#1C2333] hover:bg-[#2A3449] disabled:opacity-50 text-white font-mono font-bold text-xs uppercase flex items-center justify-center gap-2 transition-all shadow-md mt-2"
          >
            {loading ? (
              <GatePassLoader size="sm" label="CREATING ACCOUNT..." inline />
            ) : (
              <>
                <span>Create {role === 'lecturer' ? 'Lecturer' : 'Student'} Account</span>
                <ArrowRight className="w-4 h-4 text-[#E8A33D]" />
              </>
            )}
          </button>
        </form>
      )}

      {/* --- EMAIL VERIFICATION SCREEN ("CHECK YOUR EMAIL") --- */}
      {mode === 'verify' && (
        <div className="space-y-5 font-mono text-xs">
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-[#161B26] space-y-2">
            <div className="flex items-center gap-2 font-bold text-amber-900">
              <Mail className="w-4 h-4 text-[#E8A33D]" />
              <span>VERIFICATION EMAIL DISPATCHED</span>
            </div>
            <p className="text-slate-700 leading-relaxed">
              We sent a verification link and security token to:
            </p>
            <div className="p-2 rounded-lg bg-white border border-amber-200 font-bold text-[#1C2333] text-xs break-all">
              {email || 'your email address'}
            </div>
            <p className="text-[11px] text-slate-600">
              Dashboard access is strictly blocked until your email is verified. Please retrieve the 6-digit code from your email inbox.
            </p>
          </div>

          <form onSubmit={handleVerifyEmail} className="space-y-4">
            <div>
              <label className="block font-bold text-slate-700 mb-1 uppercase">
                ENTER VERIFICATION CODE / TOKEN
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  id="verify-token-input"
                  value={verificationToken}
                  onChange={(e) => setVerificationToken(e.target.value)}
                  placeholder="e.g. VER-123456"
                  className="min-h-[44px] w-full px-3.5 py-2.5 pl-9 rounded-xl bg-[#F1F4F6] border border-slate-300 text-[#1C2333] text-xs font-mono font-bold uppercase focus:outline-none focus:border-[#1C2333] transition-colors"
                />
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              id="btn-confirm-verify"
              className="min-h-[48px] w-full py-3 px-4 rounded-xl bg-[#1F7A5C] hover:bg-[#18624a] disabled:opacity-50 text-white font-mono font-bold text-xs uppercase flex items-center justify-center gap-2 transition-all shadow-md"
            >
              {loading ? (
                <GatePassLoader size="sm" label="VERIFYING TOKEN..." inline />
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Verify Email & Enter Dashboard</span>
                </>
              )}
            </button>
          </form>

          <div className="flex items-center justify-between pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={handleResendVerification}
              disabled={loading}
              id="btn-resend-verification"
              className="min-h-[36px] text-slate-600 hover:text-[#1C2333] font-bold flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Resend verification email
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError(null);
                setSuccessMessage(null);
              }}
              id="btn-back-to-signin-from-verify"
              className="min-h-[36px] text-slate-600 hover:text-[#1C2333] underline"
            >
              Back to Sign In
            </button>
          </div>
        </div>
      )}

      {/* --- FORGOT PASSWORD SCREEN --- */}
      {mode === 'forgot' && (
        <form onSubmit={handleForgotPassword} className="space-y-4 font-mono text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1 uppercase">
              REGISTERED EMAIL ADDRESS <span className="text-[#1F7A5C]">*</span>
            </label>
            <div className="relative">
              <input
                type="email"
                required
                id="forgot-email-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. lecturer@university.edu"
                className="min-h-[44px] w-full px-3.5 py-2.5 pl-9 rounded-xl bg-[#F1F4F6] border border-slate-300 text-[#1C2333] text-xs focus:outline-none focus:border-[#1C2333] transition-colors"
              />
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            id="btn-send-reset-request"
            className="min-h-[48px] w-full py-3 px-4 rounded-xl bg-[#1C2333] hover:bg-[#2A3449] disabled:opacity-50 text-white font-mono font-bold text-xs uppercase flex items-center justify-center gap-2 transition-all shadow-md"
          >
            {loading ? (
              <GatePassLoader size="sm" label="DISPATCHING EMAIL..." inline />
            ) : (
              <>
                <span>Send Password Reset Code</span>
                <ArrowRight className="w-4 h-4 text-[#E8A33D]" />
              </>
            )}
          </button>

          <div className="text-center pt-2">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError(null);
                setSuccessMessage(null);
              }}
              id="btn-back-to-signin-from-forgot"
              className="min-h-[36px] text-slate-600 hover:text-[#1C2333] font-bold flex items-center justify-center gap-1.5 mx-auto"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Sign In
            </button>
          </div>
        </form>
      )}

      {/* --- RESET CONFIRM PASSWORD SCREEN --- */}
      {mode === 'reset-confirm' && (
        <form onSubmit={handleResetPassword} className="space-y-4 font-mono text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1 uppercase">
              RESET TOKEN <span className="text-[#1F7A5C]">*</span>
            </label>
            <input
              type="text"
              required
              id="reset-token-input"
              value={resetToken}
              onChange={(e) => setResetToken(e.target.value)}
              placeholder="e.g. RST-123456"
              className="min-h-[44px] w-full px-3.5 py-2.5 rounded-xl bg-[#F1F4F6] border border-slate-300 text-[#1C2333] text-xs font-mono font-bold focus:outline-none focus:border-[#1C2333] transition-colors"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1 uppercase">
              NEW PASSWORD <span className="text-[#1F7A5C]">*</span>
            </label>
            <input
              type="password"
              required
              minLength={6}
              id="reset-new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="min-h-[44px] w-full px-3.5 py-2.5 rounded-xl bg-[#F1F4F6] border border-slate-300 text-[#1C2333] text-xs focus:outline-none focus:border-[#1C2333] transition-colors"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1 uppercase">
              CONFIRM NEW PASSWORD <span className="text-[#1F7A5C]">*</span>
            </label>
            <input
              type="password"
              required
              minLength={6}
              id="reset-confirm-new-password"
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              placeholder="Repeat new password"
              className="min-h-[44px] w-full px-3.5 py-2.5 rounded-xl bg-[#F1F4F6] border border-slate-300 text-[#1C2333] text-xs focus:outline-none focus:border-[#1C2333] transition-colors"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            id="btn-submit-reset-password"
            className="min-h-[48px] w-full py-3 px-4 rounded-xl bg-[#1C2333] hover:bg-[#2A3449] disabled:opacity-50 text-white font-mono font-bold text-xs uppercase flex items-center justify-center gap-2 transition-all shadow-md mt-2"
          >
            {loading ? (
              <GatePassLoader size="sm" label="UPDATING PASSWORD..." inline />
            ) : (
              <>
                <span>Save New Password & Sign In</span>
                <ArrowRight className="w-4 h-4 text-[#E8A33D]" />
              </>
            )}
          </button>

          <div className="text-center pt-2">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError(null);
                setSuccessMessage(null);
              }}
              id="btn-back-to-signin-from-reset"
              className="min-h-[36px] text-slate-600 hover:text-[#1C2333] font-bold flex items-center justify-center gap-1.5 mx-auto"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Cancel and Return to Sign In
            </button>
          </div>
        </form>
      )}
    </div>
  );

  if (isEmbedded) {
    return content;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto">
      {content}
    </div>
  );
};
