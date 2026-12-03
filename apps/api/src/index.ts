import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { PILLAR_METADATA } from '@obec/shared';

const app = express();
const port = Number(process.env.API_PORT || 4000);

app.use(helmet());
app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:5175', credentials: true }));
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    phase: 1,
    platform: 'Hadket Smart Teacher & School Innovation Platform (OBEC)',
    pillars: Object.values(PILLAR_METADATA).map((p) => p.code),
    timestamp: new Date().toISOString(),
  });
});

if (process.env.NODE_ENV !== 'test') {
  app.listen(port, () => {
    console.log(`@obec/api listening on http://localhost:${port}`);
  });
}

export { app };
