import { MarkAttendanceRequest, MarkAttendanceResponse } from '../types.js';

/**
 * Submits the scanned token to the server markAttendance function for:
 * 1. HMAC signature verification
 * 2. Expiration window validation (~10s)
 * 3. Session active status check
 * 4. Course enrollment verification
 * 5. Server-side duplicate prevention check
 * 6. Optional geofencing proximity verification
 */
export async function markAttendance(
  request: MarkAttendanceRequest
): Promise<MarkAttendanceResponse> {
  try {
    const response = await fetch('/api/attendance/mark', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(request),
    });

    if (!response.ok) {
      const errorJson = await response.json().catch(() => ({}));
      return {
        success: false,
        status: errorJson.status || 'server_error',
        message: errorJson.message || 'Server encountered an error while processing attendance.',
      };
    }

    const data: MarkAttendanceResponse = await response.json();
    return data;
  } catch (error: any) {
    return {
      success: false,
      status: 'network_error',
      message: 'Network error: Unable to reach the attendance verification server. Check your connection.',
    };
  }
}
