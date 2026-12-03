import React, { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { formatThaiMoney, hasPermission, thaiBahtText, toThaiDigits } from '@obec/shared';
import {
  CheckCircle2,
  Download,
  FileCheck2,
  Printer,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  apiRequest,
  downloadAuthorizedFile,
  openAuthorizedPrintWindow,
} from '../../lib/apiClient';
import {
  getSavedGeminiKey,
  type PoTemplateDto,
  type ProcurementProjectDto,
} from './procurementTypes';

interface PoWebAdapterPanelProps {
  projects: ProcurementProjectDto[];
  poTemplates: PoTemplateDto[];
  selectedProjectId: string;
  onSelectProjectId: (id: string) => void;
  onOpenPoPreview: (project: ProcurementProjectDto) => void;
}

export const PoWebAdapterPanel: React.FC<PoWebAdapterPanelProps> = ({
  projects,
  poTemplates,
  selectedProjectId,
  onSelectProjectId,
  onOpenPoPreview,
}) => {
  const { effectiveRole } = useAuth();
  const qc = useQueryClient();
  const canUpdate = hasPermission(effectiveRole, 'PROCUREMENT', 'update');

  const selectedProject =
    projects.find((p) => p.id === selectedProjectId) || projects[0] || null;
  const activeTemplate = poTemplates[0];

  const [pastedWebText, setPastedWebText] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [vendorTaxId, setVendorTaxId] = useState('');
  const [vendorAddress, setVendorAddress] = useState('');
  const [vendorPhone, setVendorPhone] = useState('');
  const [egpProjectNo, setEgpProjectNo] = useState('');
  const [egpContractControlNo, setEgpContractControlNo] = useState('');
  const [deliveryDays, setDeliveryDays] = useState(5);
  const [poCustomBody, setPoCustomBody] = useState('');
  const [replacedKeywords, setReplacedKeywords] = useState<
    Array<{ key: string; labelTh: string; value: string }>
  >([]);
  const [adapterNotice, setAdapterNotice] = useState('');

  useEffect(() => {
    if (selectedProject) {
      setPastedWebText(selectedProject.poWebSourceText || '');
      setVendorName(selectedProject.vendorName || '');
      setVendorTaxId(selectedProject.vendorTaxId || '');
      setVendorAddress(selectedProject.vendorAddress || 'อำเภอภูเพียง จังหวัดน่าน');
      setVendorPhone(selectedProject.vendorPhone || '');
      setEgpProjectNo(selectedProject.egpProjectNo || '');
      setEgpContractControlNo(selectedProject.egpContractControlNo || '');
      setDeliveryDays(selectedProject.deliveryDays || 5);
      setPoCustomBody(
        selectedProject.poCustomBody ||
          'ผู้ขายตกลงขายและส่งมอบพัสดุตามรายละเอียดคุณลักษณะเฉพาะแนบท้ายถูกต้องครบถ้วน'
      );
    }
  }, [selectedProject?.id]);

  const adaptMutation = useMutation({
    mutationFn: () =>
      apiRequest<{
        ok: boolean;
        mode: string;
        adapted: {
          vendorName?: string;
          vendorTaxId?: string;
          vendorAddress?: string;
          vendorPhone?: string;
          egpProjectNo?: string;
          egpContractControlNo?: string;
          deliveryDays?: number;
          poCustomBody: string;
          replacedKeywords: Array<{ key: string; labelTh: string; value: string }>;
        };
      }>('/procurement/ai/adapt-web-po', {
        method: 'POST',
        body: JSON.stringify({
          pastedWebText,
          baseTemplateBody: activeTemplate?.templateBody,
          apiKey: getSavedGeminiKey() || undefined,
        }),
      }),
    onSuccess: (res) => {
      const a = res.adapted;
      if (a.vendorName) setVendorName(a.vendorName);
      if (a.vendorTaxId) setVendorTaxId(a.vendorTaxId);
      if (a.vendorAddress) setVendorAddress(a.vendorAddress);
      if (a.vendorPhone) setVendorPhone(a.vendorPhone);
      if (a.egpProjectNo) setEgpProjectNo(a.egpProjectNo);
      if (a.egpContractControlNo) setEgpContractControlNo(a.egpContractControlNo);
      if (a.deliveryDays) setDeliveryDays(a.deliveryDays);
      if (a.poCustomBody) setPoCustomBody(a.poCustomBody);
      setReplacedKeywords(a.replacedKeywords || []);
      setAdapterNotice(
        `ปรับข้อความลงเทมเพลต สพฐ. สำเร็จ (${res.mode === 'gemini-vision' ? 'Gemini AI' : 'Smart Keyword Adapter'}) — เปลี่ยนเฉพาะคีย์เวิร์ดสำคัญ คงตำแหน่ง 100%`
      );
    },
  });

  const savePoMutation = useMutation({
    mutationFn: () => {
      if (!selectedProject) throw new Error('กรุณาเลือกโครงการ');
      return apiRequest(`/procurement/projects/${selectedProject.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          vendorName,
          vendorTaxId,
          vendorAddress,
          vendorPhone,
          egpProjectNo,
          egpContractControlNo,
          deliveryDays,
          poCustomBody,
          poWebSourceText: pastedWebText,
          egpStep: 'PO_ISSUED',
        }),
      });
    },
    onSuccess: () => {
      setAdapterNotice('บันทึกข้อมูลใบสั่งซื้อ (PO) ลงโครงการเรียบร้อย พร้อมส่งออก .DOCX / PDF แล้ว');
      void qc.invalidateQueries({ queryKey: ['procurement-projects'] });
      void qc.invalidateQueries({ queryKey: ['procurement-overview'] });
    },
  });

  const totalAmount = selectedProject?.totalAmount || 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left: Paste from Web / e-GP Portal */}
      <div className="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs h-fit">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold flex items-center gap-1.5">
            <Wand2 className="w-4 h-4 text-amber-600" />
            ส่วนที่ 3 · วางข้อความจากเน็ต/e-GP ลงเทมเพลต สพฐ.
          </h2>
          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
            Fixed 100%
          </span>
        </div>

        <label className="block space-y-1">
          <span className="font-bold">เลือกโครงการที่จะทำใบสั่งซื้อ (PO)</span>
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

        <div className="space-y-1">
          <span className="font-bold">วางข้อความที่ก๊อปปี้มาจากเว็บ / หน้าร้านค้า / e-GP</span>
          <textarea
            value={pastedWebText}
            onChange={(e) => setPastedWebText(e.target.value)}
            rows={6}
            placeholder="ตัวอย่าง: ห้างหุ้นส่วนจำกัด น่านสมบูรณ์ เลขผู้เสียภาษี 0553500012345 โทร 054-710123 โครงการ 69129488111 เลขคุมสัญญา 691214420999 ส่งมอบภายใน 7 วัน รับประกันศูนย์ 1 ปี..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 p-3 leading-relaxed"
          />
        </div>

        <button
          type="button"
          disabled={adaptMutation.isPending || !pastedWebText.trim()}
          onClick={() => adaptMutation.mutate()}
          className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Sparkles className="w-4 h-4" />
          {adaptMutation.isPending ? 'กำลังสกัดคีย์เวิร์ดเข้าแบบ สพฐ...' : 'ปรับข้อความเฉพาะคีย์เวิร์ดลงเทมเพลต สพฐ.'}
        </button>

        {replacedKeywords.length > 0 && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 space-y-1.5">
            <div className="font-bold text-amber-800 dark:text-amber-300">
              คีย์เวิร์ดที่แทนลงตำแหน่งแม่แบบแล้ว:
            </div>
            <div className="flex flex-wrap gap-1.5">
              {replacedKeywords.map((kw, i) => (
                <span key={i} className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-amber-300 text-[11px]">
                  <strong>{kw.labelTh}:</strong> {kw.value}
                </span>
              ))}
            </div>
          </div>
        )}

        {adapterNotice && (
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 text-[11px] font-bold">
            {adapterNotice}
          </div>
        )}
      </div>

      {/* Right: OBEC Standard Fixed-Position PO Template Editor & Live A4 View */}
      <div className="lg:col-span-7 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold flex items-center gap-1.5">
              <FileCheck2 className="w-4 h-4 text-emerald-600" />
              แบบฟอร์มใบสั่งซื้อ สพฐ. (คงโครงสร้างและตำแหน่งเดิม 100%)
            </h3>
            <p className="text-[11px] text-slate-500">
              อ้างอิงแม่แบบ: {activeTemplate?.name || 'มาตรฐานใบสั่งซื้อ สพฐ.'}
            </p>
          </div>
          {canUpdate && selectedProject && (
            <button
              type="button"
              disabled={savePoMutation.isPending}
              onClick={() => savePoMutation.mutate()}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> บันทึก PO ลงโครงการ
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label className="space-y-1">
            <span className="font-bold">ผู้ขาย / ร้านค้า</span>
            <input value={vendorName} onChange={(e) => setVendorName(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5" />
          </label>
          <label className="space-y-1">
            <span className="font-bold">เลขประจำตัวผู้เสียภาษี (13 หลัก)</span>
            <input value={vendorTaxId} onChange={(e) => setVendorTaxId(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5" />
          </label>
          <label className="space-y-1">
            <span className="font-bold">เลขโครงการ e-GP</span>
            <input value={egpProjectNo} onChange={(e) => setEgpProjectNo(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5" />
          </label>
          <label className="space-y-1">
            <span className="font-bold">เลขคุมสัญญา e-GP / ส่งมอบ (วัน)</span>
            <div className="flex gap-1.5">
              <input value={egpContractControlNo} onChange={(e) => setEgpContractControlNo(e.target.value)} className="w-2/3 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5" />
              <input type="number" value={deliveryDays} onChange={(e) => setDeliveryDays(Number(e.target.value) || 5)} className="w-1/3 rounded-xl border border-slate-200 dark:border-slate-700 px-2 py-1.5 text-center" />
            </div>
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="font-bold">ข้อความเฉพาะเพิ่มเติมในใบสั่งซื้อ (ปรับตามร้านค้า/เงื่อนไขสินค้า)</span>
            <textarea
              value={poCustomBody}
              onChange={(e) => setPoCustomBody(e.target.value)}
              rows={2}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 p-2.5"
            />
          </label>
        </div>

        {/* Visual Fixed OBEC Preview Card */}
        <div
          className="rounded-xl border border-slate-300 bg-white text-black p-5 space-y-2 shadow-xs"
          style={{ fontFamily: "'TH SarabunIT๙', 'TH SarabunPSK', 'Sarabun', serif", fontSize: '15pt', lineHeight: 1.45 }}
        >
          <div className="text-center font-bold text-lg">
            ใบสั่งซื้อเลขที่ {toThaiDigits(selectedProject?.poNumber || '-')}
          </div>
          <div>
            <strong>เลขที่โครงการ e-GP:</strong>{' '}
            <span className="bg-amber-100 px-1 rounded">{toThaiDigits(egpProjectNo || '-')}</span>
            {'   '}
            <strong>เลขคุมสัญญา:</strong>{' '}
            <span className="bg-amber-100 px-1 rounded">{toThaiDigits(egpContractControlNo || '-')}</span>
          </div>
          <div>
            <strong>ผู้ขาย:</strong>{' '}
            <span className="bg-rose-100 px-1 rounded">{vendorName}</span> (เลขผู้เสียภาษี{' '}
            <span className="bg-rose-100 px-1 rounded">{toThaiDigits(vendorTaxId || '-')}</span>)
          </div>
          <p>
            ตามที่ <span className="bg-rose-100 px-1 rounded">{vendorName}</span> ได้เสนอราคา{' '}
            <span className="bg-amber-100 px-1 rounded">{selectedProject?.title}</span> เป็นจำนวนเงินทั้งสิ้น{' '}
            <strong>{formatThaiMoney(totalAmount, true)} บาท</strong> ({thaiBahtText(totalAmount)})
          </p>
          <p className="bg-sky-50 border-l-4 border-sky-500 pl-2.5 py-1">{toThaiDigits(poCustomBody)}</p>
          <div className="text-sm text-slate-700 pt-1">
            ๑. ส่งมอบสิ่งของภายใน <strong>{toThaiDigits(deliveryDays)}</strong> วัน นับถัดจากวันลงนามในใบสั่งซื้อ · ค่าปรับร้อยละ ๐.๒๐ ต่อวัน
          </div>
        </div>

        {selectedProject && (
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => onOpenPoPreview(selectedProject)}
              className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white font-bold cursor-pointer"
            >
              ดูหน้า A4 ใบสั่งซื้อเต็มฉบับ
            </button>
            <button
              type="button"
              onClick={() =>
                void downloadAuthorizedFile(
                  `/procurement/projects/${selectedProject.id}/export/docx?mode=PO_OBEC_TEMPLATE&useThai=true`,
                  `PO_${selectedProject.poNumber}.docx`
                )
              }
              className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> ส่งออกใบสั่งซื้อ (.docx)
            </button>
            <button
              type="button"
              onClick={() =>
                void openAuthorizedPrintWindow(
                  `/procurement/projects/${selectedProject.id}/export/pdf-html?mode=PO_OBEC_TEMPLATE&useThai=true`
                )
              }
              className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> พิมพ์ / บันทึก PDF ใบสั่งซื้อ
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
