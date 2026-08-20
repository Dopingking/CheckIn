# CheckIn: Anti-Fraud QR Attendance Verification System

An academic capstone-grade, full-stack QR attendance system featuring **rotating HMAC-SHA256 signed session tokens**, client camera scanning via `html5-qrcode`, live real-time lecturer projection dashboards, course and roster CSV management, and zero-platform-lock-in portable service architecture.

---

## 1. Problem Statement

Traditional paper sign-in sheets and static QR code attendance implementations suffer from pervasive student fraud:
1. **The Screenshot-and-Forward Exploit:** An enrolled student physically present in the auditorium captures a photo or screenshot of the QR code and transmits it via messaging apps to absent classmates, who scan the image from off-campus.
2. **Replay & API Spoofing:** Attackers capture the payload or scan requests and replay the API endpoints with multiple student IDs.
3. **Ghost Enrollment:** Students claim presence in lectures they are not formally registered for.

**CheckIn** solves these challenges by combining short-lived, server-signed rotating cryptographic tokens, database-level atomic validation, real-time live attendance streaming, and optional GPS geofencing.

---

## 2. Core Architecture & Anti-Fraud Security Design

```
+-----------------------------------------------------------------------------------+
|                            LECTURER PROJECTION SCREEN                             |
|  - Requests fresh signed token every 8s from generateSessionToken()               |
|  - Displays high-resolution QR with circular countdown & live attendance count   |
+----------------------------------------+------------------------------------------+
                                         |
                       [ Rotating QR Token (Base64url) ]
                     Payload: { session_id, issued_at, expires_at, nonce }
                     Signature: HMAC-SHA256(payload, SERVER_SECRET)
                                         |
                                         v
+-----------------------------------------------------------------------------------+
|                             STUDENT MOBILE SCANNER                                |
|  - Rear-camera default (facingMode: "environment") with html5-qrcode             |
|  - Real-time viewfinder guide overlay & 10s troubleshooting assistance            |
|  - Captures token + Student ID + optional GPS coordinates                         |
+----------------------------------------+------------------------------------------+
                                         |
                             POST /api/attendance/mark
                                         |
                                         v
+-----------------------------------------------------------------------------------+
|                        SERVER VALIDATION PIPELINE (markAttendance)                |
|  1. Verify cryptographic HMAC-SHA256 signature (constant-time comparison)         |
|  2. Verify token validity window (~10 seconds TTL + 2.5s network grace)           |
|  3. Verify attendance session is currently ACTIVE                                |
|  4. Verify student profile exists and is formally enrolled in course roster       |
|  5. Verify student has not already checked in (database duplicate prevention)     |
|  6. (Optional) Calculate Haversine distance if classroom geofencing is enabled    |
|  7. Atomic attendance record write & SSE broadcast to live dashboard              |
+-----------------------------------------------------------------------------------+
```

---

## 3. Portability Architecture (Zero Platform Lock-In)

To guarantee modularity and allow straightforward migration between different backends (Firebase, Supabase, Cloud SQL, custom Node/Express, or PostgreSQL), all platform-specific integrations are strictly isolated into 5 dedicated files:

- **`/src/services/auth.ts`** — `signUp`, `signIn`, `signOut`, `getCurrentUser`, `onAuthStateChanged`.
- **`/src/services/db.ts`** — Database client instance and CRUD abstraction (`getCourses`, `getEnrollments`, `createSession`, `getAttendanceRecords`, etc.).
- **`/src/functions/generateSessionToken.ts`** — Client wrapper for server-side HMAC session token generation.
- **`/src/functions/markAttendance.ts`** — Client wrapper for server-side multi-layer attendance validation.
- **`/src/services/realtime.ts`** — Isolated real-time subscription hook (`useAttendanceSubscription`) utilizing Server-Sent Events (SSE) with polling fallback.

Components in the application only import from these 5 files, never touching underlying SDKs directly.

---

## 4. Scan Reliability Implementation

- **Camera Permissions:** Explicit permission checking with clear UI instructions if access is denied.
- **Camera Selection:** Defaults to rear camera (`facingMode: "environment"`) with single-tap camera switching.
- **Unmount Safety:** Camera streams and tracks are safely terminated on component unmount (`html5QrCode.stop().then(...).catch(...)`).
- **Feedback States:** 6 distinct feedback states (`success`, `expired_code`, `already_marked`, `not_enrolled`, `camera_error`, `geofence_failed`, `network_error`).

---

## 5. Course & Roster CSV Import/Export

- **Bulk Enrollment:** Lecturers can upload class rosters via `.csv` with auto-detected columns (`name`, `email`, `student_id_number`) and a live preview before submission.
- **CSV Export:** Direct download of timestamped, verified attendance logs per session or across entire courses.

---

## 6. Geofencing Trade-Off Analysis

- **Trade-off:** GPS geofencing provides physical location verification but can experience signal degradation or multipath reflection inside concrete lecture halls. CheckIn provides geofencing as an **optional toggle (default: OFF)** with configurable radius (50m–500m).

---

## 7. Deployment (Vercel)

The database and server were adapted for serverless hosting:

- **Database:** Postgres instead of a local JSON file (works with Supabase, Neon, Vercel Postgres, or any Postgres connection string). Schema lives in `server/schema.sql`; optional demo data in `server/seed.sql`.
- **API:** the Express app (`server/app.ts`) is exported from `api/index.ts` as a single Vercel serverless function, routed via `vercel.json`.
- **Realtime:** locally (`npm run dev`) attendance updates push live over SSE. On Vercel, the SSE endpoint sends one snapshot and closes (serverless functions can't hold connections open indefinitely), and the dashboard's built-in 3-second polling fallback (`src/services/realtime.ts`) takes over automatically — no visible behavior change beyond slightly less instant updates.

### One-time setup

1. Create a Postgres database (e.g. a free [Supabase](https://supabase.com) project) and copy its connection string.
2. Locally, copy `.env.example` to `.env` and fill in `DATABASE_URL` (and set a real `HMAC_SECRET`).
3. Run the schema, then optionally the demo seed data:
   ```bash
   npm install
   npm run db:setup
   npm run db:seed   # optional — adds the sample lecturer/students/courses, password: password123
   ```

### Deploy

1. Push this project to a GitHub repo and import it into Vercel (it auto-detects `vercel.json`).
2. In the Vercel project's Environment Variables, add `DATABASE_URL` and `HMAC_SECRET` (same values as your `.env`).
3. Deploy. Vercel runs `vite build` for the frontend and builds `api/index.ts` as a serverless function automatically.

### Local development

```bash
npm install
npm run dev   # http://localhost:3000, full Vite HMR + live SSE
```
