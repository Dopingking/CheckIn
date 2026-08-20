import 'dotenv/config';
import { createServer as createViteServer } from 'vite';
import { createApp } from './server/app.js';

async function startServer() {
  const app = createApp();
  const PORT = Number(process.env.PORT) || 3000;

  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });
  app.use(vite.middlewares);

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CheckIn dev server running at http://localhost:${PORT}`);
  });
}

startServer();
