import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { PILLAR_METADATA } from '@obec/shared';
import {
  flushPendingTursoWrites,
  getDb,
  hasPendingTursoWrite,
  hydrateStoreFromTursoIfNeeded,
} from './store/dataStore.js';
import { checkTursoHealth } from './store/tursoAdapter.js';
import { checkSupabaseHealth } from './store/supabaseAdapter.js';
import { authRouter } from './routes/authRoutes.js';
import { dashboardAndMenuRouter } from './routes/menuAndDashboardRoutes.js';
import { pillarRouter } from './routes/pillarRoutes.js';
import { procurementEgpRouter } from './routes/procurementEgpRoutes.js';
import { reportRouter } from './routes/reportRoutes.js';
import { cmsRouter } from './routes/cmsRoutes.js';
import { lycheeRouter } from './routes/lycheeRoutes.js';
import { academicDocRouter } from './routes/academicDocRoutes.js';
import { timetableRosterRouter } from './routes/timetableRosterRoutes.js';
import { curriculumAndReportRouter } from './routes/curriculumAndReportRoutes.js';
import { healthMilkRouter } from './routes/healthMilkRoutes.js';
import { savingsRouter } from './routes/savingsRoutes.js';
import { assetRegistryRouter } from './routes/assetRegistryRoutes.js';
import { iotFarmRouter } from './routes/iotFarmRoutes.js';
import { masterDirectoryRouter } from './routes/masterDirectoryRoutes.js';
import { homeVisitGisRouter } from './routes/homeVisitGisRoutes.js';
import { systemDbRouter } from './routes/systemDbRoutes.js';
import { attendanceAnalyticsRouter } from './routes/attendanceAnalyticsRoutes.js';
import { talentScreeningRouter } from './routes/talentScreeningRoutes.js';
import { systemAiVoiceRouter } from './routes/systemAiVoiceRoutes.js';
import { adminRbacRouter } from './routes/adminRbacRoutes.js';
import { mediaDriveRouter } from './routes/mediaDriveRoutes.js';
import { systemBackupRouter } from './routes/systemBackupRoutes.js';
import { projectReportRouter } from './routes/projectReportRoutes.js';
import { academicCalendarRouter } from './routes/academicCalendarRoutes.js';
import { soarAnalysisRouter } from './routes/soarAnalysisRoutes.js';
import { publicRandomizerRouter } from './routes/publicRandomizerRoutes.js';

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

app.get('/api/health', async (_req, res) => {
  const supabase = await checkSupabaseHealth();
  const turso = supabase.configured
    ? { configured: false, connected: false }
    : await checkTursoHealth();
  res.json({
    ok: true,
    brand: 'KRUPOCK.COM',
    creator: 'นายปิยะพันธุ์ ขันไร่',
    region: process.env.VERCEL_REGION || 'local',
    pillars: Object.keys(PILLAR_METADATA),
    storage: {
      mode: supabase.connected
        ? 'supabase-postgres'
        : turso.connected
        ? 'turso-libsql'
        : process.env.VERCEL
        ? 'vercel-tmp-json'
        : 'local-json',
      supabase,
      turso,
    },
    timestamp: new Date().toISOString(),
  });
});

app.use('/api', async (req, res, next) => {
  if (req.path === '/health') {
    next();
    return;
  }
  const t0 = Date.now();
  await hydrateStoreFromTursoIfNeeded();
  const hydrateMs = Date.now() - t0;

  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const origJson = res.json.bind(res);
    res.json = ((body: unknown) => {
      if (hasPendingTursoWrite()) {
        const w0 = Date.now();
        void flushPendingTursoWrites().finally(() => {
          const writeMs = Date.now() - w0;
          res.setHeader(
            'Server-Timing',
            `hydrate;dur=${hydrateMs}, dbwrite;dur=${writeMs}, region;desc="${process.env.VERCEL_REGION || 'local'}"`
          );
          origJson(body);
        });
        return res;
      }
      res.setHeader(
        'Server-Timing',
        `hydrate;dur=${hydrateMs}, region;desc="${process.env.VERCEL_REGION || 'local'}"`
      );
      return origJson(body);
    }) as typeof res.json;
  } else {
    res.setHeader(
      'Server-Timing',
      `hydrate;dur=${hydrateMs}, region;desc="${process.env.VERCEL_REGION || 'local'}"`
    );
  }
  next();
});

app.use('/api/auth', authRouter);
app.use('/api/cms', cmsRouter);
app.use('/api/lychee', lycheeRouter);
app.use('/api/academic-docs', academicDocRouter);
app.use('/api/school-academic', timetableRosterRouter);
app.use('/api/school-academic', curriculumAndReportRouter);
app.use('/api/school-health', healthMilkRouter);
app.use('/api/school-savings', savingsRouter);
app.use('/api/project-reports', projectReportRouter);
app.use('/api/academic-calendar', academicCalendarRouter);
app.use('/api/soar', soarAnalysisRouter);
app.use('/api/public/randomizer', publicRandomizerRouter);
app.use('/api/assets-registry', assetRegistryRouter);
app.use('/api/iot-farm', iotFarmRouter);
app.use('/api/master-directory', masterDirectoryRouter);
app.use('/api/home-visits-gis', homeVisitGisRouter);
app.use('/api/classroom-attendance', attendanceAnalyticsRouter);
app.use('/api/talent-screening', talentScreeningRouter);
app.use('/api/system/ai-voice', systemAiVoiceRouter);
app.use('/api/system/backup', systemBackupRouter);
app.use('/api/system', systemDbRouter);
app.use('/api/admin', adminRbacRouter);
app.use('/api/media', mediaDriveRouter);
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
