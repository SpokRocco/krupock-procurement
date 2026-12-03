import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { PILLAR_METADATA } from '@obec/shared';
import { getDb } from './store/dataStore.js';
import { authRouter } from './routes/authRoutes.js';
import { dashboardAndMenuRouter } from './routes/menuAndDashboardRoutes.js';
import { pillarRouter } from './routes/pillarRoutes.js';
import { procurementEgpRouter } from './routes/procurementEgpRoutes.js';
import { reportRouter } from './routes/reportRoutes.js';

const app = express();
const port = Number(process.env.API_PORT || 4000);

app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(
  cors({
    origin: process.env.CORS_ORIGIN || true,
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(morgan('dev'));

// Ensure store initializes on boot
getDb();

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    brand: 'KRUPOCK.COM',
    creator: 'นายปิยะพันธุ์ ขันไร่',
    pillars: Object.keys(PILLAR_METADATA),
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRouter);
app.use('/api/procurement', procurementEgpRouter);
app.use('/api', dashboardAndMenuRouter);
app.use('/api', pillarRouter);
app.use('/api/reports', reportRouter);

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled API Error:', err);
  res.status(500).json({
    ok: false,
    error: err instanceof Error ? err.message : 'Internal server error',
  });
});

if (process.env.NODE_ENV !== 'test' && !process.env.VERCEL) {
  app.listen(port, () => {
    console.log(`KRUPOCK.COM @obec/api running at http://localhost:${port}`);
  });
}

export { app };
export default app;
