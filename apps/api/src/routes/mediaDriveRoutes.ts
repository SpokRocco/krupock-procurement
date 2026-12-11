import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { getDb } from '../store/dataStore.js';
import type { AuthJwtPayload } from '../middleware/authRbac.js';

export const mediaDriveRouter = Router();

const ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET || 'krupock-access-secret-key-2570-dev';

export function getGasDriveConfig() {
  const webAppUrl = (
    process.env.GAS_WEBAPP_URL ||
    process.env.VITE_GAS_WEBAPP_URL ||
    ''
  ).trim();
  const secretKey = (process.env.GAS_SECRET_KEY || '').trim();
  return {
    webAppUrl,
    secretKey,
    configured: Boolean(webAppUrl && secretKey),
  };
}

function isAuthorizedMediaUploader(req: {
  headers: Record<string, unknown>;
  body?: { inviteCode?: string };
}): boolean {
  const authHeader = String(req.headers.authorization || '');
  if (authHeader.startsWith('Bearer ')) {
    try {
      const token = authHeader.slice(7).trim();
      jwt.verify(token, ACCESS_SECRET) as AuthJwtPayload;
      return true;
    } catch {
      // fall through to inviteCode check
    }
  }

  // Allow teacher profile photo upload during Step 2 of Invite-Only Registration
  const rawInvite = String(req.body?.inviteCode || '').trim().toUpperCase();
  if (rawInvite) {
    const db = getDb();
    const matched = (db.inviteCodes || []).find(
      (i) =>
        i.code.trim().toUpperCase() === rawInvite &&
        i.is_active &&
        i.used_count < i.max_uses &&
        (!i.expires_at || new Date(i.expires_at).getTime() >= Date.now())
    );
    if (matched) return true;
    const legacyCode = (db.academicSchoolConfig?.signup_invite_code || '').trim().toUpperCase();
    if (legacyCode && rawInvite === legacyCode) return true;
  }

  return false;
}

mediaDriveRouter.get('/gdrive-status', (_req, res) => {
  const cfg = getGasDriveConfig();
  res.json({
    ok: true,
    configured: cfg.configured,
    hasGasUrl: Boolean(cfg.webAppUrl),
    hasGasSecret: Boolean(cfg.secretKey),
    envHints: ['GAS_WEBAPP_URL', 'GAS_SECRET_KEY'],
  });
});

/**
 * POST /api/media/upload-gdrive
 * Secure server-side proxy to Google Apps Script Web App (`action: "uploadImage"`).
 * Keeps `GAS_SECRET_KEY` strictly on the server (never exposed to browser bundles).
 */
mediaDriveRouter.post('/upload-gdrive', async (req, res) => {
  if (!isAuthorizedMediaUploader(req)) {
    res.status(401).json({
      ok: false,
      error: 'กรุณาเข้าสู่ระบบหรือยืนยันรหัสคำเชิญก่อนอัปโหลดรูปภาพ',
    });
    return;
  }

  const body = (req.body || {}) as {
    base64Data?: string;
    mimeType?: string;
    fileName?: string;
    subFolder?: string;
    inviteCode?: string;
  };

  const rawBase64 = String(body.base64Data || '').trim();
  if (!rawBase64) {
    res.status(400).json({ ok: false, error: 'ไม่พบข้อมูลรูปภาพ Base64 สำหรับอัปโหลด' });
    return;
  }

  const mimeType = String(body.mimeType || 'image/jpeg').trim();
  if (!/^image\/(jpeg|jpg|png|webp|gif|svg\+xml)$/i.test(mimeType)) {
    res.status(400).json({ ok: false, error: 'รองรับเฉพาะไฟล์รูปภาพ (.jpg, .png, .webp, .gif)' });
    return;
  }

  // Strip optional data URI prefix so GAS receives pure Base64 payload
  const pureBase64 = rawBase64.includes(',') ? rawBase64.split(',').pop() || '' : rawBase64;
  const subFolder =
    String(body.subFolder || 'general')
      .trim()
      .replace(/[^a-zA-Z0-9ก-๙_\-/ ]/g, '') || 'general';
  const safeFileName =
    String(body.fileName || `krupock_${Date.now()}.jpg`)
      .trim()
      .replace(/[^a-zA-Z0-9ก-๙._-]/g, '_') || `krupock_${Date.now()}.jpg`;

  const cfg = getGasDriveConfig();
  if (!cfg.configured) {
    // Graceful inline fallback so uploads never break before user sets GAS env vars
    res.json({
      ok: true,
      provider: 'inline_fallback',
      directUrl: `data:${mimeType};base64,${pureBase64}`,
      fileId: null,
      subFolder,
      notice:
        'ยังไม่ได้ตั้งค่า GAS_WEBAPP_URL / GAS_SECRET_KEY ใน Environment — บันทึกรูปภาพแบบบีบอัดสำรองชั่วคราว (พร้อมสลับเป็น Google Drive อัตโนมัติทันทีที่เพิ่มค่า .env)',
    });
    return;
  }

  try {
    const gasRes = await fetch(cfg.webAppUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      redirect: 'follow',
      body: JSON.stringify({
        action: 'uploadImage',
        secretKey: cfg.secretKey,
        subFolder,
        fileName: safeFileName,
        mimeType,
        base64Data: pureBase64,
      }),
      signal: AbortSignal.timeout(25000),
    });

    const rawText = await gasRes.text();
    let parsed: {
      ok?: boolean;
      success?: boolean;
      directUrl?: string;
      url?: string;
      fileId?: string;
      id?: string;
      error?: string;
      message?: string;
    } = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new Error(
        `Google Apps Script ตอบกลับไม่ใช่ JSON (HTTP ${gasRes.status}) — กรุณาตรวจสอบสิทธิ์ Web App (Anyone) และโค้ด doPost`
      );
    }

    const fileId = parsed.fileId || parsed.id || null;
    const directUrl =
      parsed.directUrl ||
      parsed.url ||
      (fileId ? `https://lh3.googleusercontent.com/d/${fileId}` : '');

    if (!gasRes.ok || parsed.ok === false || parsed.success === false || !directUrl) {
      throw new Error(parsed.error || parsed.message || `อัปโหลดไปยัง Google Drive ไม่สำเร็จ (HTTP ${gasRes.status})`);
    }

    res.json({
      ok: true,
      provider: 'google_drive',
      directUrl,
      fileId,
      subFolder,
      notice: `อัปโหลดรูปภาพไปยัง Google Drive (${subFolder}) เรียบร้อยแล้ว`,
    });
  } catch (err) {
    res.status(502).json({
      ok: false,
      error:
        err instanceof Error
          ? `เชื่อมต่อ Google Drive ไม่สำเร็จ: ${err.message}`
          : 'เชื่อมต่อ Google Drive ไม่สำเร็จ',
    });
  }
});
