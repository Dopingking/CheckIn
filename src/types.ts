export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: 'lecturer' | 'student';
  student_id_number?: string;
  email_verified: boolean;
  password_hash?: string;
  verification_token?: string;
  reset_token?: string;
  reset_token_expires?: string;
  created_at: string;
}

export interface Course {
  id: string;
  name: string;
  code: string;
  lecturer_id: string;
  lecturer_name?: string;
  description?: string;
  created_at: string;
}

export interface Enrollment {
  id: string;
  course_id: string;
  student_id?: string | null;
  student_name?: string;
  student_id_number?: string;
  student_email: string;
  status: 'pending' | 'active';
  enrolled_at: string;
}

export interface Session {
  id: string;
  course_id: string;
  course_name?: string;
  course_code?: string;
  lecturer_id?: string;
  started_at: string;
  expires_at?: string;
  status: 'active' | 'ended';
  location_lat?: number | null;
  location_lng?: number | null;
  geofence_enabled: boolean;
  geofence_radius_meters?: number; // default 150m
}

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'manual_override';

export interface AttendanceRecord {
  id: string;
  session_id: string;
  course_id: string;
  student_id: string;
  student_name?: string;
  student_id_number?: string;
  student_email?: string;
  marked_at: string;
  status: AttendanceStatus;
  scan_lat?: number | null;
  scan_lng?: number | null;
  verification_method: 'qr_hmac' | 'manual_override' | 'auto_absent';
}

export interface SessionTokenPayload {
  session_id: string;
  issued_at: number; // Unix epoch ms
  expires_at: number; // Unix epoch ms
  nonce: string;
  signature?: string;
}

export interface GenerateTokenResponse {
  token: string;
  session_id: string;
  issued_at: number;
  expires_at: number;
  validity_seconds: number;
}

export interface MarkAttendanceRequest {
  token: string;
  student_id: string;
  scan_lat?: number | null;
  scan_lng?: number | null;
}

export type MarkAttendanceStatusCode = 
  | 'success'
  | 'expired_code'
  | 'already_marked'
  | 'not_enrolled'
  | 'session_ended'
  | 'invalid_signature'
  | 'geofence_failed'
  | 'camera_error'
  | 'network_error'
  | 'server_error';

export interface MarkAttendanceResponse {
  success: boolean;
  status: MarkAttendanceStatusCode;
  message: string;
  record?: AttendanceRecord;
  session?: Session;
  course?: Course;
  debug_info?: {
    token_age_seconds?: number;
    distance_meters?: number;
  };
}

export interface AuthState {
  user: Profile | null;
  token: string | null;
  isAuthenticated: boolean;
}
