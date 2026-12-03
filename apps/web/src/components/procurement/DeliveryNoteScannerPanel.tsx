import React, { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { formatThaiMoney, hasPermission, thaiBahtText, toThaiDigits } from '@obec/shared';
import {
  Camera,
  CheckCircle2,
  Download,
  FileText,
  Plus,
  Printer,
  ScanLine,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  apiRequest,
  downloadAuthorizedFile,
  openAuthorizedPrintWindow,
} from '../../lib/apiClient';
import {
  getSavedGeminiKey,
  type ProcurementItemLineDto,
  type ProcurementProjectDto,
  readFileAsDataUrl,
} from './procurementTypes';

interface DeliveryNoteScannerPanelProps {
  projects: ProcurementProjectDto[];
  selectedProjectId: string;
  onSelectProjectId: (id: string) => void;
  onOpenSpecPreview: (project: ProcurementProjectDto, itemsPerPage: number) => void;
}

export const DeliveryNoteScannerPanel: React.FC<DeliveryNoteScannerPanelProps> = ({
  projects,
  selectedProjectId,
  onSelectProjectId,
  onOpenSpecPreview,
}) => {
  const { effectiveRole } = useAuth();
  const qc = useQueryClient();
  const canUpdate = hasPermission(effectiveRole, 'PROCUREMENT', 'update');

  const selectedProject =
    projects.find((p) => p.id === selectedProjectId) || projects[0] || null;

  const [imageData, setImageData] = useState('');
  const [mimeType, setMimeType] = useState('image/jpeg');
  const [rawText, setRawText] = useState('');
  const [scanStatus, setScanStatus] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [vendorTaxId, setVendorTaxId] = useState('');
  const [items, setItems] = useState<ProcurementItemLineDto[]>([]);
  const [itemsPerPage, setItemsPerPage] = useState(8);

  useEffect(() => {
    if (selectedProject) {
      setVendorName(selectedProject.vendorName || '');
      setVendorTaxId(selectedProject.vendorTaxId || '');
      setItems(selectedProject.itemsJson.map((i) => ({ ...i })));
    }
  }, [selectedProject?.id]);

  const scanMutation = useMutation({
    mutationFn: () =>
      apiRequest<{
        ok: boolean;
        mode: string;
        result: {
          vendorName: string;
          vendorTaxId: string;
          vendorAddress: string;
          vendorPhone: string;
          summaryNote: string;
          items: ProcurementItemLineDto[];
        };
      }>('/procurement/ai/scan-delivery-note', {
        method: 'POST',
        body: JSON.stringify({
          imageBase64: imageData || undefined,
          mimeType,
          rawText,
          apiKey: getSavedGeminiKey() || undefined,
        }),
      }),
    onSuccess: (res) => {
      if (res.result.vendorName) setVendorName(res.result.vendorName);
      if (res.result.vendorTaxId) setVendorTaxId(res.result.vendorTaxId);
      setItems(res.result.items || []);
      setScanStatus(
        `${res.mode === 'gemini-vision' ? 'Gemini Vision' : 'โหมดวิเคราะห์ข้อความ'}: ${res.result.summaryNote}`
      );
    },
  });

  const saveItemsMutation = useMutation({
    mutationFn: () => {
      if (!selectedProject) throw new Error('กรุณาเลือกโครงการก่อนบันทึก');
      return apiRequest(`/procurement/projects/${selectedProject.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          vendorName: vendorName || selectedProject.vendorName,
          vendorTaxId,
          itemsJson: items.filter((i) => i.itemName.trim()),
        }),
      });
    },
    onSuccess: () => {
      setScanStatus('อัปเดตตารางรายการสินค้าเข้าโครงการเรียบร้อย (TH Sarabun เลขไทย + แบ่งหน้าอัตโนมัติ)');
      void qc.invalidateQueries({ queryKey: ['procurement-projects'] });
      void qc.invalidateQueries({ queryKey: ['procurement-overview'] });
    },
  });

  const grandTotal = items.reduce((s, r) => s + (Number(r.qty) || 0) * (Number(r.unitPrice) || 0), 0);
  const needsTwoPages = items.length > itemsPerPage;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left: Photo / Receipt Upload & Pagination Settings */}
      <div className="lg:col-span-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs h-fit">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold flex items-center gap-1.5">
            <ScanLine className="w-4 h-4 text-amber-600" />
            ส่วนที่ 2 · สแกนใบส่งสินค้าเข้าตาราง Doc
          </h2>
          <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-bold text-[10px]">
            TH Sarabun เลขไทย
          </span>
        </div>

        <label className="block space-y-1">
          <span className="font-bold">เลือกโครงการที่จะนำตารางสินค้าไปใส่</span>
          <select
            value={selectedProject?.id || ''}
            onChange={(e) => onSelectProjectId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                #{p.sequenceNo || 1} · PO {p.poNumber} — {p.title}
              </option>
            ))}
          </select>
        </label>

        <label className="block border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-4 text-center cursor-pointer hover:border-amber-500 transition">
          {imageData ? (
            <img src={imageData} alt="Delivery note preview" className="max-h-44 mx-auto rounded-lg object-contain" />
          ) : (
            <div className="space-y-1 text-slate-500">
              <Camera className="w-7 h-7 mx-auto text-amber-600" />
              <div className="font-bold">ถ่ายรูป / อัปโหลดใบส่งสินค้าจากร้านค้า</div>
              <div className="text-[11px]">AI จะแยกรายการ จำนวน ราคา ลง 5 คอลัมน์อัตโนมัติ</div>
            </div>
          )}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const res = await readFileAsDataUrl(file);
              setImageData(res.dataUrl);
              setMimeType(res.mimeType);
            }}
          />
        </label>

        <textarea
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          rows={3}
          placeholder="หรือวางข้อความรายการจากบิลร้านค้า (เช่น กระดาษ A4 10 รีม 125.00)"
          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 p-2.5"
        />

        <button
          type="button"
          disabled={scanMutation.isPending || (!imageData && !rawText.trim())}
          onClick={() => scanMutation.mutate()}
          className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Sparkles className="w-4 h-4" />
          {scanMutation.isPending ? 'AI กำลังอ่านใบส่งสินค้า...' : 'AI สแกนใบส่งสินค้าลงตาราง'}
        </button>

        <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 space-y-1.5">
          <div className="font-extrabold text-amber-900 dark:text-amber-200">
            กฎการแบ่งหน้า A4 คงตำแหน่งหัวเรื่อง 100%
          </div>
          <div className="flex items-center justify-between">
            <span>จำนวนรายการสูงสุดในหน้า 1:</span>
            <input
              type="number"
              min={4}
              max={20}
              value={itemsPerPage}
              onChange={(e) => setItemsPerPage(Number(e.target.value) || 8)}
              className="w-14 rounded-lg border border-amber-300 bg-white dark:bg-slate-900 px-2 py-1 text-center font-bold"
            />
          </div>
          <div className="text-[11px] text-slate-600 dark:text-slate-300">
            สถานะตารางปัจจุบัน:{' '}
            {needsTwoPages ? (
              <strong className="text-indigo-600">
                แยกเป็น 2 หน้าอัตโนมัติ (หน้า 1 = {itemsPerPage} รายการ · หน้า 2 = {items.length - itemsPerPage} รายการ) + ตัดหัวข้อถัดไปขึ้นหน้าใหม่ทันที
              </strong>
            ) : (
              <strong className="text-emerald-700">พอดีภายใน 1 หน้า ({items.length}/{itemsPerPage} รายการ)</strong>
            )}
          </div>
        </div>

        {scanStatus && (
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 text-[11px] font-bold">
            {scanStatus}
          </div>
        )}
      </div>

      {/* Right: 5-Column Sarabun Items Editor & Direct DOCX/PDF Export */}
      <div className="lg:col-span-8 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold">
              ตารางรายการพัสดุ 5 คอลัมน์ (รูปแบบ TH SarabunIT๙ · เลขไทยทั้งหมด)
            </h3>
            <div className="text-slate-500 text-[11px]">
              รวม {toThaiDigits(items.length)} รายการ · ยอดสุทธิ {formatThaiMoney(grandTotal, true)} บาท ({thaiBahtText(grandTotal)})
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() =>
                setItems([
                  ...items,
                  { itemName: '', specification: '', brandModel: '', qty: 1, unit: 'ชิ้น', unitPrice: 0 },
                ])
              }
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> เพิ่มรายการ
            </button>
            {canUpdate && selectedProject && (
              <button
                type="button"
                disabled={saveItemsMutation.isPending}
                onClick={() => saveItemsMutation.mutate()}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> บันทึกเข้าโครงการ
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input
            value={vendorName}
            onChange={(e) => setVendorName(e.target.value)}
            placeholder="ชื่อร้านค้า/ผู้ขายจากใบส่งของ"
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2"
          />
          <input
            value={vendorTaxId}
            onChange={(e) => setVendorTaxId(e.target.value)}
            placeholder="เลขประจำตัวผู้เสียภาษี 13 หลัก"
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2"
          />
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 dark:bg-slate-800/70 font-bold">
              <tr>
                <th className="p-2 text-center w-14">ลำดับที่</th>
                <th className="p-2">รายการ / คุณลักษณะเฉพาะ</th>
                <th className="p-2 text-center w-20">จำนวน</th>
                <th className="p-2 text-center w-20">หน่วย</th>
                <th className="p-2 text-right w-28">ราคาต่อหน่วย</th>
                <th className="p-2 text-right w-28">จำนวนเงิน (ไทย)</th>
                <th className="p-2 w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {items.map((it, idx) => {
                const lineTotal = (Number(it.qty) || 0) * (Number(it.unitPrice) || 0);
                const isPage2Start = idx === itemsPerPage;
                return (
                  <React.Fragment key={idx}>
                    {isPage2Start && (
                      <tr className="bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-200 font-bold">
                        <td colSpan={7} className="p-2 text-center text-[11px]">
                          --- ขึ้นแผ่นที่ ๒ แยกหน้าอัตโนมัติ (คงตำแหน่งหัวเรื่องอื่นเดิม 100%) ---
                        </td>
                      </tr>
                    )}
                    <tr>
                      <td className="p-2 text-center font-bold">{toThaiDigits(idx + 1)}</td>
                      <td className="p-2 space-y-1">
                        <input
                          value={it.itemName}
                          onChange={(e) => {
                            const next = [...items];
                            next[idx] = { ...next[idx], itemName: e.target.value };
                            setItems(next);
                          }}
                          placeholder="ชื่อสินค้า"
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 font-semibold"
                        />
                        <input
                          value={it.specification}
                          onChange={(e) => {
                            const next = [...items];
                            next[idx] = { ...next[idx], specification: e.target.value };
                            setItems(next);
                          }}
                          placeholder="คุณลักษณะ/ยี่ห้อ/ขนาด"
                          className="w-full rounded-lg border border-slate-100 dark:border-slate-800 px-2 py-1 text-[11px] text-slate-500"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          value={it.qty}
                          onChange={(e) => {
                            const next = [...items];
                            next[idx] = { ...next[idx], qty: Number(e.target.value) || 1 };
                            setItems(next);
                          }}
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-center"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          value={it.unit}
                          onChange={(e) => {
                            const next = [...items];
                            next[idx] = { ...next[idx], unit: e.target.value };
                            setItems(next);
                          }}
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-center"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          value={it.unitPrice}
                          onChange={(e) => {
                            const next = [...items];
                            next[idx] = { ...next[idx], unitPrice: Number(e.target.value) || 0 };
                            setItems(next);
                          }}
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-right"
                        />
                      </td>
                      <td className="p-2 text-right font-bold tabular-nums">
                        {formatThaiMoney(lineTotal, true)}
                      </td>
                      <td className="p-2 text-center">
                        <button
                          type="button"
                          onClick={() => setItems(items.filter((_, i) => i !== idx))}
                          className="text-rose-500 hover:text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        {selectedProject && (
          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => onOpenSpecPreview(selectedProject, itemsPerPage)}
              className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" /> ดูตัวอย่างแบ่งหน้า A4
            </button>
            <button
              type="button"
              onClick={() =>
                void downloadAuthorizedFile(
                  `/procurement/projects/${selectedProject.id}/export/docx?mode=SPEC_AND_ITEMS_DOC&useThai=true&itemsPerPage=${itemsPerPage}`,
                  `Items_${selectedProject.poNumber}.docx`
                )
              }
              className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> ส่งออก .DOCX (Sarabun เลขไทย)
            </button>
            <button
              type="button"
              onClick={() =>
                void openAuthorizedPrintWindow(
                  `/procurement/projects/${selectedProject.id}/export/pdf-html?mode=SPEC_AND_ITEMS_DOC&useThai=true&itemsPerPage=${itemsPerPage}`
                )
              }
              className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> พิมพ์ / บันทึก PDF A4
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
