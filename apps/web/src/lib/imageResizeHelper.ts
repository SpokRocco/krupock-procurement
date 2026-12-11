import {
  showGlobalUploadToast,
  uploadImageToGoogleDrive,
  type GoogleDriveImageSubFolder,
} from '../services/googleDriveUpload';

/**
 * Compresses & resizes an uploaded image File (max 1200px, quality 80%) and uploads it
 * via KRUPOCK.COM's secure backend Google Drive proxy (`/api/media/upload-gdrive`)
 * to save Supabase Storage space. Returns `https://lh3.googleusercontent.com/d/...`
 * when GAS env vars are configured (or a clean compressed fallback otherwise).
 */
export async function resizeImageFileToDataUrl(
  file: File,
  maxWidth = 1200,
  maxHeight = 1200,
  quality = 0.8,
  subFolder: GoogleDriveImageSubFolder = 'general'
): Promise<string> {
  try {
    const res = await uploadImageToGoogleDrive(file, {
      subFolder,
      maxWidth: Math.min(maxWidth, 1200),
      maxHeight: Math.min(maxHeight, 1200),
      quality: Math.min(quality, 0.85),
    });
    showGlobalUploadToast(
      res.provider === 'google_drive'
        ? `อัปโหลดรูปภาพไปยัง Google Drive (${res.subFolder}) สำเร็จ (${res.sizeKb} KB)`
        : `บีบอัดรูปภาพพร้อมใช้งานแล้ว (${res.sizeKb} KB · รอตั้งค่า GAS Drive)`
    );
    return res.directUrl;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'อัปโหลดรูปภาพไม่สำเร็จ';
    showGlobalUploadToast(msg, 'error');
    throw err;
  }
}
