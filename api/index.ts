import { createApp } from '../server/app.js';

// Vercel calls this file's default export as the request handler for every
// path under /api/*  (see the rewrite in vercel.json). The Express app itself
// still does its own internal routing based on req.url, so no changes are
// needed to its route definitions.
const app = createApp();

export default app;
