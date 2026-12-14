import { getStoredSession } from '../lib/apiClient';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

export type GoogleDriveImageSubFolder =
  | 'teachers'
  | 'students'
  | 'welcome_popup'
  | 'procurement'
  | 'assets'
  | 'news'
  | 'branding'
  | 'home_visits'
  | 'savings_bg'
  | 'timetable_bg'
  | 'lychee'
  | 'id_cards'
  | 'project_reports'
  | 'pa_calendar'
  | 'soar_infographics'
  | 'general';

export interface GoogleDriveUploadOptions {
  subFolder: GoogleDriveImageSubFolder;
  /** Max image width in pixels (default 1200px to save bandwidth & Drive space) */
  maxWidth?: number;
  /** Max image height in pixels (default 1200px) */
  maxHeight?: number;
  /** JPEG compression quality 0..1 (default 0.80) */
  quality?: number;
  /** Optional active Invite Code when uploading teacher profile photo during registration */
  inviteCode?: string;
}

export interface GoogleDriveUploadResult {
  directUrl: string;
  provider: 'google_drive' | 'inline_fallback';
  fileId: string | null;
  subFolder: string;
  notice: string;
  sizeKb: number;
}

/**
 * Compresses & resizes an image File client-side via Canvas (maxWidth <= 1200px, quality 80%)
 * and returns a clean Base64 JPEG payload ready for fast upload to Google Apps Script.
 */
export function compressImageFileForDrive(
  file: File,
  maxWidth = 1200,
  maxHeight = 1200,
  quality = 0.8
): Promise<{ dataUrl: string; base64Data: string; mimeType: string; sizeKb: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('ไฟล์รูปภาพไม่ถูกต้องหรือไม่รองรับ'));
      img.onload = () => {
        const ratio = Math.min(maxWidth / img.width, maxHeight / img.height, 1);
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          const fallbackUrl = String(reader.result || '');
          const pure = fallbackUrl.includes(',') ? fallbackUrl.split(',').pop() || '' : fallbackUrl;
          resolve({
            dataUrl: fallbackUrl,
            base64Data: pure,
            mimeType: file.type || 'image/jpeg',
            sizeKb: Math.round((pure.length * 3) / 4 / 1024),
          });
          return;
        }
        // Preserve PNG transparency for logos/icons; use high-efficiency JPEG for photos
        const preservePng = file.type === 'image/png' && w <= 512 && h <= 512;
        if (!preservePng) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
        }
        ctx.drawImage(img, 0, 0, w, h);
        const mimeType = preservePng ? 'image/png' : 'image/jpeg';
        const dataUrl = preservePng
          ? canvas.toDataURL('image/png')
          : canvas.toDataURL('image/jpeg', quality);
        const base64Data = dataUrl.includes(',') ? dataUrl.split(',').pop() || '' : dataUrl;
        resolve({
          dataUrl,
          base64Data,
          mimeType,
          sizeKb: Math.max(1, Math.round((base64Data.length * 3) / 4 / 1024)),
        });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Uploads any platform image cleanly through KRUPOCK.COM's secure backend proxy
 * (`/api/media/upload-gdrive`) -> Google Apps Script (`action: "uploadImage"`) -> Google Drive,
 * returning a direct image URL (`https://lh3.googleusercontent.com/d/...`) to store in Supabase.
 *
 * Keeps `GAS_SECRET_KEY` 100% hidden on the server (never exposed in client JS bundle).
 */
export async function uploadImageToGoogleDrive(
  file: File,
  opts: GoogleDriveUploadOptions
): Promise<GoogleDriveUploadResult> {
  const maxWidth = opts.maxWidth ?? 1200;
  const maxHeight = opts.maxHeight ?? 1200;
  const quality = opts.quality ?? 0.8;

  const compressed = await compressImageFileForDrive(file, maxWidth, maxHeight, quality);
  const { accessToken } = getStoredSession();
  const ext = compressed.mimeType === 'image/png' ? 'png' : 'jpg';
  const cleanBase = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9ก-๙_-]/g, '_').slice(0, 48) || 'img';
  const fileName = `${opts.subFolder}_${cleanBase}_${Date.now()}.${ext}`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const res = await fetch(`${API_BASE}/media/upload-gdrive`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      base64Data: compressed.base64Data,
      mimeType: compressed.mimeType,
      fileName,
      subFolder: opts.subFolder,
      inviteCode: opts.inviteCode,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    provider?: 'google_drive' | 'inline_fallback';
    directUrl?: string;
    fileId?: string | null;
    subFolder?: string;
    notice?: string;
    error?: string;
  };

  if (!res.ok || !data.ok || !data.directUrl) {
    throw new Error(data.error || `อัปโหลดรูปภาพไม่สำเร็จ (HTTP ${res.status})`);
  }

  return {
    directUrl: data.directUrl,
    provider: data.provider || 'google_drive',
    fileId: data.fileId ?? null,
    subFolder: data.subFolder || opts.subFolder,
    notice: data.notice || 'อัปโหลดรูปภาพเรียบร้อยแล้ว',
    sizeKb: compressed.sizeKb,
  };
}

/**
 * Lightweight client toast helper triggered after image uploads when a component
 * doesn't supply its own toast callback.
 */
export function showGlobalUploadToast(message: string, tone: 'success' | 'error' = 'success'): void {
  if (typeof document === 'undefined') return;
  const el = document.createElement('div');
  el.textContent = message;
  el.style.position = 'fixed';
  el.style.bottom = '24px';
  el.style.left = '50%';
  el.style.transform = 'translateX(-50%)';
  el.style.zIndex = '99999';
  el.style.padding = '10px 18px';
  el.style.borderRadius = '999px';
  el.style.fontSize = '12px';
  el.style.fontWeight = '800';
  el.style.color = '#ffffff';
  el.style.boxShadow = '0 10px 28px rgba(15,23,42,0.28)';
  el.style.background =
    tone === 'error'
      ? 'linear-gradient(135deg,#e11d48,#be123c)'
      : 'linear-gradient(135deg,#059669,#0d9488)';
  document.body.appendChild(el);
  window.setTimeout(() => {
    el.style.transition = 'opacity 250ms ease';
    el.style.opacity = '0';
    window.setTimeout(() => el.remove(), 280);
  }, 3200);
}
