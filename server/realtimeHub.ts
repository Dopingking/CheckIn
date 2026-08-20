import { Response } from 'express';
import { AttendanceRecord, Session } from '../src/types.js';

type RealtimeListener = (data: {
  type: 'attendance_marked' | 'session_updated' | 'session_ended' | 'ping';
  record?: AttendanceRecord;
  session?: Session;
  stats?: {
    present_count: number;
    total_enrolled: number;
    percentage: number;
  };
}) => void;

class RealtimeHub {
  private sessionClients: Map<string, Set<Response>> = new Map();

  public subscribe(sessionId: string, res: Response): () => void {
    if (!this.sessionClients.has(sessionId)) {
      this.sessionClients.set(sessionId, new Set());
    }

    const clients = this.sessionClients.get(sessionId)!;
    clients.add(res);

    // Return cleanup function
    return () => {
      clients.delete(res);
      if (clients.size === 0) {
        this.sessionClients.delete(sessionId);
      }
    };
  }

  public broadcastToSession(sessionId: string, payload: {
    type: 'attendance_marked' | 'session_updated' | 'session_ended' | 'ping';
    record?: AttendanceRecord;
    session?: Session;
    stats?: {
      present_count: number;
      total_enrolled: number;
      percentage: number;
    };
  }) {
    const clients = this.sessionClients.get(sessionId);
    if (!clients || clients.size === 0) return;

    const data = `data: ${JSON.stringify(payload)}\n\n`;
    for (const client of clients) {
      try {
        client.write(data);
      } catch (err) {
        // client disconnected
        clients.delete(client);
      }
    }
  }
}

export const realtimeHub = new RealtimeHub();
