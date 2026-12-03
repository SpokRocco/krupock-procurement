import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  FileSpreadsheet,
  FolderKanban,
  QrCode,
  ScanLine,
  Wand2,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/apiClient';
import { A4DocumentPreviewModal } from '../components/procurement/A4DocumentPreviewModal';
import { BookCodeScannerPanel } from '../components/procurement/BookCodeScannerPanel';
import { DeliveryNoteScannerPanel } from '../components/procurement/DeliveryNoteScannerPanel';
import { PoWebAdapterPanel } from '../components/procurement/PoWebAdapterPanel';
import { ProjectArchiveAndEditorPanel } from '../components/procurement/ProjectArchiveAndEditorPanel';
import type {
  PoTemplateDto,
  ProcurementCodeDto,
  ProcurementProjectDto,
  VariableSlotDto,
} from '../components/procurement/procurementTypes';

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

type ProcurementTab = 'projects' | 'part1_codes' | 'part2_items' | 'part3_po' | 'assets';

export const ProcurementAssetPage: React.FC<{ initialRoute: string }> = ({ initialRoute }) => {
  const qc = useQueryClient();
  const [tab, setTab] = useState<ProcurementTab>(() =>
    initialRoute.includes('assets') ? 'assets' : 'projects'
  );
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [qrModalAsset, setQrModalAsset] = useState<AssetDto | null>(null);
  const [previewState, setPreviewState] = useState<{
    open: boolean;
    projectId: string | null;
    title: string;
    mode: 'FULL_EGP_BUNDLE' | 'SPEC_AND_ITEMS_DOC' | 'PO_OBEC_TEMPLATE' | 'USED_CODES_REPORT';
    itemsPerPage: number;
  }>({
    open: false,
    projectId: null,
    title: '',
    mode: 'FULL_EGP_BUNDLE',
    itemsPerPage: 8,
  });

  useEffect(() => {
    if (initialRoute.includes('assets')) setTab('assets');
    else if (initialRoute.includes('requests')) setTab('projects');
  }, [initialRoute]);

  const { data: egpData, isLoading: loadingProjects } = useQuery({
    queryKey: ['procurement-projects'],
    queryFn: () =>
      apiRequest<{
        ok: boolean;
        projects: ProcurementProjectDto[];
        codes: ProcurementCodeDto[];
        variables: VariableSlotDto[];
        poTemplates: PoTemplateDto[];
      }>('/procurement/projects'),
  });

  const { data: assetData, isLoading: loadingAssets } = useQuery({
    queryKey: ['procurement-overview'],
    queryFn: () =>
      apiRequest<{
        ok: boolean;
        assets: AssetDto[];
      }>('/procurement/overview'),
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

  useEffect(() => {
    if (!selectedProjectId && egpData?.projects?.length) {
      setSelectedProjectId(egpData.projects[0].id);
    }
  }, [egpData?.projects, selectedProjectId]);

  if (loadingProjects || loadingAssets || !egpData || !assetData) {
    return <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />;
  }

  const projects = egpData.projects || [];
  const activeProjId = selectedProjectId || projects[0]?.id || '';

  return (
    <div className="space-y-5">
      {/* Header + 5 Workbench Tabs */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-200 text-[11px] font-bold">
              เสาหลักที่ 3 · งานพัสดุ e-GP 3 ส่วน &amp; ครุภัณฑ์ หค. (KRUPOCK.COM)
            </span>
            <h1 className="text-lg sm:text-xl font-extrabold mt-1">
              ระบบจัดซื้อจัดจ้าง e-GP ครบวงจร · AI สแกนสมุดเลข / ใบส่งของ / ใบสั่งซื้อ สพฐ.
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              เก็บประวัติโครงการ เพิ่ม/ลบ/แก้ไข ติดตาม 8 ขั้นตอน พร้อมออกไฟล์ .DOCX (Word/Docs) และ PDF A4 ฟอนต์ TH Sarabun เลขไทยแท้
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-bold">
            <span className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200">
              {projects.length} โครงการ
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200">
              {egpData.codes.length} รหัสในทะเบียน
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-xl text-xs font-bold">
          <button
            type="button"
            onClick={() => setTab('projects')}
            className={`px-3 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer transition ${
              tab === 'projects'
                ? 'bg-white dark:bg-slate-900 shadow-2xs text-amber-700 dark:text-amber-300'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <FolderKanban className="w-3.5 h-3.5" /> ทะเบียนโครงการ &amp; สถานะ e-GP
          </button>

          <button
            type="button"
            onClick={() => setTab('part1_codes')}
            className={`px-3 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer transition ${
              tab === 'part1_codes'
                ? 'bg-white dark:bg-slate-900 shadow-2xs text-amber-700 dark:text-amber-300'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" /> ส่วนที่ 1 · สแกนสมุดเลข &amp; รายงานรหัส
          </button>

          <button
            type="button"
            onClick={() => setTab('part2_items')}
            className={`px-3 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer transition ${
              tab === 'part2_items'
                ? 'bg-white dark:bg-slate-900 shadow-2xs text-amber-700 dark:text-amber-300'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <ScanLine className="w-3.5 h-3.5" /> ส่วนที่ 2 · สแกนใบส่งของ &amp; แบ่ง 2 หน้า
          </button>

          <button
            type="button"
            onClick={() => setTab('part3_po')}
            className={`px-3 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer transition ${
              tab === 'part3_po'
                ? 'bg-white dark:bg-slate-900 shadow-2xs text-amber-700 dark:text-amber-300'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Wand2 className="w-3.5 h-3.5" /> ส่วนที่ 3 · ใบสั่งซื้อ (PO สพฐ.)
          </button>

          <button
            type="button"
            onClick={() => setTab('assets')}
            className={`px-3 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer transition ${
              tab === 'assets'
                ? 'bg-white dark:bg-slate-900 shadow-2xs text-amber-700 dark:text-amber-300'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <QrCode className="w-3.5 h-3.5" /> ครุภัณฑ์ หค. ({assetData.assets.length})
          </button>
        </div>
      </div>

      {tab === 'projects' && (
        <ProjectArchiveAndEditorPanel
          projects={projects}
          variables={egpData.variables || []}
          onOpenDocPreview={(proj, mode = 'FULL_EGP_BUNDLE') =>
            setPreviewState({
              open: true,
              projectId: proj.id,
              title: `${proj.poNumber} — ${proj.title}`,
              mode,
              itemsPerPage: 8,
            })
          }
          onSelectForPart2={(id) => {
            setSelectedProjectId(id);
            setTab('part2_items');
          }}
          onSelectForPart3={(id) => {
            setSelectedProjectId(id);
            setTab('part3_po');
          }}
        />
      )}

      {tab === 'part1_codes' && (
        <BookCodeScannerPanel
          codes={egpData.codes || []}
          onOpenCodeReportPreview={() =>
            setPreviewState({
              open: true,
              projectId: activeProjId || null,
              title: 'รายงานเลขรหัสที่ใช้ไปแล้ว (สมุดคุมเลข e-GP)',
              mode: 'USED_CODES_REPORT',
              itemsPerPage: 16,
            })
          }
        />
      )}

      {tab === 'part2_items' && (
        <DeliveryNoteScannerPanel
          projects={projects}
          selectedProjectId={activeProjId}
          onSelectProjectId={setSelectedProjectId}
          onOpenSpecPreview={(proj, itemsPerPage) =>
            setPreviewState({
              open: true,
              projectId: proj.id,
              title: `ตารางรายการพัสดุ — ${proj.title}`,
              mode: 'SPEC_AND_ITEMS_DOC',
              itemsPerPage,
            })
          }
        />
      )}

      {tab === 'part3_po' && (
        <PoWebAdapterPanel
          projects={projects}
          poTemplates={egpData.poTemplates || []}
          selectedProjectId={activeProjId}
          onSelectProjectId={setSelectedProjectId}
          onOpenPoPreview={(proj) =>
            setPreviewState({
              open: true,
              projectId: proj.id,
              title: `ใบสั่งซื้อ (แบบ สพฐ.) ${proj.poNumber}`,
              mode: 'PO_OBEC_TEMPLATE',
              itemsPerPage: 8,
            })
          }
        />
      )}

      {tab === 'assets' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {assetData.assets.map((a) => (
            <div
              key={a.id}
              className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-amber-700 dark:text-amber-300">
                  {a.assetCode}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10.5px] font-bold">
                  {a.conditionStatus}
                </span>
              </div>
              <div className="text-sm font-extrabold">{a.name}</div>
              <div className="text-xs text-slate-500">
                ที่ตั้ง: {a.location} · ผู้ดูแล: {a.custodianName}
              </div>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <span className="text-sm font-extrabold tabular-nums">
                  {a.totalValue.toLocaleString()} ฿
                </span>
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

      {/* Unified A4 Paginated Preview & .DOCX / PDF Modal */}
      {previewState.open && (
        <A4DocumentPreviewModal
          projectId={previewState.projectId}
          projectTitle={previewState.title}
          mode={previewState.mode}
          initialItemsPerPage={previewState.itemsPerPage}
          onClose={() => setPreviewState((s) => ({ ...s, open: false }))}
        />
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
