import crypto from 'crypto';
import { SessionTokenPayload } from '../src/types.js';

// Server-side secret key (never sent to client)
const HMAC_SECRET = process.env.HMAC_SECRET || 'checkin-secure-hmac-secret-super-key-2026';
const TOKEN_LIFETIME_MS = 10000; // 10 seconds validity window
const GRACE_PERIOD_MS = 2500; // 2.5s network latency grace window

export function generateSessionTokenPayload(sessionId: string): {
  token: string;
  payload: SessionTokenPayload;
} {
  const now = Date.now();
  const expiresAt = now + TOKEN_LIFETIME_MS;
  const nonce = crypto.randomBytes(8).toString('hex');

  const basePayload = {
    session_id: sessionId,
    issued_at: now,
    expires_at: expiresAt,
    nonce,
  };

  const payloadString = `${sessionId}:${now}:${expiresAt}:${nonce}`;
  const signature = crypto
    .createHmac('sha256', HMAC_SECRET)
    .update(payloadString)
    .digest('hex');

  const fullPayload: SessionTokenPayload = {
    ...basePayload,
    signature,
  };

  // Base64url encode the token payload
  const token = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');

  return {
    token,
    payload: fullPayload,
  };
}

export function verifySessionToken(tokenString: string): {
  valid: boolean;
  status: 'valid' | 'invalid_signature' | 'expired' | 'malformed';
  payload?: SessionTokenPayload;
  ageSeconds?: number;
} {
  try {
    let rawJson = '';
    // Handle both base64url and standard base64
    try {
      rawJson = Buffer.from(tokenString, 'base64url').toString('utf-8');
    } catch {
      rawJson = Buffer.from(tokenString, 'base64').toString('utf-8');
    }

    const payload: SessionTokenPayload = JSON.parse(rawJson);

    if (!payload.session_id || !payload.issued_at || !payload.expires_at || !payload.nonce || !payload.signature) {
      return { valid: false, status: 'malformed' };
    }

    // Verify HMAC signature
    const payloadString = `${payload.session_id}:${payload.issued_at}:${payload.expires_at}:${payload.nonce}`;
    const expectedSignature = crypto
      .createHmac('sha256', HMAC_SECRET)
      .update(payloadString)
      .digest('hex');

    // Constant-time comparison to prevent timing attacks
    const sigBuffer = Buffer.from(payload.signature, 'hex');
    const expectedBuffer = Buffer.from(expectedSignature, 'hex');

    if (sigBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(sigBuffer, expectedBuffer)) {
      return { valid: false, status: 'invalid_signature', payload };
    }

    // Check expiration
    const now = Date.now();
    const tokenAgeMs = now - payload.issued_at;
    const ageSeconds = Math.round(tokenAgeMs / 1000);

    if (now > payload.expires_at + GRACE_PERIOD_MS) {
      return { valid: false, status: 'expired', payload, ageSeconds };
    }

    return { valid: true, status: 'valid', payload, ageSeconds };
  } catch (err) {
    return { valid: false, status: 'malformed' };
  }
}

// Haversine distance calculator for geofencing (returns meters)
export function calculateHaversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371e3; // Earth radius in meters
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
}
