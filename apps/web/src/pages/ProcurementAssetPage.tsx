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
      {/* Swiggy-Inspired Gradient Banner + Folder-Tab Switcher */}
      <div className="rounded-[28px] overflow-hidden shadow-md border border-amber-500/20 bg-gradient-to-br from-[#FF5200] via-amber-500 to-orange-600 text-white">
        <div className="p-5 sm:p-6 pb-3 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="px-3 py-0.5 rounded-full bg-white/20 backdrop-blur-xs text-white text-[11px] font-extrabold">
                เสาหลักที่ 3 · งานพัสดุ e-GP 3 ส่วน &amp; ครุภัณฑ์ หค. (ขยายโอกาส ป.1–ม.3)
              </span>
              <h1 className="text-lg sm:text-xl font-extrabold mt-1.5">
                ระบบจัดซื้อจัดจ้าง e-GP ครบวงจร · AI สแกนสมุดเลข / ใบส่งของ / ใบสั่งซื้อ สพฐ.
              </h1>
              <p className="text-xs text-white/90 mt-0.5">
                เก็บประวัติโครงการ เพิ่ม/ลบ/แก้ไข ติดตาม 8 ขั้นตอน พร้อมออกไฟล์ .DOCX (Word/Docs) และ PDF A4 ฟอนต์ TH Sarabun เลขไทยแท้
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs font-extrabold">
              <span className="px-3 py-1.5 rounded-full bg-white text-orange-700 shadow-xs">
                {projects.length} โครงการ
              </span>
              <span className="px-3 py-1.5 rounded-full bg-slate-950/25 text-white border border-white/25">
                {egpData.codes.length} รหัสในทะเบียน
              </span>
            </div>
          </div>

          {/* 5 Swiggy Folder Tabs with Micro-Badges */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 pt-1">
            {[
              {
                id: 'projects' as const,
                title: 'ทะเบียนโครงการ & e-GP',
                badge: '8 ขั้นตอน',
                badgeBg: 'bg-indigo-600 text-white',
                icon: FolderKanban,
              },
              {
                id: 'part1_codes' as const,
                title: 'ส่วนที่ 1 · สแกนสมุดเลข',
                badge: 'AI สมุด',
                badgeBg: 'bg-violet-600 text-white',
                icon: BookOpen,
              },
              {
                id: 'part2_items' as const,
                title: 'ส่วนที่ 2 · สแกนใบส่งของ',
                badge: 'แบ่ง 2 หน้า',
                badgeBg: 'bg-blue-600 text-white',
                icon: ScanLine,
              },
              {
                id: 'part3_po' as const,
                title: 'ส่วนที่ 3 · ใบสั่งซื้อ สพฐ.',
                badge: '100% ฟอร์ม',
                badgeBg: 'bg-emerald-600 text-white',
                icon: Wand2,
              },
              {
                id: 'assets' as const,
                title: `ครุภัณฑ์ หค. (${assetData.assets.length})`,
                badge: 'QR Scan',
                badgeBg: 'bg-slate-900 text-white',
                icon: QrCode,
              },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`swiggy-folder-tab -mb-3 pb-4 pt-2.5 px-3 text-left transition cursor-pointer flex flex-col gap-1 ${
                    isActive
                      ? 'bg-[#F7F8FA] dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                      : 'bg-white/15 hover:bg-white/25 text-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-extrabold ${item.badgeBg}`}>
                      {item.badge}
                    </span>
                  </div>
                  <div className="text-xs font-extrabold truncate">{item.title}</div>
                </button>
              );
            })}
          </div>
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
