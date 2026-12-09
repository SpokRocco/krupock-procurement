import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Package,
  QrCode,
  School,
  User,
} from 'lucide-react';
import type { AssetRegistryItemDto } from '../components/procurement/AssetReportA4PortraitModal';

interface PublicAssetQrResponse {
  ok: boolean;
  schoolName: string;
  schoolCodeObec: string;
  affiliation: string;
  asset: AssetRegistryItemDto;
  depreciation: {
    totalValue: number;
    usefulLife: number;
    ratePercent: number;
    annualDepreciation: number;
    latestNetBookValue: number;
  };
  latestInspection: {
    date: string;
    status: string;
    inspector: string;
    notes?: string;
  } | null;
}

export const PublicAssetQrPage: React.FC<{ assetCode: string }> = ({ assetCode }) => {
  const [photoIdx, setPhotoIdx] = useState(0);

  const query = useQuery({
    queryKey: ['public-asset-qr', assetCode],
    queryFn: async () => {
      const res = await fetch(`/api/assets-registry/public/qr/${encodeURIComponent(assetCode)}`);
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || 'ไม่พบข้อมูลครุภัณฑ์');
      }
      return (await res.json()) as PublicAssetQrResponse;
    },
  });

  if (query.isLoading) {
    return (
      <div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="w-full max-w-lg h-96 rounded-[28px] bg-white dark:bg-slate-900 animate-pulse shadow-xl" />
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-[28px] bg-white dark:bg-slate-900 p-6 text-center space-y-3 shadow-xl border border-rose-200">
          <Package className="w-12 h-12 mx-auto text-rose-500" />
          <h1 className="text-base font-black text-slate-900 dark:text-white">
            ไม่พบข้อมูลครุภัณฑ์ในฐานข้อมูล
          </h1>
          <p className="text-xs text-slate-500">
            {query.error instanceof Error ? query.error.message : `รหัส: ${assetCode}`}
          </p>
          <a
            href="/"
            className="inline-block px-4 py-2 rounded-full bg-indigo-600 text-white text-xs font-black"
          >
            กลับเข้าสู่ระบบ KRUPOCK.COM
          </a>
        </div>
      </div>
    );
  }

  const d = query.data;
  const a = d.asset;
  const photos = (a.images || []).filter(Boolean);
  const currentPhoto = photos[photoIdx] || photos[0] || '';

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-950 via-slate-900 to-blue-950 flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-xl rounded-[28px] bg-white dark:bg-slate-900 shadow-2xl overflow-hidden border border-indigo-200/50 text-xs animate-popup-spring">
        {/* School Official Banner */}
        <div className="bg-gradient-to-r from-indigo-700 via-blue-700 to-violet-700 text-white p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10.5px] font-black">
              <QrCode className="w-3.5 h-3.5" /> ทะเบียนครุภัณฑ์ออนไลน์ (QR Verified)
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-400/25 text-emerald-100 font-black text-[10.5px]">
              {a.assetStatus}
            </span>
          </div>
          <div className="flex items-center gap-2 mt-2">
            <School className="w-5 h-5 text-amber-300 shrink-0" />
            <div className="text-[11px] font-bold text-white/90">
              {d.schoolName} · {d.affiliation} (สพฐ. {d.schoolCodeObec})
            </div>
          </div>
          <h1 className="text-lg font-black mt-1 leading-snug">
            {a.assetName} {a.modelBrand ? `(${a.modelBrand})` : ''}
          </h1>
          <div className="font-mono text-amber-200 font-bold mt-0.5">รหัสครุภัณฑ์: {a.assetCode}</div>
        </div>

        <div className="p-5 space-y-4">
          {/* Photo Carousel */}
          <div className="relative rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 h-56 flex items-center justify-center overflow-hidden">
            {currentPhoto ? (
              <img src={currentPhoto} alt={a.assetName} className="w-full h-full object-contain" />
            ) : (
              <div className="text-slate-400 text-center space-y-1">
                <Package className="w-10 h-10 mx-auto opacity-50" />
                <div>ไม่มีรูปภาพประกอบ</div>
              </div>
            )}
            {photos.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => setPhotoIdx((i) => (i - 1 + photos.length) % photos.length)}
                  className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setPhotoIdx((i) => (i + 1) % photos.length)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 border border-slate-200 dark:border-slate-700">
              <div className="text-[10.5px] text-slate-500 font-bold flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-rose-500" /> สถานที่ตั้ง
              </div>
              <div className="font-black text-slate-900 dark:text-white mt-0.5">{a.assetLocation || '-'}</div>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 border border-slate-200 dark:border-slate-700">
              <div className="text-[10.5px] text-slate-500 font-bold flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-indigo-500" /> ผู้รับผิดชอบ
              </div>
              <div className="font-black text-slate-900 dark:text-white mt-0.5">{a.assetCustodian || '-'}</div>
            </div>
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 p-3 border border-emerald-200 dark:border-emerald-800">
              <div className="text-[10.5px] text-emerald-700 dark:text-emerald-300 font-bold">มูลค่าราคาทุน</div>
              <div className="text-sm font-black text-emerald-800 dark:text-emerald-200 font-mono">
                {(Number(a.assetPrice) || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿
              </div>
            </div>
            <div className="rounded-xl bg-indigo-50 dark:bg-indigo-950/40 p-3 border border-indigo-200 dark:border-indigo-800">
              <div className="text-[10.5px] text-indigo-700 dark:text-indigo-300 font-bold">
                มูลค่าสุทธิตามบัญชี (อายุ {d.depreciation.usefulLife} ปี)
              </div>
              <div className="text-sm font-black text-indigo-800 dark:text-indigo-200 font-mono">
                {d.depreciation.latestNetBookValue.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/40 p-3 border border-slate-200 dark:border-slate-800 space-y-1">
            <div><b>ประเภท:</b> {a.assetType || '-'}</div>
            <div><b>วันที่ได้มา:</b> {a.assetAcquisitionDate || '-'} ({a.purchaseFundType || 'เงินงบประมาณ'})</div>
            <div><b>คุณลักษณะ:</b> {a.specifications || '-'}</div>
            {d.latestInspection && (
              <div className="pt-1 text-emerald-700 dark:text-emerald-300 font-bold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                ตรวจนับล่าสุด {d.latestInspection.date}: {d.latestInspection.status} (โดย {d.latestInspection.inspector})
              </div>
            )}
          </div>

          <div className="text-center pt-1">
            <a
              href="/procurement/assets"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black shadow-sm"
            >
              เข้าสู่ระบบทะเบียนครุภัณฑ์ KRUPOCK.COM
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
