import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { hasPermission } from '@obec/shared';
import { CheckCircle2, FileSpreadsheet, PackageCheck, QrCode, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/apiClient';

interface ProcurementDto {
  id: string;
  poNumber: string;
  memoSeries: string;
  orderSeries: string;
  bookVolume: string;
  pageRange: string;
  egpProjectNo: string;
  title: string;
  vendorName: string;
  totalAmount: number;
  workflowStatus: string;
}

interface AssetDto {
  id: string;
  assetCode: string;
  name: string;
  category: string;
  location: string;
  custodianName: string;
  totalValue: number;
  qrPayload: string;
  conditionStatus: string;
}

export const ProcurementAssetPage: React.FC<{ initialRoute: string }> = ({ initialRoute }) => {
  const { effectiveRole } = useAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'requests' | 'assets'>(() =>
    initialRoute.includes('assets') ? 'assets' : 'requests'
  );
  const [qrModalAsset, setQrModalAsset] = useState<AssetDto | null>(null);
  const [poNumber, setPoNumber] = useState('4/2570');
  const [title, setTitle] = useState('');
  const [vendorName, setVendorName] = useState('หจก. เทพฐานะกิจ กรุ๊ป');
  const [amount, setAmount] = useState('4500');

  useEffect(() => {
    if (initialRoute.includes('assets')) setTab('assets');
    else if (initialRoute.includes('requests')) setTab('requests');
  }, [initialRoute]);

  const { data, isLoading } = useQuery({
    queryKey: ['procurement-overview'],
    queryFn: () =>
      apiRequest<{
        ok: boolean;
        procurements: ProcurementDto[];
        assets: AssetDto[];
      }>('/procurement/overview'),
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/procurement/requests/${id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ decision: 'APPROVED' }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['procurement-overview'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
  });

  const createReqMutation = useMutation({
    mutationFn: () =>
      apiRequest('/procurement/requests', {
        method: 'POST',
        body: JSON.stringify({
          poNumber,
          title,
          vendorName,
          budgetSource: 'เงินอุดหนุนรายหัว',
          itemsJson: [
            {
              itemName: title,
              specification: `ตามคำขอ ${poNumber}`,
              qty: 1,
              unit: 'ชุด',
              unitPrice: Number(amount) || 0,
            },
          ],
          committeeJson: {
            specMaker: 'นางสาวเสาวนีย์ เทพคำ',
            inspectorChair: 'นางสาวอนุสรา อนันต์',
            inspectors: ['นางสาวอนุสรา อนันต์'],
          },
        }),
      }),
    onSuccess: () => {
      setTitle('');
      void qc.invalidateQueries({ queryKey: ['procurement-overview'] });
    },
  });

  const auditAssetMutation = useMutation({
    mutationFn: (assetId: string) =>
      apiRequest(`/procurement/assets/${assetId}/tx`, {
        method: 'POST',
        body: JSON.stringify({ txType: 'AUDIT', note: 'ตรวจนับพัสดุผ่าน QR สำเร็จ' }),
      }),
    onSuccess: () => {
      setQrModalAsset(null);
      void qc.invalidateQueries({ queryKey: ['procurement-overview'] });
    },
  });

  if (isLoading || !data) {
    return <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />;
  }

  const canApprove = hasPermission(effectiveRole, 'PROCUREMENT', 'approve');

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-200 text-[11px] font-bold">
            เสาหลักที่ 3 · งานพัสดุและครุภัณฑ์ (โรงเรียนบ้านหาดเค็ด v3.0)
          </span>
          <h1 className="text-lg sm:text-xl font-extrabold mt-1">
            ระบบจัดซื้อจัดจ้าง พ.ร.บ. 2560 &amp; ครุภัณฑ์รหัส "หค."
          </h1>
        </div>
        <div className="flex gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold">
          <button
            type="button"
            onClick={() => setTab('requests')}
            className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer ${
              tab === 'requests' ? 'bg-white dark:bg-slate-900 shadow-2xs text-amber-700' : 'text-slate-500'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> จัดซื้อ &amp; e-GP ({data.procurements.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('assets')}
            className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer ${
              tab === 'assets' ? 'bg-white dark:bg-slate-900 shadow-2xs text-amber-700' : 'text-slate-500'
            }`}
          >
            <QrCode className="w-3.5 h-3.5" /> ครุภัณฑ์ หค. &amp; QR ({data.assets.length})
          </button>
        </div>
      </div>

      {tab === 'requests' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (title.trim()) createReqMutation.mutate();
            }}
            className="lg:col-span-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs h-fit"
          >
            <h2 className="text-sm font-extrabold flex items-center gap-1.5">
              <PackageCheck className="w-4 h-4 text-amber-600" /> ขอจัดซื้อจัดจ้างใหม่
            </h2>
            <input value={poNumber} onChange={(e) => setPoNumber(e.target.value)} placeholder="เลขใบสั่งซื้อ เช่น 4/2570" className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2" />
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="ชื่อรายการ / โครงการ" required className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2" />
            <input value={vendorName} onChange={(e) => setVendorName(e.target.value)} placeholder="ผู้ขาย/ร้านค้า" className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2" />
            <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="วงเงิน (บาท)" className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2" />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer">
              ส่งคำขอจัดซื้อเข้าสู่คิว
            </button>
          </form>

          <div className="lg:col-span-8 space-y-3">
            {data.procurements.map((p) => (
              <div
                key={p.id}
                className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono font-bold">PO {p.poNumber}</span>
                    <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 font-bold">
                      e-GP: {p.egpProjectNo || '-'}
                    </span>
                    <span className="text-slate-400">เล่ม {p.bookVolume} น.{p.pageRange}</span>
                  </div>
                  <div className="text-sm font-extrabold">{p.title}</div>
                  <div className="text-xs text-slate-500">{p.vendorName}</div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right tabular-nums">
                    <div className="text-base font-extrabold">{p.totalAmount.toLocaleString()} ฿</div>
                    <div className="text-[11px] font-bold text-indigo-600">{p.workflowStatus}</div>
                  </div>
                  {canApprove && p.workflowStatus === 'PENDING_APPROVAL' && (
                    <button
                      type="button"
                      onClick={() => approveMutation.mutate(p.id)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> อนุมัติ
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'assets' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {data.assets.map((a) => (
            <div key={a.id} className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-amber-700 dark:text-amber-300">{a.assetCode}</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10.5px] font-bold">
                  {a.conditionStatus}
                </span>
              </div>
              <div className="text-sm font-extrabold">{a.name}</div>
              <div className="text-xs text-slate-500">
                ที่ตั้ง: {a.location} · ผู้ดูแล: {a.custodianName}
              </div>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <span className="text-sm font-extrabold tabular-nums">{a.totalValue.toLocaleString()} ฿</span>
                <button
                  type="button"
                  onClick={() => setQrModalAsset(a)}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5" /> QR Tag &amp; ตรวจนับ
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* QR Code Label Modal */}
      {qrModalAsset && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-5 space-y-4 border border-slate-200 dark:border-slate-800 text-center">
            <div className="flex justify-between items-center">
              <span className="text-sm font-extrabold">QR Label ครุภัณฑ์ KRUPOCK.COM</span>
              <button type="button" onClick={() => setQrModalAsset(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
              <QrCode className="w-24 h-24 mx-auto text-slate-900 dark:text-white" />
              <div className="font-mono text-xs font-bold">{qrModalAsset.assetCode}</div>
              <div className="text-xs">{qrModalAsset.name}</div>
              <div className="text-[11px] text-slate-500">{qrModalAsset.qrPayload}</div>
            </div>
            <button
              type="button"
              onClick={() => auditAssetMutation.mutate(qrModalAsset.id)}
              className="w-full py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
            >
              บันทึกตรวจนับพบพัสดุใช้งานปกติ
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
