import { GenerateTokenResponse } from '../types.js';

/**
 * Requests a fresh HMAC-SHA256 signed rotating token from the server function.
 * Token validity window is ~10 seconds.
 */
export async function generateSessionToken(sessionId: string): Promise<GenerateTokenResponse> {
  const response = await fetch(`/api/sessions/${sessionId}/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || 'Failed to generate signed session token');
  }

  const data: GenerateTokenResponse = await response.json();
  return data;
}
