import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileCode2,
  FileSpreadsheet,
  Globe,
  Loader2,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/apiClient';

export interface ParsedEgpBiddingProjectDto {
  egpProjectNo: string;
  title: string;
  fiscalYear: string;
  method: 'SPECIFIC' | 'E_BIDDING' | 'SELECTION' | 'E_MARKET';
  methodLabelTh: string;
  announceType: string;
  deptName: string;
  deptSubName: string;
  budgetAmount: number;
  contractAmount: number;
  vendorName: string;
  vendorTaxId: string;
  contractNo: string;
  contractDateTh: string;
  announceDateTh: string;
  projectStatus: string;
  sourceFormat: 'EGP_CSV' | 'OCDS_JSON' | 'EGP_RSS_XML' | 'EGP_TEXT';
  officialEgpUrl: string;
  items: Array<{
    itemName: string;
    specification: string;
    brandModel: string;
    qty: number;
    unit: string;
    unitPrice: number;
  }>;
}

interface EgpBiddingFileModalProps {
  open: boolean;
  onClose: () => void;
  onImportProjectToForm: (proj: ParsedEgpBiddingProjectDto) => void;
}

const SAMPLE_EGP_CSV = `project_id,project_name,dept_name,dept_sub_name,purchase_method_name,budget_year,price_build,sum_price_agree,winner,winner_tin,contract_no,contract_date,project_status
69119001842,ซื้อวัสดุคอมพิวเตอร์และอุปกรณ์เครือข่ายโรงเรียนบ้านหาดเค็ด โดยวิธีเฉพาะเจาะจง,สำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน,โรงเรียนบ้านหาดเค็ด,วิธีเฉพาะเจาะจง,2570,18500.00,18200.00,ห้างหุ้นส่วนจำกัด เทพฐานะกิจ กรุ๊ป,3559900044380,691114002915,3 ธันวาคม 2569,ประกาศผู้ชนะการเสนอราคา`;

export const EgpBiddingFileModal: React.FC<EgpBiddingFileModalProps> = ({
  open,
  onClose,
  onImportProjectToForm,
}) => {
  const [tab, setTab] = useState<'file' | 'live'>('file');
  const [fileName, setFileName] = useState('');
  const [rawContent, setRawContent] = useState('');
  const [deptId, setDeptId] = useState('04004');
  const [deptsubId, setDeptsubId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [anounceType, setAnounceType] = useState('W0');
  const [results, setResults] = useState<ParsedEgpBiddingProjectDto[]>([]);
  const [statusNote, setStatusNote] = useState('');
  const [officialLink, setOfficialLink] = useState('https://www.gprocurement.go.th');
  const [errMsg, setErrMsg] = useState('');

  const parseMutation = useMutation({
    mutationFn: (override?: { content: string; name?: string }) =>
      apiRequest<{
        ok: boolean;
        detectedFormat: string;
        projects: ParsedEgpBiddingProjectDto[];
        note: string;
      }>('/procurement/egp/parse-bidding-file', {
        method: 'POST',
        body: JSON.stringify({
          content: override?.content ?? rawContent,
          fileName: override?.name ?? fileName,
          fiscalYear: '2570',
        }),
      }),
    onSuccess: (res) => {
      setErrMsg('');
      setResults(res.projects || []);
      setStatusNote(res.note);
    },
    onError: (e: unknown) => setErrMsg(e instanceof Error ? e.message : 'ไม่สามารถอ่านไฟล์ Bidding File ได้'),
  });

  const liveFetchMutation = useMutation({
    mutationFn: () =>
      apiRequest<{
        ok: boolean;
        liveConnected: boolean;
        feedUrl: string;
        officialProjectUrl: string;
        projects: ParsedEgpBiddingProjectDto[];
        note: string;
      }>('/procurement/egp/fetch-live', {
        method: 'POST',
        body: JSON.stringify({
          deptId: deptId.trim(),
          deptsubId: deptsubId.trim() || undefined,
          anounceType,
          projectId: projectId.trim() || undefined,
          fiscalYear: '2570',
        }),
      }),
    onSuccess: (res) => {
      setErrMsg('');
      setResults(res.projects || []);
      setStatusNote(res.note);
      setOfficialLink(res.officialProjectUrl || 'https://www.gprocurement.go.th');
    },
    onError: (e: unknown) => setErrMsg(e instanceof Error ? e.message : 'ไม่สามารถเชื่อมต่อ e-GP ได้'),
  });

  if (!open) return null;

  const handleDownloadSampleCsv = () => {
    const blob = new Blob(['\uFEFF' + SAMPLE_EGP_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'eGP_Bidding_File_Sample_Hadket.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[90vh] rounded-[28px] bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden animate-popup-spring text-xs"
      >
        {/* Header */}
        <div className="shrink-0 bg-gradient-to-r from-indigo-800 via-blue-700 to-teal-600 text-white px-5 py-4 flex items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-black text-amber-200">
              <Globe className="w-3.5 h-3.5" />
              เชื่อมโยงระบบจัดซื้อจัดจ้างภาครัฐ e-GP กรมบัญชีกลาง (OCDS JSON · CSV · RSS XML · เลขโครงการ 11 หลัก)
            </div>
            <h3 className="text-base sm:text-lg font-black mt-0.5">
              นำเข้า Bidding File จากระบบ e-GP กลางเข้าสู่แบบฟอร์มโครงการพัสดุ
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="shrink-0 px-5 pt-3.5 pb-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setTab('file')}
              className={`px-3.5 py-2 rounded-xl font-black inline-flex items-center gap-1.5 cursor-pointer ${
                tab === 'file'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
              }`}
            >
              <FileCode2 className="w-4 h-4" /> อัปโหลด / วาง Bidding File (CSV / OCDS JSON / XML)
            </button>
            <button
              type="button"
              onClick={() => setTab('live')}
              className={`px-3.5 py-2 rounded-xl font-black inline-flex items-center gap-1.5 cursor-pointer ${
                tab === 'live'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
              }`}
            >
              <Search className="w-4 h-4" /> ดึงข้อมูล e-GP RSS / ค้นหาเลขที่โครงการ 11 หลัก
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleDownloadSampleCsv}
              className="px-3 py-1.5 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 font-black inline-flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> โหลดไฟล์ตัวอย่าง e-GP CSV
            </button>
            <a
              href="https://www.gprocurement.go.th"
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-bold inline-flex items-center gap-1"
            >
              <ExternalLink className="w-3.5 h-3.5 text-indigo-600" /> เปิดเว็บ e-GP
            </a>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          {errMsg && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-rose-700 font-bold">
              {errMsg}
            </div>
          )}

          {tab === 'file' ? (
            <div className="space-y-3">
              <div className="rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 p-3.5 text-[11.5px] text-indigo-950 dark:text-indigo-200 space-y-1">
                <div className="font-black">รองรับไฟล์มาตรฐาน Open Data / Bidding File ของกรมบัญชีกลาง (gprocurement.go.th / data.go.th)</div>
                <div>
                  • <b>ไฟล์ .CSV / .TSV</b> ที่ส่งออกจากระบบ e-GP หรือ GovSpending · <b>ไฟล์ .JSON</b> มาตรฐาน OCDS 1.1 · <b>ไฟล์ .XML</b> (e-GP RSS Feed) · หรือวาง <b>ลิงก์หน้าโครงการ e-GP (`projectId=...`)</b>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer shadow-xs">
                  <Upload className="w-4 h-4" /> เลือกไฟล์ Bidding File (.csv / .json / .xml / .txt)
                  <input
                    type="file"
                    accept=".csv,.tsv,.json,.xml,.txt"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const txt = await f.text();
                      setFileName(f.name);
                      setRawContent(txt);
                      parseMutation.mutate({ content: txt, name: f.name });
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setFileName('sample-egp-bidding.csv');
                    setRawContent(SAMPLE_EGP_CSV);
                    parseMutation.mutate({ content: SAMPLE_EGP_CSV, name: 'sample-egp-bidding.csv' });
                  }}
                  className="px-3.5 py-2 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" /> ทดลองโหลดข้อมูลตัวอย่าง e-GP
                </button>
                {fileName && <span className="font-mono text-slate-500">ไฟล์: {fileName}</span>}
              </div>

              <textarea
                rows={4}
                value={rawContent}
                onChange={(e) => setRawContent(e.target.value)}
                placeholder="หรือวางเนื้อหา CSV / OCDS JSON / XML RSS / ลิงก์โครงการ e-GP (เช่น projectId=69119001842) ลงที่นี่แล้วกดวิเคราะห์..."
                className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 p-3 font-mono text-[11px]"
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={!rawContent.trim() || parseMutation.isPending}
                  onClick={() => parseMutation.mutate(undefined)}
                  className="px-5 py-2 rounded-full bg-gradient-to-r from-indigo-600 to-blue-600 hover:brightness-105 text-white font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {parseMutation.isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="w-4 h-4" />
                  )}
                  วิเคราะห์ Bidding File
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <label className="space-y-1">
                  <span className="font-bold">เลขที่โครงการ e-GP (11 หลัก)</span>
                  <input
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    placeholder="เช่น 69119001842"
                    className="w-full rounded-xl border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono font-bold"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold">รหัสกรม (deptId — สพฐ. = 04004)</span>
                  <input
                    value={deptId}
                    onChange={(e) => setDeptId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold">รหัสหน่วยจัดซื้อย่อย (deptsubId)</span>
                  <input
                    value={deptsubId}
                    onChange={(e) => setDeptsubId(e.target.value)}
                    placeholder="ตัวเลข 10 หลัก (ถ้ามี)"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold">ประเภทประกาศ e-GP</span>
                  <select
                    value={anounceType}
                    onChange={(e) => setAnounceType(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                  >
                    <option value="W0">W0 — ประกาศผู้ชนะการเสนอราคา</option>
                    <option value="D0">D0 — ประกาศเชิญชวน / เอกสารประกวดราคา</option>
                    <option value="B0">B0 — ร่างเอกสารประกวดราคา (e-bidding)</option>
                    <option value="P0">P0 — แผนการจัดซื้อจัดจ้างประจำปี</option>
                  </select>
                </label>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <a
                  href={officialLink}
                  target="_blank"
                  rel="noreferrer"
                  className="text-indigo-700 dark:text-indigo-300 font-bold underline inline-flex items-center gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> เปิดหน้าประกาศ e-GP กรมบัญชีกลางโดยตรง
                </a>
                <button
                  type="button"
                  disabled={liveFetchMutation.isPending}
                  onClick={() => liveFetchMutation.mutate()}
                  className="px-5 py-2 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {liveFetchMutation.isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Globe className="w-4 h-4" />
                  )}
                  ดึงข้อมูลจากฟีดกลาง e-GP RSS
                </button>
              </div>
            </div>
          )}

          {/* Parsed Projects Result Table */}
          {statusNote && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 text-emerald-900 dark:text-emerald-200 font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{statusNote}</span>
            </div>
          )}

          {results.length > 0 && (
            <div className="space-y-2">
              <div className="font-black text-slate-800 dark:text-slate-100">
                พบข้อมูลโครงการจาก e-GP ({results.length} โครงการ) — กด &quot;นำเข้าลงแบบฟอร์มโครงการ&quot; เพื่อตรวจสอบและยืนยันจัดเก็บ
              </div>
              <div className="space-y-2">
                {results.map((proj, idx) => (
                  <div
                    key={`${proj.egpProjectNo}-${idx}`}
                    className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-1 flex-1 min-w-[260px]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white font-mono font-black text-[11px]">
                          e-GP: {proj.egpProjectNo || 'ไม่ระบุ'}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold text-[10.5px]">
                          {proj.methodLabelTh}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-bold text-[10.5px]">
                          ปีงบฯ {proj.fiscalYear}
                        </span>
                      </div>
                      <div className="font-black text-slate-900 dark:text-white text-sm">
                        {proj.title}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        ผู้ชนะ/ร้านค้า: <b>{proj.vendorName || '-'}</b>{' '}
                        {proj.vendorTaxId ? `(เลขภาษี ${proj.vendorTaxId})` : ''} · วงเงิน:{' '}
                        <b className="text-emerald-700">
                          {(proj.contractAmount || proj.budgetAmount).toLocaleString('th-TH', {
                            minimumFractionDigits: 2,
                          })}{' '}
                          บาท
                        </b>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {proj.officialEgpUrl && (
                        <a
                          href={proj.officialEgpUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3.5 h-3.5" /> ดูบน e-GP
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          onImportProjectToForm(proj);
                          onClose();
                        }}
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF5200] to-amber-500 hover:brightness-105 text-white font-black shadow-sm cursor-pointer"
                      >
                        นำเข้าลงแบบฟอร์มโครงการ →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
