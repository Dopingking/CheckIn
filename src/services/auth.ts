import { Profile } from '../types.js';

const AUTH_STORAGE_KEY = 'checkin_auth_user';

type AuthListener = (user: Profile | null) => void;
const listeners: Set<AuthListener> = new Set();

function notifyListeners(user: Profile | null) {
  listeners.forEach((listener) => {
    try {
      listener(user);
    } catch (e) {
      console.error('Auth listener error:', e);
    }
  });
}

export async function getCurrentUser(): Promise<Profile | null> {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function getCurrentUserSync(): Profile | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function signUp(data: {
  email: string;
  password: string;
  full_name: string;
  role: 'lecturer' | 'student';
  student_id_number?: string;
}): Promise<{ profile: Profile; token?: string; message: string }> {
  const response = await fetch('/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });

  const resData = await response.json();
  if (!response.ok) {
    throw new Error(resData.error || 'Failed to sign up');
  }

  const { profile } = resData;
  if (profile) {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(profile));
    notifyListeners(profile);
  }

  return {
    profile: resData.profile,
    token: resData.token,
    message: resData.message,
  };
}

export async function verifyEmail(token: string, email?: string): Promise<Profile> {
  const response = await fetch('/api/auth/verify-email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, email }),
  });

  const resData = await response.json();
  if (!response.ok) {
    throw new Error(resData.error || 'Failed to verify email');
  }

  const { profile } = resData;
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(profile));
  notifyListeners(profile);
  return profile;
}

export async function resendVerificationEmail(email: string): Promise<{ success: boolean; verification_token?: string; message: string }> {
  const response = await fetch('/api/auth/resend-verification', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });

  const resData = await response.json();
  if (!response.ok) {
    throw new Error(resData.error || 'Failed to resend verification email');
  }

  return resData;
}

export interface AuthError extends Error {
  code?: string;
  email?: string;
  verification_token?: string;
}

export async function signIn(email: string, password?: string): Promise<Profile> {
  const response = await fetch('/api/auth/signin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  const resData = await response.json();
  if (!response.ok) {
    const error = new Error(resData.error || 'Failed to sign in') as AuthError;
    if (resData.error === 'EMAIL_NOT_VERIFIED') {
      error.code = 'EMAIL_NOT_VERIFIED';
      error.email = resData.email || email;
      error.verification_token = resData.verification_token;
    }
    throw error;
  }

  const { profile } = resData;
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(profile));
  notifyListeners(profile);
  return profile;
}

export async function forgotPassword(email: string): Promise<{ success: boolean; reset_token: string; message: string }> {
  const response = await fetch('/api/auth/forgot-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });

  const resData = await response.json();
  if (!response.ok) {
    throw new Error(resData.error || 'Failed to send password reset request');
  }

  return resData;
}

export async function resetPassword(token: string, newPassword: string, email?: string): Promise<{ success: boolean; message: string }> {
  const response = await fetch('/api/auth/reset-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, new_password: newPassword, email }),
  });

  const resData = await response.json();
  if (!response.ok) {
    throw new Error(resData.error || 'Failed to reset password');
  }

  return resData;
}

export async function signOut(): Promise<void> {
  localStorage.removeItem(AUTH_STORAGE_KEY);
  notifyListeners(null);
}

export function onAuthStateChanged(callback: AuthListener): () => void {
  listeners.add(callback);
  // Send current value immediately
  callback(getCurrentUserSync());
  return () => {
    listeners.delete(callback);
  };
}

export async function getRegisteredProfiles(): Promise<Profile[]> {
  const res = await fetch('/api/auth/profiles');
  if (!res.ok) throw new Error('Failed to load profiles');
  const data = await res.json();
  return data.profiles || [];
}

export async function getStudentProfiles(): Promise<Profile[]> {
  const res = await fetch('/api/auth/students');
  if (!res.ok) throw new Error('Failed to load students');
  const data = await res.json();
  return data.students || [];
}

