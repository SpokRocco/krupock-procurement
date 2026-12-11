import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calculator,
  Camera,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  FileText,
  History,
  Image as ImageIcon,
  LayoutGrid,
  Link2,
  List,
  Package,
  Plus,
  Printer,
  QrCode,
  ScanLine,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/apiClient';
import { useAuth } from '../../context/AuthContext';
import { resizeImageFileToDataUrl } from '../../lib/imageResizeHelper';
import {
  AssetRegistryItemDto,
  AssetReportA4PortraitModal,
  DepreciationRowDto,
} from './AssetReportA4PortraitModal';
import {
  AssetQrDetailPopupModal,
  AssetQrScannerModal,
} from './AssetQrDetailPopupModal';

interface AssetRegistryAllResponse {
  ok: boolean;
  summary: {
    totalItems: number;
    totalValue: number;
    normalCount: number;
    damagedCount: number;
    repairingCount: number;
    budgetValue: number;
    donationValue: number;
  };
  byType: Array<{ name: string; count: number; totalValue: number }>;
  byLocation: Array<{ name: string; count: number; totalValue: number }>;
  items: AssetRegistryItemDto[];
  assetTypes: Array<{ id: string; name: string }>;
  locations: Array<{ id: string; name: string; description: string }>;
  repairRequests: Array<{
    id: string;
    assetId: string;
    reporter: string;
    description: string;
    dateReported: string;
    status: string;
  }>;
  inspectionPeriods: Array<{ id: string; year: string; startDate: string; endDate: string }>;
  inspections: Array<{
    id: string;
    assetCode: string;
    periodId: string;
    status: string;
    inspector: string;
    date: string;
    notes: string;
  }>;
  reportSnapshots: Array<{
    id: string;
    reportCode: string;
    reportType: 'SCHOOL_OVERVIEW_A4' | 'INDIVIDUAL_LEDGER_A4';
    titleTh: string;
    fiscalYear: string;
    filterSummary: string;
    totalItems: number;
    totalValue: number;
    normalCount: number;
    damagedCount: number;
    repairingCount: number;
    snapshotItems: AssetRegistryItemDto[];
    createdBy: string;
    createdAt: string;
  }>;
  integrationConfig: {
    googleSpreadsheetId: string;
    driveFolderId: string;
    appsScriptWebAppUrl: string;
    slideTemplateId: string;
    assetCodePrefix: string;
    organizationName: string;
    logoUrl: string;
  } | null;
}

export const AssetRegistryHub: React.FC = () => {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [subTab, setSubTab] = useState<'registry' | 'depreciation' | 'repairs' | 'reports_db' | 'gas_link'>(
    'registry'
  );
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [locFilter, setLocFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [registryViewMode, setRegistryViewMode] = useState<'table' | 'gallery'>('gallery');
  const [qrDetailAsset, setQrDetailAsset] = useState<AssetRegistryItemDto | null>(null);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [toast, setToast] = useState('');

  // Add Asset Modal (supports multiple photos!)
  const [addOpen, setAddOpen] = useState(false);
  const [newAsset, setNewAsset] = useState({
    assetCode: 'หค.7440-0101-020/2569',
    assetName: '',
    modelBrand: '',
    assetType: 'อุปกรณ์ส่วนประกอบเครื่องไฟฟ้า , เครื่องอิเลคทรอนิค',
    assetAcquisitionDate: new Date().toISOString().slice(0, 10),
    assetPrice: '0',
    purchaseFundType: 'เงินงบประมาณ',
    assetLocation: 'ห้องคอมพิวเตอร์',
    assetCustodian: user?.fullName || 'นายปิยะพันธุ์ ขันไร่',
    usefulLife: '3',
    specifications: '',
    sellerName: '',
    acquisitionMethod: 'ตกลงราคา',
    images: [] as string[],
  });

  // Native DB Management state (100% KRUPOCK.COM)
  const [newTypeName, setNewTypeName] = useState('');
  const [newLocationName, setNewLocationName] = useState('');
  const [newLocationDesc, setNewLocationDesc] = useState('');
  const [showLegacyArchive, setShowLegacyArchive] = useState(false);

  // Depreciation state
  const [depAssetId, setDepAssetId] = useState('');
  const [depRate, setDepRate] = useState('20');

  // Inspection / Repair quick form
  const [inspectCode, setInspectCode] = useState('');
  const [inspectStatus, setInspectStatus] = useState('ปกติ/ใช้อยู่');
  const [inspectNotes, setInspectNotes] = useState('');

  // Official A4 Portrait Report Modal State
  const [reportModal, setReportModal] = useState<{
    open: boolean;
    mode: 'SCHOOL_OVERVIEW_A4' | 'INDIVIDUAL_LEDGER_A4' | 'QR_STICKER_SHEET_A4';
    titleTh: string;
    reportCode: string;
    fiscalYear: string;
    filterSummary: string;
    items: AssetRegistryItemDto[];
    singleAsset: AssetRegistryItemDto | null;
    depreciationRows: DepreciationRowDto[];
    canSaveToDb: boolean;
  }>({
    open: false,
    mode: 'SCHOOL_OVERVIEW_A4',
    titleTh: 'รายงานทะเบียนครุภัณฑ์ภาพรวมโรงเรียนบ้านหาดเค็ด ประจำปีงบประมาณ 2569',
    reportCode: 'หค.พด.01/2569',
    fiscalYear: '2569',
    filterSummary: 'ครุภัณฑ์ทั้งหมดในโรงเรียน',
    items: [],
    singleAsset: null,
    depreciationRows: [],
    canSaveToDb: true,
  });

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3800);
  };

  const registryQuery = useQuery({
    queryKey: ['asset-registry-all'],
    queryFn: () => apiRequest<AssetRegistryAllResponse>('/assets-registry/all'),
  });

  const depQuery = useQuery({
    queryKey: ['asset-depreciation', depAssetId, depRate],
    enabled: Boolean(depAssetId),
    queryFn: () =>
      apiRequest<{
        ok: boolean;
        asset: AssetRegistryItemDto;
        schedule: {
          totalValue: number;
          usefulLife: number;
          ratePercent: number;
          annualDepreciation: number;
          rows: DepreciationRowDto[];
        };
      }>(`/assets-registry/depreciation/${encodeURIComponent(depAssetId)}?rate=${encodeURIComponent(depRate)}`),
  });

  const createAssetMutation = useMutation({
    mutationFn: () =>
      apiRequest('/assets-registry/items', {
        method: 'POST',
        body: JSON.stringify({
          ...newAsset,
          assetPrice: Number(newAsset.assetPrice) || 0,
          usefulLife: Number(newAsset.usefulLife) || 3,
          images: newAsset.images,
        }),
      }),
    onSuccess: async () => {
      setAddOpen(false);
      setNewAsset((prev) => ({ ...prev, assetName: '', modelBrand: '', specifications: '', images: [] }));
      await qc.invalidateQueries({ queryKey: ['asset-registry-all'] });
      showToast('บันทึกครุภัณฑ์ใหม่พร้อมรูปภาพและสร้าง QR Code อัตโนมัติเรียบร้อย!');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ'),
  });

  const updateAssetPhotosMutation = useMutation({
    mutationFn: (payload: { id: string; images: string[] }) =>
      apiRequest<{ ok: boolean; item: AssetRegistryItemDto }>(`/assets-registry/items/${payload.id}`, {
        method: 'PUT',
        body: JSON.stringify({ images: payload.images }),
      }),
    onSuccess: async (res) => {
      await qc.invalidateQueries({ queryKey: ['asset-registry-all'] });
      if (res?.item) setQrDetailAsset(res.item);
      showToast('อัปเดตรูปภาพครุภัณฑ์ลงฐานข้อมูลเรียบร้อย!');
    },
  });

  const deleteAssetMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/assets-registry/items/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['asset-registry-all'] });
      showToast('ลบรายการครุภัณฑ์เรียบร้อย');
    },
  });

  const saveInspectionMutation = useMutation({
    mutationFn: () =>
      apiRequest('/assets-registry/inspections', {
        method: 'POST',
        body: JSON.stringify({
          assetCode: inspectCode,
          periodId: 'hk-2569',
          status: inspectStatus,
          notes: inspectNotes,
        }),
      }),
    onSuccess: async () => {
      setInspectCode('');
      setInspectNotes('');
      await qc.invalidateQueries({ queryKey: ['asset-registry-all'] });
      showToast('บันทึกผลตรวจสอบครุภัณฑ์ประจำปีเรียบร้อย!');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'ไม่พบรหัสครุภัณฑ์ในทะเบียน'),
  });

  const saveReportSnapshotMutation = useMutation({
    mutationFn: () =>
      apiRequest('/assets-registry/reports', {
        method: 'POST',
        body: JSON.stringify({
          reportType: reportModal.mode,
          titleTh: reportModal.titleTh,
          fiscalYear: reportModal.fiscalYear,
          filterSummary: reportModal.filterSummary,
          itemIds:
            reportModal.mode === 'INDIVIDUAL_LEDGER_A4' && reportModal.singleAsset
              ? [reportModal.singleAsset.id]
              : reportModal.items.map((i) => i.id),
        }),
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['asset-registry-all'] });
      showToast('บันทึกรีพอร์ต A4 แนวตั้งลงฐานข้อมูล (AssetReportSnapshots) เรียบร้อย!');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'บันทึกรีพอร์ตไม่สำเร็จ'),
  });

  const addTypeMutation = useMutation({
    mutationFn: () =>
      apiRequest('/assets-registry/types', {
        method: 'POST',
        body: JSON.stringify({ name: newTypeName }),
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['asset-registry-all'] });
      setNewTypeName('');
      showToast('เพิ่มประเภทครุภัณฑ์ลงฐานข้อมูล KRUPOCK.COM เรียบร้อย');
    },
  });

  const addLocationMutation = useMutation({
    mutationFn: () =>
      apiRequest('/assets-registry/locations', {
        method: 'POST',
        body: JSON.stringify({ name: newLocationName, description: newLocationDesc }),
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['asset-registry-all'] });
      setNewLocationName('');
      setNewLocationDesc('');
      showToast('เพิ่มสถานที่/อาคารเรียนลงฐานข้อมูล KRUPOCK.COM เรียบร้อย');
    },
  });

  const handleExportNativeBackup = async () => {
    try {
      const backup = await apiRequest<Record<string, unknown>>('/assets-registry/export-backup');
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `KRUPOCK_Asset_DB_Backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('ดาวน์โหลดไฟล์สำรองฐานข้อมูล KRUPOCK.COM (.json) เรียบร้อย!');
    } catch {
      showToast('สำรองฐานข้อมูลไม่สำเร็จ');
    }
  };

  const handleImportNativeBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await apiRequest('/assets-registry/import-backup', {
        method: 'POST',
        body: JSON.stringify(parsed),
      });
      await qc.invalidateQueries({ queryKey: ['asset-registry-all'] });
      showToast('นำเข้า/กู้คืนฐานข้อมูลครุภัณฑ์เข้า KRUPOCK.COM สำเร็จ 100%!');
    } catch {
      showToast('ไฟล์สำรองไม่ถูกต้อง กรุณาเลือกไฟล์ .json ที่ส่งออกจากระบบ');
    } finally {
      e.target.value = '';
    }
  };

  const d = registryQuery.data;

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (d?.items || []).filter((item) => {
      if (typeFilter && item.assetType !== typeFilter) return false;
      if (locFilter && item.assetLocation !== locFilter) return false;
      if (statusFilter && item.assetStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        item.assetCode.toLowerCase().includes(q) ||
        item.assetName.toLowerCase().includes(q) ||
        item.modelBrand.toLowerCase().includes(q) ||
        item.assetLocation.toLowerCase().includes(q) ||
        item.assetCustodian.toLowerCase().includes(q)
      );
    });
  }, [d?.items, search, typeFilter, locFilter, statusFilter]);

  const openOverviewA4Report = (itemsToReport: AssetRegistryItemDto[], summaryLabel: string) => {
    const seq = String((d?.reportSnapshots.length || 0) + 1).padStart(2, '0');
    setReportModal({
      open: true,
      mode: 'SCHOOL_OVERVIEW_A4',
      titleTh: 'รายงานทะเบียนครุภัณฑ์ภาพรวมโรงเรียนบ้านหาดเค็ด ประจำปีงบประมาณ 2569',
      reportCode: `หค.พด.${seq}/2569`,
      fiscalYear: '2569',
      filterSummary: summaryLabel,
      items: itemsToReport,
      singleAsset: null,
      depreciationRows: [],
      canSaveToDb: true,
    });
  };

  const openQrStickerSheetA4 = (itemsToPrint: AssetRegistryItemDto[]) => {
    setReportModal({
      open: true,
      mode: 'QR_STICKER_SHEET_A4',
      titleTh: `แผ่นสติกเกอร์ QR Code ครุภัณฑ์ทั้งหมด (${itemsToPrint.length} ชิ้น)`,
      reportCode: 'QR-STICKER-2569',
      fiscalYear: '2569',
      filterSummary: `สติกเกอร์ QR ติดครุภัณฑ์ ${itemsToPrint.length} รายการ`,
      items: itemsToPrint,
      singleAsset: null,
      depreciationRows: [],
      canSaveToDb: false,
    });
  };

  const openIndividualLedgerA4 = async (asset: AssetRegistryItemDto) => {
    try {
      const res = await apiRequest<{
        ok: boolean;
        schedule: { rows: DepreciationRowDto[] };
      }>(`/assets-registry/depreciation/${encodeURIComponent(asset.id)}`);
      setReportModal({
        open: true,
        mode: 'INDIVIDUAL_LEDGER_A4',
        titleTh: `ทะเบียนคุมทรัพย์สินรายชิ้น (${asset.assetCode})`,
        reportCode: asset.assetCode,
        fiscalYear: '2569',
        filterSummary: `${asset.assetName} · ${asset.assetLocation}`,
        items: [asset],
        singleAsset: asset,
        depreciationRows: res.schedule.rows,
        canSaveToDb: true,
      });
    } catch {
      showToast('โหลดตารางค่าเสื่อมราคาไม่สำเร็จ');
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-full bg-slate-900 text-white text-xs font-extrabold shadow-2xl flex items-center gap-2 animate-popup-spring">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      {/* Hero Banner */}
      <div className="rounded-[26px] bg-gradient-to-br from-blue-700 via-indigo-700 to-violet-700 text-white p-5 shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/20 text-[11px] font-extrabold">
              <Sparkles className="w-3.5 h-3.5 text-amber-200" />
              ฐานข้อมูล KRUPOCK.COM 100% (โอนย้ายสมบูรณ์จากระบบเดิมแล้ว · ทำงานอิสระเต็มรูปแบบ + รีพอร์ต A4 แนวตั้ง TH Sarabun 16/18pt)
            </span>
            <h2 className="text-lg sm:text-xl font-black flex items-center gap-2">
              <Package className="w-5 h-5 text-amber-300" />
              ระบบทะเบียนครุภัณฑ์โรงเรียนบ้านหาดเค็ด ({d?.summary.totalItems ?? 0} รายการจริง)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setQrScannerOpen(true)}
              className="px-3.5 py-2 rounded-full bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <ScanLine className="w-4 h-4" /> สแกน QR ดูข้อมูลครุภัณฑ์
            </button>
            <button
              type="button"
              onClick={() => openQrStickerSheetA4(filteredItems.length > 0 ? filteredItems : d?.items || [])}
              className="px-3.5 py-2 rounded-full bg-slate-900 hover:bg-slate-800 text-amber-300 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <QrCode className="w-4 h-4" /> พิมพ์สติกเกอร์ QR ทั้งหมด (A4)
            </button>
            <button
              type="button"
              onClick={() =>
                openOverviewA4Report(
                  filteredItems.length > 0 ? filteredItems : d?.items || [],
                  typeFilter || locFilter || statusFilter
                    ? `กรองข้อมูล (${filteredItems.length} รายการ)`
                    : `ครุภัณฑ์ทั้งหมดในโรงเรียน (${d?.items.length || 0} รายการ)`
                )
              }
              className="px-4 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Printer className="w-4 h-4" /> รายงานครุภัณฑ์ทั้งหมด (A4 แนวตั้ง)
            </button>
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="px-4 py-2 rounded-full bg-white text-indigo-800 hover:bg-indigo-50 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Plus className="w-4 h-4" /> เพิ่มครุภัณฑ์ใหม่
            </button>
          </div>
        </div>

        {/* 5 Sub-Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'registry' as const, icon: Package, label: `ทะเบียนครุภัณฑ์ทั้งหมด (${d?.summary.totalItems ?? 0})` },
            { id: 'depreciation' as const, icon: Calculator, label: 'คำนวณค่าเสื่อมราคา & ทะเบียนคุมรายชิ้น' },
            { id: 'repairs' as const, icon: Wrench, label: `แจ้งซ่อม & ตรวจสอบประจำปี (${d?.inspections.length ?? 0})` },
            { id: 'reports_db' as const, icon: Database, label: `ฐานข้อมูลรีพอร์ต A4 แนวตั้ง (${d?.reportSnapshots.length ?? 0})` },
            { id: 'gas_link' as const, icon: Database, label: 'จัดการฐานข้อมูล KRUPOCK.COM 100%' },
          ].map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`px-3.5 py-2 rounded-full font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
                  active ? 'bg-white text-slate-900 shadow-sm' : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white p-4 shadow-sm">
          <div className="text-[11px] font-bold opacity-90">ครุภัณฑ์ทั้งหมดในฐานข้อมูล</div>
          <div className="text-2xl font-black mt-1">{d?.summary.totalItems ?? 0} รายการ</div>
          <div className="text-[11px] opacity-90">ใช้งานปกติ {d?.summary.normalCount ?? 0} รายการ</div>
        </div>
        <div className="rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white p-4 shadow-sm">
          <div className="text-[11px] font-bold opacity-90">มูลค่าครุภัณฑ์รวมทั้งโรงเรียน</div>
          <div className="text-2xl font-black mt-1">
            {(d?.summary.totalValue ?? 0).toLocaleString('th-TH')} ฿
          </div>
          <div className="text-[11px] opacity-90">
            งบประมาณ {(d?.summary.budgetValue ?? 0).toLocaleString('th-TH')}฿ · บริจาค{' '}
            {(d?.summary.donationValue ?? 0).toLocaleString('th-TH')}฿
          </div>
        </div>
        <div className="rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white p-4 shadow-sm">
          <div className="text-[11px] font-bold opacity-90">รายการแจ้งซ่อม / ชำรุด</div>
          <div className="text-2xl font-black mt-1">{d?.repairRequests.length ?? 0} รายการ</div>
          <div className="text-[11px] opacity-90">
            ชำรุด {d?.summary.damagedCount ?? 0} · ซ่อม {d?.summary.repairingCount ?? 0}
          </div>
        </div>
        <div className="rounded-2xl bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white p-4 shadow-sm">
          <div className="text-[11px] font-bold opacity-90">รีพอร์ต A4 แนวตั้งในฐานข้อมูล</div>
          <div className="text-2xl font-black mt-1">{d?.reportSnapshots.length ?? 0} ฉบับ</div>
          <div className="text-[11px] opacity-90">พร้อมเปิดดู / พิมพ์ PDF ย้อนหลังได้ตลอด</div>
        </div>
      </div>

      {/* TAB 1: FULL ASSET REGISTRY TABLE */}
      {subTab === 'registry' && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex flex-wrap items-center gap-2.5 shadow-xs">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหารหัส หค., ชื่อครุภัณฑ์, ยี่ห้อ, ห้อง, ผู้รับผิดชอบ..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-xs"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold max-w-[200px]"
            >
              <option value="">ทุกประเภท ({d?.assetTypes.length ?? 0})</option>
              {(d?.byType || []).map((t) => (
                <option key={t.name} value={t.name}>
                  {t.name} ({t.count})
                </option>
              ))}
            </select>
            <select
              value={locFilter}
              onChange={(e) => setLocFilter(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold max-w-[180px]"
            >
              <option value="">ทุกสถานที่ตั้ง</option>
              {(d?.byLocation || []).map((l) => (
                <option key={l.name} value={l.name}>
                  {l.name} ({l.count})
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
            >
              <option value="">ทุกสถานะ</option>
              <option value="ใช้งานปกติ">ใช้งานปกติ</option>
              <option value="ชำรุด">ชำรุด</option>
              <option value="อยู่ระหว่างซ่อม">อยู่ระหว่างซ่อม</option>
            </select>
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 font-black">
              <button
                type="button"
                onClick={() => setRegistryViewMode('gallery')}
                className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer ${
                  registryViewMode === 'gallery'
                    ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" /> แกลเลอรีรูป + QR
              </button>
              <button
                type="button"
                onClick={() => setRegistryViewMode('table')}
                className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer ${
                  registryViewMode === 'table'
                    ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                <List className="w-3.5 h-3.5" /> ตารางรายละเอียด
              </button>
            </div>
          </div>

          {registryViewMode === 'gallery' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {filteredItems.map((item) => {
                const photo = item.images?.[0] || '';
                const photoCount = (item.images || []).filter(Boolean).length;
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs hover:shadow-md transition flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={() => setQrDetailAsset(item)}
                      className="relative h-40 w-full bg-slate-100 dark:bg-slate-950 flex items-center justify-center overflow-hidden cursor-pointer group"
                    >
                      {photo ? (
                        <img
                          src={photo}
                          alt={item.assetName}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="text-center text-slate-400 space-y-1">
                          <ImageIcon className="w-8 h-8 mx-auto opacity-60" />
                          <div className="text-[10.5px] font-bold">คลิกเพื่อเพิ่มรูป &amp; ดู QR</div>
                        </div>
                      )}
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-emerald-600/95 text-white text-[10px] font-black shadow-xs">
                        {item.assetStatus}
                      </span>
                      <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-slate-900/80 text-amber-300 text-[10px] font-black inline-flex items-center gap-1">
                        <QrCode className="w-3 h-3" /> QR
                      </span>
                      {photoCount > 1 && (
                        <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-bold">
                          +{photoCount} รูป
                        </span>
                      )}
                    </button>

                    <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                      <div className="space-y-1">
                        <div className="font-mono text-[11px] font-black text-indigo-700 dark:text-indigo-300">
                          {item.assetCode}
                        </div>
                        <button
                          type="button"
                          onClick={() => setQrDetailAsset(item)}
                          className="text-left font-black text-sm text-slate-900 dark:text-white hover:text-indigo-600 line-clamp-2 cursor-pointer"
                        >
                          {item.assetName} {item.modelBrand ? `(${item.modelBrand})` : ''}
                        </button>
                        <div className="text-[11px] text-slate-500">
                          {item.assetLocation || '-'} · {item.assetCustodian || '-'}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10.5px] text-slate-400">{item.assetAcquisitionDate}</span>
                          <span className="font-mono font-black text-emerald-700 dark:text-emerald-300 text-sm">
                            {(Number(item.assetPrice) || 0).toLocaleString('th-TH')} ฿
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setQrDetailAsset(item)}
                            className="flex-1 py-1.5 px-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <QrCode className="w-3.5 h-3.5" /> QR / รูปภาพ
                          </button>
                          <button
                            type="button"
                            onClick={() => void openIndividualLedgerA4(item)}
                            className="py-1.5 px-2.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
                            title="ออกทะเบียนคุมรายชิ้น A4"
                          >
                            <FileText className="w-3.5 h-3.5" /> A4
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`ลบครุภัณฑ์ "${item.assetCode}" หรือไม่?`)) {
                                deleteAssetMutation.mutate(item.id);
                              }
                            }}
                            className="p-1.5 rounded-xl text-rose-500 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto shadow-xs">
            <table className="w-full min-w-[920px] text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 text-[11px] text-slate-500">
                  <th className="py-2.5 px-3 w-14">รูป</th>
                  <th className="py-2.5 px-2">รหัสครุภัณฑ์ หค.</th>
                  <th className="py-2.5 px-2">รายการ / ยี่ห้อ</th>
                  <th className="py-2.5 px-2">สถานที่ / ผู้รับผิดชอบ</th>
                  <th className="py-2.5 px-2 text-right">ราคา (บาท)</th>
                  <th className="py-2.5 px-2 text-center">สถานะ</th>
                  <th className="py-2.5 px-3 text-center">ทะเบียนคุม A4 / ลบ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredItems.map((item) => (
                  <tr key={item.id} className="hover:bg-indigo-50/40 dark:hover:bg-slate-800/40">
                    <td className="py-2 px-3">
                      <button
                        type="button"
                        onClick={() => setQrDetailAsset(item)}
                        className="relative block cursor-pointer group"
                        title="คลิกดูรูปภาพทั้งหมดและ QR Code"
                      >
                        {item.images?.[0] ? (
                          <img
                            src={item.images[0]}
                            alt={item.assetName}
                            className="w-11 h-11 rounded-lg object-cover border border-slate-200 group-hover:border-indigo-500"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 group-hover:bg-indigo-50 group-hover:text-indigo-600">
                            <Camera className="w-4 h-4" />
                          </div>
                        )}
                        {(item.images?.length || 0) > 1 && (
                          <span className="absolute -bottom-1 -right-1 px-1 rounded bg-indigo-600 text-white text-[9px] font-black">
                            +{item.images.length}
                          </span>
                        )}
                      </button>
                    </td>
                    <td className="py-2 px-2 font-mono font-black text-indigo-700 dark:text-indigo-300">
                      {item.assetCode}
                      <div className="text-[10px] font-sans text-slate-400 font-normal">
                        {item.assetAcquisitionDate} · {item.purchaseFundType || '-'}
                      </div>
                    </td>
                    <td className="py-2 px-2">
                      <div className="font-black text-slate-900 dark:text-white">
                        {item.assetName}{' '}
                        {item.modelBrand && (
                          <span className="text-indigo-600 font-bold">({item.modelBrand})</span>
                        )}
                      </div>
                      <div className="text-[10.5px] text-slate-500 line-clamp-1">
                        {item.specifications || item.assetType}
                      </div>
                    </td>
                    <td className="py-2 px-2">
                      <div className="font-bold">{item.assetLocation || '-'}</div>
                      <div className="text-[10.5px] text-slate-500">{item.assetCustodian || '-'}</div>
                    </td>
                    <td className="py-2 px-2 text-right font-mono font-black text-emerald-700">
                      {(Number(item.assetPrice) || 0).toLocaleString('th-TH')}
                    </td>
                    <td className="py-2 px-2 text-center">
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-black text-[10.5px]">
                        {item.assetStatus}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setQrDetailAsset(item)}
                          className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-300 font-black inline-flex items-center gap-1 cursor-pointer"
                          title="เปิดป๊อปอัปข้อมูล + รูปภาพ + สติกเกอร์ QR Code"
                        >
                          <QrCode className="w-3.5 h-3.5" /> QR
                        </button>
                        <button
                          type="button"
                          onClick={() => void openIndividualLedgerA4(item)}
                          className="px-2.5 py-1 rounded-lg bg-indigo-100 hover:bg-indigo-200 text-indigo-800 font-black inline-flex items-center gap-1 cursor-pointer"
                          title="ออกทะเบียนคุมทรัพย์สิน A4 แนวตั้ง + ค่าเสื่อมราคา"
                        >
                          <FileText className="w-3.5 h-3.5" /> A4 รายชิ้น
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`ลบครุภัณฑ์ "${item.assetCode}" หรือไม่?`)) {
                              deleteAssetMutation.mutate(item.id);
                            }
                          }}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}
        </div>
      )}

      {/* TAB 2: FISCAL-YEAR DEPRECIATION CALCULATOR */}
      {subTab === 'depreciation' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex-1 min-w-[260px] space-y-1">
              <span className="font-black">เลือกครุภัณฑ์เพื่อคำนวณค่าเสื่อมราคาตามปีงบประมาณ (30 ก.ย.)</span>
              <select
                value={depAssetId}
                onChange={(e) => setDepAssetId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
              >
                <option value="">-- เลือกรายการครุภัณฑ์ --</option>
                {(d?.items || []).map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.assetCode} — {i.assetName} ({i.assetPrice.toLocaleString('th-TH')}฿ · อายุ {i.usefulLife} ปี)
                  </option>
                ))}
              </select>
            </label>
            <label className="w-36 space-y-1">
              <span className="font-bold">อัตราค่าเสื่อม (%)</span>
              <input
                type="number"
                value={depRate}
                onChange={(e) => setDepRate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold text-center"
              />
            </label>
            {depQuery.data?.asset && (
              <button
                type="button"
                onClick={() => void openIndividualLedgerA4(depQuery.data!.asset)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" /> พิมพ์ทะเบียนคุมทรัพย์สิน A4 แนวตั้ง (PDF)
              </button>
            )}
          </div>

          {depQuery.data && (
            <div className="space-y-3">
              {/* Asset Photo + Quick QR Strip on Depreciation Tab */}
              <div className="rounded-xl border border-indigo-200 dark:border-slate-700 bg-indigo-50/40 dark:bg-slate-950 p-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {depQuery.data.asset.images?.[0] ? (
                    <img
                      src={depQuery.data.asset.images[0]}
                      alt={depQuery.data.asset.assetName}
                      className="w-16 h-16 rounded-xl object-cover border border-slate-200"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                      <Package className="w-6 h-6" />
                    </div>
                  )}
                  <div>
                    <div className="font-mono font-black text-indigo-700 dark:text-indigo-300">
                      {depQuery.data.asset.assetCode}
                    </div>
                    <div className="font-black text-sm text-slate-900 dark:text-white">
                      {depQuery.data.asset.assetName} ({depQuery.data.asset.modelBrand || '-'})
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {depQuery.data.asset.assetLocation} · ผู้รับผิดชอบ: {depQuery.data.asset.assetCustodian}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setQrDetailAsset(depQuery.data!.asset)}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 text-amber-300 font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <QrCode className="w-4 h-4" /> ดูรูปภาพ &amp; สติกเกอร์ QR
                </button>
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800 text-[11px] text-slate-600">
                    <th className="p-2.5">วัน เดือน ปี</th>
                    <th className="p-2.5">รายการ</th>
                    <th className="p-2.5 text-right">ค่าเสื่อมราคา/งวด</th>
                    <th className="p-2.5 text-right">ค่าเสื่อมสะสม</th>
                    <th className="p-2.5 text-right">มูลค่าสุทธิ</th>
                    <th className="p-2.5">หมายเหตุ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {depQuery.data.schedule.rows.map((r, idx) => (
                    <tr key={idx}>
                      <td className="p-2.5 font-mono">{r.date}</td>
                      <td className="p-2.5 font-bold">{r.description}</td>
                      <td className="p-2.5 text-right font-mono text-rose-600">
                        {r.annualDepreciation ? r.annualDepreciation.toLocaleString('th-TH', { minimumFractionDigits: 2 }) : '-'}
                      </td>
                      <td className="p-2.5 text-right font-mono">
                        {r.accumulated ? r.accumulated.toLocaleString('th-TH', { minimumFractionDigits: 2 }) : '-'}
                      </td>
                      <td className="p-2.5 text-right font-mono font-black text-emerald-700">
                        {r.netBookValue.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="p-2.5 text-slate-500">{r.remarks || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ANNUAL INSPECTION & REPAIR REQUESTS */}
      {subTab === 'repairs' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-xs">
            <h3 className="text-sm font-black flex items-center gap-1.5">
              <QrCode className="w-4 h-4 text-indigo-600" />
              บันทึกตรวจนับครุภัณฑ์ประจำปี 2569 (กรอกรหัส หค. หรือสแกน QR)
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={inspectCode}
                onChange={(e) => setInspectCode(e.target.value)}
                placeholder="เช่น หค.7440-0101-011/2568"
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono"
              />
              <select
                value={inspectStatus}
                onChange={(e) => setInspectStatus(e.target.value)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
              >
                <option value="ปกติ/ใช้อยู่">ปกติ/ใช้อยู่</option>
                <option value="ชำรุด">ชำรุด</option>
                <option value="เสื่อม">เสื่อม</option>
                <option value="ไม่ใช้">ไม่ใช้</option>
                <option value="สูญหาย">สูญหาย</option>
              </select>
            </div>
            <input
              value={inspectNotes}
              onChange={(e) => setInspectNotes(e.target.value)}
              placeholder="หมายเหตุการตรวจสอบ..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            />
            <button
              type="button"
              disabled={!inspectCode || saveInspectionMutation.isPending}
              onClick={() => saveInspectionMutation.mutate()}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black cursor-pointer disabled:opacity-50"
            >
              บันทึกผลตรวจสอบ
            </button>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 pt-2">
              {(d?.inspections || []).map((ins) => (
                <div key={ins.id} className="py-2 flex items-center justify-between">
                  <div>
                    <div className="font-mono font-black text-indigo-700">{ins.assetCode}</div>
                    <div className="text-[10.5px] text-slate-500">
                      {ins.date} · โดย {ins.inspector} {ins.notes ? `· ${ins.notes}` : ''}
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-black text-[10.5px]">
                    {ins.status}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-xs">
            <h3 className="text-sm font-black flex items-center gap-1.5">
              <Wrench className="w-4 h-4 text-amber-600" />
              รายการแจ้งซ่อมครุภัณฑ์ ({d?.repairRequests.length ?? 0})
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {(d?.repairRequests || []).map((r) => (
                <div key={r.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-mono font-black">{r.assetId}</div>
                    <div className="font-bold text-slate-700 dark:text-slate-300">{r.description}</div>
                    <div className="text-[10.5px] text-slate-500">
                      แจ้งเมื่อ {r.dateReported} โดย {r.reporter}
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-black text-[10.5px] shrink-0">
                    {r.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: OFFICIAL A4 PORTRAIT REPORT DATABASE SNAPSHOTS */}
      {subTab === 'reports_db' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black flex items-center gap-1.5">
                <History className="w-4 h-4 text-violet-600" />
                ฐานข้อมูลรายงานครุภัณฑ์ A4 แนวตั้ง (Asset Report Snapshots)
              </h3>
              <p className="text-[11px] text-slate-500">
                จัดเก็บประวัติรายงานภาพรวมและทะเบียนคุมรายชิ้นไว้ในฐานข้อมูล สามารถเรียกเปิดดูและส่งออก PDF (TH Sarabun 16/18pt) ย้อนหลังได้ทุกเมื่อ
              </p>
            </div>
            <button
              type="button"
              onClick={() => openOverviewA4Report(d?.items || [], 'ครุภัณฑ์ทั้งหมดในโรงเรียน')}
              className="px-4 py-2 rounded-full bg-violet-600 hover:bg-violet-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> สร้างและบันทึกรีพอร์ต A4 แนวตั้งใหม่
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(d?.reportSnapshots || []).map((snap) => (
              <div key={snap.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-violet-100 text-violet-800 font-mono font-black text-[11px]">
                      {snap.reportCode}
                    </span>
                    <span className="font-black text-slate-900 dark:text-white">{snap.titleTh}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {snap.totalItems} รายการ · มูลค่า {snap.totalValue.toLocaleString('th-TH')} บาท · จัดทำโดย{' '}
                    {snap.createdBy} · {new Date(snap.createdAt).toLocaleDateString('th-TH')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setReportModal({
                      open: true,
                      mode: snap.reportType,
                      titleTh: snap.titleTh,
                      reportCode: snap.reportCode,
                      fiscalYear: snap.fiscalYear,
                      filterSummary: snap.filterSummary,
                      items: snap.snapshotItems,
                      singleAsset: snap.snapshotItems[0] || null,
                      depreciationRows: [],
                      canSaveToDb: false,
                    })
                  }
                  className="px-3.5 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> เปิดดู / พิมพ์ PDF (A4 แนวตั้ง)
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: 100% NATIVE KRUPOCK.COM DATABASE MANAGEMENT */}
      {subTab === 'gas_link' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/40 dark:to-teal-950/30 p-5 space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-black">
                  <CheckCircle2 className="w-3.5 h-3.5" /> 100% NATIVE KRUPOCK.COM DATABASE
                </span>
                <h3 className="text-base font-black text-emerald-900 dark:text-emerald-200 mt-1">
                  โอนย้ายข้อมูลทั้งหมดเข้าสู่ฐานข้อมูล KRUPOCK.COM แบบ 100% แล้ว
                </h3>
                <p className="text-xs text-emerald-800/80 dark:text-emerald-300/80">
                  ระบบทำงานอิสระบนฐานข้อมูลของ KRUPOCK.COM เต็มรูปแบบ (ไม่ต้องพึ่งพา Google Apps Script หรือ Google Sheets ภายนอกอีกต่อไป)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportNativeBackup}
                  className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <Download className="w-3.5 h-3.5" /> สำรองฐานข้อมูล (.JSON)
                </button>
                <label className="px-4 py-2 rounded-full bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 font-black inline-flex items-center gap-1.5 cursor-pointer hover:bg-emerald-50">
                  <Upload className="w-3.5 h-3.5" /> นำเข้า / กู้คืน (.JSON)
                  <input
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImportNativeBackup}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 pt-1">
              {[
                { label: 'ครุภัณฑ์ใน DB', value: `${d?.items.length ?? 0} รายการ` },
                { label: 'ประเภท สพฐ.', value: `${d?.assetTypes.length ?? 0} ประเภท` },
                { label: 'สถานที่/อาคาร', value: `${d?.locations.length ?? 0} แห่ง` },
                { label: 'รอบตรวจสอบ', value: `${d?.inspectionPeriods.length ?? 0} ปีงบฯ` },
                { label: 'แจ้งซ่อม/ตรวจนับ', value: `${(d?.repairRequests.length ?? 0) + (d?.inspections.length ?? 0)} รายการ` },
                { label: 'รีพอร์ต A4 ใน DB', value: `${d?.reportSnapshots.length ?? 0} ฉบับ` },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl bg-white/90 dark:bg-slate-900/90 border border-emerald-200/80 dark:border-emerald-800/60 p-2.5 text-center"
                >
                  <div className="text-[10px] text-slate-500 font-bold">{stat.label}</div>
                  <div className="text-sm font-black text-emerald-700 dark:text-emerald-300 mt-0.5">
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Manage Asset Types directly in KRUPOCK.COM DB */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h4 className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <Database className="w-4 h-4 text-indigo-600" /> จัดการประเภทครุภัณฑ์ในฐานข้อมูล ({d?.assetTypes.length ?? 0})
              </h4>
              <div className="flex gap-2">
                <input
                  value={newTypeName}
                  onChange={(e) => setNewTypeName(e.target.value)}
                  placeholder="เพิ่มประเภทครุภัณฑ์ใหม่..."
                  className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                />
                <button
                  type="button"
                  disabled={!newTypeName.trim() || addTypeMutation.isPending}
                  onClick={() => addTypeMutation.mutate()}
                  className="px-4 py-1.5 rounded-xl bg-indigo-600 text-white font-black disabled:opacity-50 cursor-pointer"
                >
                  + เพิ่ม
                </button>
              </div>
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-[11px]">
                {(d?.assetTypes || []).map((t) => (
                  <div key={t.id} className="py-1.5 flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">{t.name}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Manage Locations directly in KRUPOCK.COM DB */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h4 className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <Database className="w-4 h-4 text-teal-600" /> จัดการสถานที่/อาคารเรียนในฐานข้อมูล ({d?.locations.length ?? 0})
              </h4>
              <div className="flex gap-2">
                <input
                  value={newLocationName}
                  onChange={(e) => setNewLocationName(e.target.value)}
                  placeholder="ชื่อห้อง/อาคาร..."
                  className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                />
                <button
                  type="button"
                  disabled={!newLocationName.trim() || addLocationMutation.isPending}
                  onClick={() => addLocationMutation.mutate()}
                  className="px-4 py-1.5 rounded-xl bg-teal-600 text-white font-black disabled:opacity-50 cursor-pointer"
                >
                  + เพิ่ม
                </button>
              </div>
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-[11px]">
                {(d?.locations || []).map((l) => (
                  <div key={l.id} className="py-1.5 flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">{l.name}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Optional Collapsed Historical Reference */}
          {d?.integrationConfig && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4">
              <button
                type="button"
                onClick={() => setShowLegacyArchive((v) => !v)}
                className="w-full flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-400 cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5" /> ประวัติอ้างอิงแหล่งข้อมูลเดิมก่อนโอนย้าย (ปิดการพึ่งพาระบบภายนอกแล้ว)
                </span>
                <span>{showLegacyArchive ? 'ซ่อน ▲' : 'ดูข้อมูลอ้างอิงเดิม ▼'}</span>
              </button>
              {showLegacyArchive && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11px] mt-3">
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-400 font-bold">Original Spreadsheet ID (Archived)</div>
                    <div className="font-mono break-all">{d.integrationConfig.googleSpreadsheetId}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-400 font-bold">Original Drive Folder ID (Archived)</div>
                    <div className="font-mono break-all">{d.integrationConfig.driveFolderId}</div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ADD ASSET MODAL */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setAddOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-[26px] bg-white dark:bg-slate-900 p-5 space-y-3 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black">เพิ่มครุภัณฑ์ใหม่เข้าทะเบียนโรงเรียนบ้านหาดเค็ด</h3>
              <button type="button" onClick={() => setAddOpen(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="font-bold">รหัสครุภัณฑ์ หค. *</span>
                <input
                  value={newAsset.assetCode}
                  onChange={(e) => setNewAsset({ ...newAsset, assetCode: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5 font-mono font-bold"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">ชื่อครุภัณฑ์ *</span>
                <input
                  value={newAsset.assetName}
                  onChange={(e) => setNewAsset({ ...newAsset, assetName: e.target.value })}
                  placeholder="เช่น เครื่องพิมพ์เลเซอร์"
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5 font-bold"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">ยี่ห้อ/รุ่น</span>
                <input
                  value={newAsset.modelBrand}
                  onChange={(e) => setNewAsset({ ...newAsset, modelBrand: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">ราคา (บาท)</span>
                <input
                  type="number"
                  value={newAsset.assetPrice}
                  onChange={(e) => setNewAsset({ ...newAsset, assetPrice: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1 col-span-2">
                <span className="font-bold">ประเภทครุภัณฑ์</span>
                <select
                  value={newAsset.assetType}
                  onChange={(e) => setNewAsset({ ...newAsset, assetType: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5"
                >
                  {(d?.assetTypes || []).map((t) => (
                    <option key={t.id} value={t.name}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold">สถานที่ตั้ง</span>
                <select
                  value={newAsset.assetLocation}
                  onChange={(e) => setNewAsset({ ...newAsset, assetLocation: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5"
                >
                  {(d?.locations || []).map((l) => (
                    <option key={l.id} value={l.name}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold">ผู้รับผิดชอบ</span>
                <input
                  value={newAsset.assetCustodian}
                  onChange={(e) => setNewAsset({ ...newAsset, assetCustodian: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5"
                />
              </label>
              <label className="space-y-1 col-span-2">
                <span className="font-bold">อัปโหลดรูปภาพครุภัณฑ์ (รองรับหลายรูป · ส่งเก็บ Google Drive อัตโนมัติ)</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={async (e) => {
                    const files = Array.from(e.target.files || []);
                    if (files.length === 0) return;
                    const urls: string[] = [];
                    for (const f of files.slice(0, 6)) {
                      urls.push(await resizeImageFileToDataUrl(f, 1200, 1200, 0.8, 'assets'));
                    }
                    setNewAsset((prev) => ({ ...prev, images: [...prev.images, ...urls] }));
                    e.target.value = '';
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-[11px]"
                />
                {newAsset.images.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-1.5">
                    {newAsset.images.map((img, i) => (
                      <div key={i} className="relative">
                        <img
                          src={img}
                          alt={`preview-${i}`}
                          className="w-16 h-16 rounded-xl border border-slate-200 object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setNewAsset((prev) => ({
                              ...prev,
                              images: prev.images.filter((_, idx) => idx !== i),
                            }))
                          }
                          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-600 text-white text-[10px] font-black cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 font-bold cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={!newAsset.assetCode || !newAsset.assetName || createAssetMutation.isPending}
                onClick={() => createAssetMutation.mutate()}
                className="px-5 py-2 rounded-xl bg-indigo-600 text-white font-black cursor-pointer disabled:opacity-50"
              >
                บันทึกครุภัณฑ์
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OFFICIAL A4 PORTRAIT REPORT MODAL (TH SARABUN 16pt / 18pt BOLD) */}
      <AssetReportA4PortraitModal
        open={reportModal.open}
        onClose={() => setReportModal((p) => ({ ...p, open: false }))}
        mode={reportModal.mode}
        titleTh={reportModal.titleTh}
        reportCode={reportModal.reportCode}
        fiscalYear={reportModal.fiscalYear}
        filterSummary={reportModal.filterSummary}
        schoolName="โรงเรียนบ้านหาดเค็ด"
        affiliation="สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1"
        officerName={user?.fullName || 'นายปิยะพันธุ์ ขันไร่'}
        items={reportModal.items}
        singleAsset={reportModal.singleAsset}
        depreciationRows={reportModal.depreciationRows}
        onSaveToDatabase={
          reportModal.canSaveToDb ? () => saveReportSnapshotMutation.mutate() : undefined
        }
        isSavingDb={saveReportSnapshotMutation.isPending}
        onToast={showToast}
      />

      {/* ASSET QR CODE + MULTI-PHOTO DETAIL POP-UP MODAL */}
      <AssetQrDetailPopupModal
        open={Boolean(qrDetailAsset)}
        asset={qrDetailAsset}
        schoolName="โรงเรียนบ้านหาดเค็ด"
        onClose={() => setQrDetailAsset(null)}
        onOpenIndividualA4={(asset) => {
          setQrDetailAsset(null);
          void openIndividualLedgerA4(asset);
        }}
        onQuickInspect={(asset) => {
          setQrDetailAsset(null);
          setInspectCode(asset.assetCode);
          setSubTab('repairs');
          showToast(`กรอกรหัส ${asset.assetCode} ในฟอร์มตรวจนับประจำปีแล้ว`);
        }}
        onAddPhoto={async (asset, dataUrl) => {
          await updateAssetPhotosMutation.mutateAsync({
            id: asset.id,
            images: [...(asset.images || []), dataUrl],
          });
        }}
        onRemovePhoto={async (asset, idx) => {
          await updateAssetPhotosMutation.mutateAsync({
            id: asset.id,
            images: (asset.images || []).filter((_, i) => i !== idx),
          });
        }}
      />

      {/* ASSET QR CODE SCANNER MODAL */}
      <AssetQrScannerModal
        open={qrScannerOpen}
        assets={d?.items || []}
        onClose={() => setQrScannerOpen(false)}
        onAssetDetected={(asset) => setQrDetailAsset(asset)}
      />
    </div>
  );
};
