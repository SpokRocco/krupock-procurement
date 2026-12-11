import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  MapPin,
  Package,
  Plus,
  Printer,
  QrCode,
  ScanLine,
  Search,
  User,
  X,
} from 'lucide-react';
import type { AssetRegistryItemDto } from './AssetReportA4PortraitModal';
import { resizeImageFileToDataUrl } from '../../lib/imageResizeHelper';
import { OFFICIAL_TH_SARABUN_FONT_CSS } from '../../lib/pdfGenerator';

export function buildAssetQrPublicUrl(assetCode: string): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://krupock.com';
  return `${origin}/asset-qr/${encodeURIComponent(assetCode)}`;
}

interface AssetQrDetailPopupModalProps {
  open: boolean;
  asset: AssetRegistryItemDto | null;
  schoolName?: string;
  onClose: () => void;
  onOpenIndividualA4?: (asset: AssetRegistryItemDto) => void;
  onQuickInspect?: (asset: AssetRegistryItemDto) => void;
  onAddPhoto?: (asset: AssetRegistryItemDto, dataUrl: string) => Promise<void> | void;
  onRemovePhoto?: (asset: AssetRegistryItemDto, photoIdx: number) => Promise<void> | void;
}

export const AssetQrDetailPopupModal: React.FC<AssetQrDetailPopupModalProps> = ({
  open,
  asset,
  schoolName = 'โรงเรียนบ้านหาดเค็ด',
  onClose,
  onOpenIndividualA4,
  onQuickInspect,
  onAddPhoto,
  onRemovePhoto,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [photoIdx, setPhotoIdx] = useState(0);
  const [copied, setCopied] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const qrUrl = asset ? buildAssetQrPublicUrl(asset.assetCode) : '';
  const photos = asset?.images?.filter(Boolean) || [];

  useEffect(() => {
    setPhotoIdx(0);
    if (!open || !asset) return;
    let active = true;
    void QRCode.toDataURL(qrUrl, {
      width: 320,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    }).then((url) => {
      if (active) setQrDataUrl(url);
    });
    return () => {
      active = false;
    };
  }, [open, asset?.id, qrUrl]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !asset) return null;

  const currentPhoto = photos[photoIdx] || photos[0] || '';

  const handleDownloadQrPng = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `QR_${asset.assetCode.replace(/[/\\]/g, '_')}.png`;
    a.click();
  };

  const handlePrintSingleSticker = () => {
    if (!qrDataUrl) return;
    const w = window.open('', '_blank', 'width=460,height=520');
    if (!w) return;
    w.document.write(`<!DOCTYPE html><html lang="th"><head><meta charset="utf-8" />
      <title>สติกเกอร์ QR ${asset.assetCode}</title>
      <style>
        ${OFFICIAL_TH_SARABUN_FONT_CSS}
        body { font-family: "TH Sarabun New", "TH SarabunPSK", sans-serif; margin: 16px; display: flex; justify-content: center; }
        .sticker { width: 82mm; border: 2px solid #0f172a; border-radius: 10px; padding: 10px; text-align: center; }
        .hdr { font-size: 16pt; font-weight: 700; color: #1e3a8a; border-bottom: 1px solid #cbd5e1; padding-bottom: 3px; }
        .code { font-size: 15pt; font-weight: 700; margin-top: 4px; color: #0f172a; }
        .name { font-size: 13pt; margin-top: 2px; color: #334155; }
        .loc { font-size: 11.5pt; color: #475569; margin-top: 2px; }
        img { width: 42mm; height: 42mm; margin: 6px auto; display: block; }
        .foot { font-size: 10.5pt; color: #64748b; }
      </style></head><body>
      <div class="sticker">
        <div class="hdr">${schoolName} (สพฐ.)</div>
        <img src="${qrDataUrl}" alt="QR" />
        <div class="code">${asset.assetCode}</div>
        <div class="name">${asset.assetName}${asset.modelBrand ? ` (${asset.modelBrand})` : ''}</div>
        <div class="loc">สถานที่: ${asset.assetLocation || '-'} · ผู้รับผิดชอบ: ${asset.assetCustodian || '-'}</div>
        <div class="foot">สแกน QR เพื่อดูข้อมูลครุภัณฑ์และตรวจนับประจำปี · KRUPOCK.COM</div>
      </div>
      <script>window.onload = () => setTimeout(() => window.print(), 250);</script>
      </body></html>`);
    w.document.close();
  };

  return (
    <div
      className="fixed inset-0 z-[85] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[92vh] rounded-[28px] bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden animate-popup-spring text-xs"
      >
        {/* Top Banner */}
        <div className="shrink-0 bg-gradient-to-r from-indigo-700 via-blue-700 to-violet-700 text-white px-5 py-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10.5px] font-black">
              <QrCode className="w-3.5 h-3.5" /> ข้อมูลครุภัณฑ์ &amp; สติกเกอร์ QR Code อัตโนมัติ
            </div>
            <h3 className="text-base sm:text-lg font-black mt-1 leading-snug">
              {asset.assetName} {asset.modelBrand ? `(${asset.modelBrand})` : ''}
            </h3>
            <div className="text-xs text-white/90 font-mono">
              รหัสครุภัณฑ์: <b>{asset.assetCode}</b> · {schoolName}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            {/* Left: Multi-Photo Gallery */}
            <div className="md:col-span-7 space-y-2.5">
              <div className="relative rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-950 h-60 flex items-center justify-center overflow-hidden">
                {currentPhoto ? (
                  <img
                    src={currentPhoto}
                    alt={asset.assetName}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="text-center text-slate-400 space-y-1.5 p-4">
                    <ImageIcon className="w-10 h-10 mx-auto opacity-60" />
                    <div className="font-bold">ยังไม่มีรูปภาพครุภัณฑ์</div>
                    <div className="text-[11px]">อัปโหลดภาพถ่ายจริงได้ด้านล่าง</div>
                  </div>
                )}

                {photos.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setPhotoIdx((i) => (i - 1 + photos.length) % photos.length)}
                      className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-slate-900/70 text-white flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhotoIdx((i) => (i + 1) % photos.length)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-slate-900/70 text-white flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </>
                )}

                <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10.5px] font-black shadow-sm">
                  {asset.assetStatus}
                </span>
                {photos.length > 0 && (
                  <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-slate-900/75 text-white text-[10px] font-bold">
                    รูปที่ {photoIdx + 1} / {photos.length}
                  </span>
                )}
              </div>

              {/* Thumbnail Strip + Add Photo Button */}
              <div className="flex flex-wrap items-center gap-2">
                {photos.map((img, i) => (
                  <div key={i} className="relative group">
                    <button
                      type="button"
                      onClick={() => setPhotoIdx(i)}
                      className={`w-14 h-14 rounded-xl overflow-hidden border-2 cursor-pointer ${
                        i === photoIdx ? 'border-indigo-600 shadow-sm' : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <img src={img} alt="" className="w-full h-full object-cover" />
                    </button>
                    {onRemovePhoto && (
                      <button
                        type="button"
                        onClick={() => void onRemovePhoto(asset, i)}
                        title="ลบรูปนี้"
                        className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-600 text-white text-[10px] font-black hidden group-hover:flex items-center justify-center cursor-pointer"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
                {onAddPhoto && (
                  <label className="w-14 h-14 rounded-xl border-2 border-dashed border-indigo-300 dark:border-indigo-700 bg-indigo-50/50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 flex flex-col items-center justify-center cursor-pointer hover:bg-indigo-100">
                    <Plus className="w-4 h-4" />
                    <span className="text-[9.5px] font-black">{uploadingPhoto ? '...' : 'เพิ่มรูป'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        setUploadingPhoto(true);
                        try {
                          const dataUrl = await resizeImageFileToDataUrl(f, 1200, 1200, 0.8, 'assets');
                          await onAddPhoto(asset, dataUrl);
                          setPhotoIdx(photos.length);
                        } finally {
                          setUploadingPhoto(false);
                          e.target.value = '';
                        }
                      }}
                    />
                  </label>
                )}
              </div>
            </div>

            {/* Right: Auto QR Code Sticker Card */}
            <div className="md:col-span-5 rounded-2xl border-2 border-indigo-200 dark:border-indigo-800 bg-gradient-to-b from-indigo-50/70 to-white dark:from-indigo-950/30 dark:to-slate-900 p-3.5 flex flex-col items-center text-center justify-between gap-2">
              <div className="text-[11px] font-black text-indigo-800 dark:text-indigo-200">
                สติกเกอร์ QR Code ติดครุภัณฑ์ (สร้างอัตโนมัติ)
              </div>
              {qrDataUrl ? (
                <div className="p-2 bg-white rounded-2xl border border-slate-200 shadow-sm">
                  <img src={qrDataUrl} alt={`QR ${asset.assetCode}`} className="w-40 h-40" />
                </div>
              ) : (
                <div className="w-40 h-40 rounded-2xl bg-slate-100 animate-pulse" />
              )}
              <div className="font-mono font-black text-slate-900 dark:text-white text-xs">
                {asset.assetCode}
              </div>
              <div className="text-[10px] text-slate-500 leading-snug">
                สแกนด้วยกล้องมือถือเพื่อเปิดป๊อปอัปข้อมูลครุภัณฑ์ชิ้นนี้ได้ทันที
              </div>
              <div className="flex flex-wrap justify-center gap-1.5 w-full pt-1">
                <button
                  type="button"
                  onClick={handlePrintSingleSticker}
                  className="flex-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> พิมพ์สติกเกอร์
                </button>
                <button
                  type="button"
                  onClick={handleDownloadQrPng}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> PNG
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(qrUrl);
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 2000);
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                  title="คัดลอกลิงก์ QR"
                >
                  {copied ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          {/* Detailed Specifications Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 p-2.5">
              <div className="text-[10px] text-slate-500 font-bold">มูลค่าทุน</div>
              <div className="text-sm font-black text-emerald-700 dark:text-emerald-300 font-mono">
                {(Number(asset.assetPrice) || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿
              </div>
              <div className="text-[10px] text-slate-500">{asset.purchaseFundType || 'เงินงบประมาณ'}</div>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 p-2.5">
              <div className="text-[10px] text-slate-500 font-bold flex items-center gap-1">
                <MapPin className="w-3 h-3 text-rose-500" /> สถานที่ตั้ง
              </div>
              <div className="text-xs font-black text-slate-900 dark:text-white mt-0.5">
                {asset.assetLocation || '-'}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 p-2.5">
              <div className="text-[10px] text-slate-500 font-bold flex items-center gap-1">
                <User className="w-3 h-3 text-indigo-500" /> ผู้รับผิดชอบ
              </div>
              <div className="text-xs font-black text-slate-900 dark:text-white mt-0.5">
                {asset.assetCustodian || '-'}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 p-2.5">
              <div className="text-[10px] text-slate-500 font-bold">วันที่ได้มา / อายุใช้งาน</div>
              <div className="text-xs font-black text-slate-900 dark:text-white mt-0.5">
                {asset.assetAcquisitionDate || '-'} ({asset.usefulLife || 3} ปี)
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-1">
            <div>
              <span className="font-bold text-slate-500">ประเภทครุภัณฑ์: </span>
              <span className="font-bold text-slate-800 dark:text-slate-100">{asset.assetType || '-'}</span>
            </div>
            <div>
              <span className="font-bold text-slate-500">คุณลักษณะเฉพาะ: </span>
              <span className="text-slate-700 dark:text-slate-200">{asset.specifications || '-'}</span>
            </div>
            <div>
              <span className="font-bold text-slate-500">ผู้ขาย / วิธีได้มา: </span>
              <span className="text-slate-700 dark:text-slate-200">
                {asset.sellerName || '-'} ({asset.acquisitionMethod || 'ตกลงราคา'})
              </span>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="shrink-0 px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {onOpenIndividualA4 && (
              <button
                type="button"
                onClick={() => onOpenIndividualA4(asset)}
                className="px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" /> ออกทะเบียนคุมรายชิ้น (A4)
              </button>
            )}
            {onQuickInspect && (
              <button
                type="button"
                onClick={() => onQuickInspect(asset)}
                className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> บันทึกตรวจนับครุภัณฑ์ชิ้นนี้
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full bg-slate-200 dark:bg-slate-800 font-bold cursor-pointer"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// In-App QR Code Scanner Modal (Camera BarcodeDetector + Quick Lookup -> Popup)
// ============================================================================
interface AssetQrScannerModalProps {
  open: boolean;
  assets: AssetRegistryItemDto[];
  onClose: () => void;
  onAssetDetected: (asset: AssetRegistryItemDto) => void;
}

export const AssetQrScannerModal: React.FC<AssetQrScannerModalProps> = ({
  open,
  assets,
  onClose,
  onAssetDetected,
}) => {
  const [query, setQuery] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraMsg, setCameraMsg] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!open) stopCamera();
    return () => stopCamera();
  }, [open]);

  const resolveCodeFromText = (raw: string): AssetRegistryItemDto | null => {
    let code = raw.trim();
    const urlMatch = code.match(/\/asset-qr\/([^/?#]+)/i);
    if (urlMatch) {
      try {
        code = decodeURIComponent(urlMatch[1]);
      } catch {
        code = urlMatch[1];
      }
    }
    const norm = code.toLowerCase();
    return (
      assets.find(
        (a) =>
          a.assetCode.toLowerCase() === norm ||
          a.id.toLowerCase() === norm ||
          a.assetCode.toLowerCase().includes(norm)
      ) || null
    );
  };

  const startLiveCameraScan = async () => {
    setCameraMsg('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraMsg('อุปกรณ์นี้ไม่รองรับกล้องในเบราว์เซอร์ — กรุณาพิมพ์หรือสแกนจากเครื่องยิงบาร์โค้ด/QR ด้านล่าง');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);

      // Use native Chrome/Edge/Android BarcodeDetector when available
      const BD = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => { detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> } }).BarcodeDetector;
      if (BD) {
        const detector = new BD({ formats: ['qr_code'] });
        const tick = async () => {
          if (!streamRef.current || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes.length > 0 && codes[0].rawValue) {
              const hit = resolveCodeFromText(codes[0].rawValue);
              if (hit) {
                stopCamera();
                onAssetDetected(hit);
                onClose();
                return;
              }
              setQuery(codes[0].rawValue);
            }
          } catch {
            /* keep scanning */
          }
          if (streamRef.current) window.requestAnimationFrame(() => void tick());
        };
        window.setTimeout(() => void tick(), 400);
      } else {
        setCameraMsg('เปิดกล้องแล้ว — หากเบราว์เซอร์ไม่รองรับการถอดรหัส QR อัตโนมัติ สามารถใช้กล้องมือถือสแกนสติกเกอร์โดยตรงเพื่อเปิดลิงก์ /asset-qr/... หรือพิมพ์รหัส หค. ด้านล่างได้ทันที');
      }
    } catch {
      setCameraMsg('ไม่สามารถเปิดกล้องได้ (กรุณาอนุญาตสิทธิ์กล้อง หรือใช้ช่องค้นหารหัส หค. ด้านล่าง)');
    }
  };

  if (!open) return null;

  const matchedList = query.trim()
    ? assets.filter((a) => {
        const q = query.trim().toLowerCase();
        return (
          a.assetCode.toLowerCase().includes(q) ||
          a.assetName.toLowerCase().includes(q) ||
          a.assetLocation.toLowerCase().includes(q)
        );
      })
    : assets.slice(0, 8);

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[90vh] rounded-[28px] bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden animate-popup-spring text-xs"
      >
        <div className="shrink-0 bg-gradient-to-r from-slate-900 via-indigo-900 to-blue-800 text-white px-5 py-4 flex items-center justify-between">
          <div>
            <div className="text-[10.5px] font-black text-emerald-300 flex items-center gap-1">
              <ScanLine className="w-3.5 h-3.5" /> QR CODE SCANNER &amp; INSTANT POP-UP
            </div>
            <h3 className="text-base font-black">สแกน QR Code หรือระบุรหัสครุภัณฑ์ หค.</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          <div className="flex flex-wrap gap-2">
            {!cameraActive ? (
              <button
                type="button"
                onClick={() => void startLiveCameraScan()}
                className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Camera className="w-4 h-4" /> เปิดกล้องสแกน QR Code สด
              </button>
            ) : (
              <button
                type="button"
                onClick={stopCamera}
                className="px-4 py-2 rounded-full bg-rose-600 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                หยุดกล้อง
              </button>
            )}
          </div>

          {cameraActive && (
            <div className="relative rounded-2xl overflow-hidden border-2 border-emerald-400 bg-black h-56">
              <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-40 h-40 border-2 border-emerald-400 rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
              </div>
            </div>
          )}

          {cameraMsg && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 px-3 py-2 text-amber-900 dark:text-amber-200 font-bold">
              {cameraMsg}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="font-black text-slate-700 dark:text-slate-200">
              ยิงสแกนเนอร์ QR / วางลิงก์ QR / พิมพ์รหัสครุภัณฑ์ หค. เพื่อเปิดป๊อปอัปทันที:
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const hit = resolveCodeFromText(query);
                    if (hit) {
                      onAssetDetected(hit);
                      onClose();
                    }
                  }
                }}
                placeholder="เช่น หค.7440-0101-011/2568 หรือลิงก์ https://krupock.com/asset-qr/..."
                className="w-full rounded-xl border-2 border-indigo-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 font-mono font-bold"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-slate-500">
              คลิกเลือกรายการครุภัณฑ์เพื่อเปิดป๊อปอัปข้อมูล + สติกเกอร์ QR ({matchedList.length} รายการ):
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              {matchedList.slice(0, 10).map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    onAssetDetected(a);
                    onClose();
                  }}
                  className="w-full text-left px-3 py-2.5 hover:bg-indigo-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {a.images?.[0] ? (
                      <img src={a.images[0]} alt="" className="w-10 h-10 rounded-lg object-cover border shrink-0" />
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                        <Package className="w-4 h-4 text-slate-400" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-mono font-black text-indigo-700 dark:text-indigo-300 truncate">
                        {a.assetCode}
                      </div>
                      <div className="font-bold text-slate-800 dark:text-slate-100 truncate">
                        {a.assetName} · {a.assetLocation}
                      </div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-800 font-black text-[10px] shrink-0">
                    เปิดป๊อปอัป →
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
