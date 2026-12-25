import 'dotenv/config';
import fs      from 'fs';
import path    from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import cors    from 'cors';
import helmet  from 'helmet';
import morgan  from 'morgan';

import authRoutes      from './routes/auth.js';
import questionRoutes  from './routes/questions.js';
import sessionRoutes   from './routes/sessions.js';
import userRoutes      from './routes/users.js';
import adminRoutes     from './routes/admin.js';
import { authenticate } from './middleware/auth.js';
import { apiLimiter, authLimiter } from './middleware/rateLimit.js';
import { isLocalMode } from './db/supabase.js';
import { logger } from './lib/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIST = path.resolve(__dirname, '../../frontend/dist');

const app  = express();
const PORT = process.env.PORT ?? 3001;

// ─── Core middleware ──────────────────────────────────────────────────────────
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({
  origin: process.env.FRONTEND_URL ?? 'http://localhost:5173',
  credentials: true,
}));
app.use(express.json({ limit: '2mb' }));
app.use(morgan('combined', { stream: { write: (msg) => logger.info(msg.trim()) } }));

// ─── Health check ─────────────────────────────────────────────────────────────
app.get('/health', (_req, res) =>
  res.json({ status: 'ok', mode: isLocalMode ? 'local' : 'supabase', ts: Date.now() })
);

// ─── API v1 ───────────────────────────────────────────────────────────────────
const v1 = express.Router();

v1.use('/auth',      authLimiter, authRoutes);
v1.use('/questions', apiLimiter,  authenticate, questionRoutes);
v1.use('/sessions',  apiLimiter,  authenticate, sessionRoutes);
v1.use('/users',     apiLimiter,  authenticate, userRoutes);
v1.use('/admin',     apiLimiter,  authenticate, adminRoutes);

app.use('/api/v1', v1);

// ─── Serve merged frontend (when built in frontend/dist) ───────────────────────
if (fs.existsSync(FRONTEND_DIST)) {
  app.use(express.static(FRONTEND_DIST));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path === '/health') return next();
    res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
  });
}

// ─── Error handler ────────────────────────────────────────────────────────────
app.use((err, _req, res, _next) => {
  logger.error({ err: err.message, stack: err.stack });
  const status = err.status ?? 500;
  res.status(status).json({ error: err.message ?? 'Internal server error' });
});

app.listen(PORT, () =>
  logger.info(`API running on port ${PORT} (${isLocalMode ? 'local demo mode' : 'supabase mode'})`)
);
export default app;
