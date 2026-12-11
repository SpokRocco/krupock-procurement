import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  CloudUpload,
  Code2,
  Copy,
  Database,
  Download,
  ExternalLink,
  FileCode2,
  FileJson,
  HardDriveDownload,
  History,
  Loader2,
  RefreshCw,
  Server,
  ShieldCheck,
  Table2,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../../lib/apiClient';
import { triggerBlobDownload } from '../../lib/pdfGenerator';

interface PostgresTableInfo {
  table_name: string;
  column_count: number;
  columns: Array<{
    column_name: string;
    data_type: string;
    is_nullable: string;
    column_default: string | null;
  }>;
}

interface BackupLogDto {
  id: string;
  backup_target:
    | 'GOOGLE_DRIVE'
    | 'LOCAL_JSON'
    | 'LOCAL_SQL'
    | 'SUPABASE_AUTO_15D'
    | 'SUPABASE_CLOUD';
  file_name: string;
  drive_file_id: string | null;
  drive_file_url: string | null;
  tables_count: number;
  total_records: number;
  size_bytes: number;
  status: 'SUCCESS' | 'FAILED';
  error_message: string | null;
  performed_by: string;
  note: string;
  created_at: string;
}

interface SupabaseSnapshotMetaDto {
  id: string;
  file_name: string;
  backup_source: 'AUTO_15D_SCHEDULE' | 'MANUAL_SUPABASE';
  schedule_execution_id: string | null;
  tables_count: number;
  total_records: number;
  size_bytes: number;
  drive_file_url: string | null;
  performed_by: string;
  note: string;
  created_at: string;
}

interface BackupStatusDto {
  ok: boolean;
  supabaseConfigured: boolean;
  autoBackup?: {
    enabled: boolean;
    intervalDays: number;
    cronExpression: string;
    timezone: string;
    retentionCount: number;
    alsoMirrorToDrive: boolean;
    nextScheduledRunIso: string;
    storedSnapshotsCount: number;
    lastSnapshotAt: string | null;
  };
  supabaseSnapshots?: SupabaseSnapshotMetaDto[];
  gas: {
    configured: boolean;
    hasGasUrl: boolean;
    hasGasSecret: boolean;
    backupFolderName: string;
  };
  postgresTables: PostgresTableInfo[];
  collectionStats: Array<{ name: string; count: number }>;
  logs: BackupLogDto[];
  timestamp: string;
}

const GAS_SCRIPT_TEMPLATE = `// Google Apps Script (Code.gs) — KRUPOCK.COM Image Upload & Supabase Backup Gateway
// Deploy as Web App: Execute as "Me", Who has access: "Anyone"
const SECRET_KEY = "YOUR_GAS_SECRET_KEY_HERE"; // ตั้งให้ตรงกับ GAS_SECRET_KEY ใน .env / Vercel
const ROOT_IMAGE_FOLDER = "Krupock_Uploaded_Images";
const ROOT_BACKUP_FOLDER = "Krupock_Supabase_Backups";

function getOrCreateFolder(parent, name) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents || "{}");
    if (!body.secretKey || body.secretKey !== SECRET_KEY) {
      return jsonOut({ ok: false, error: "Invalid secretKey" });
    }

    if (body.action === "uploadImage") {
      var root = getOrCreateFolder(DriveApp.getRootFolder(), ROOT_IMAGE_FOLDER);
      var sub = getOrCreateFolder(root, body.subFolder || "general");
      var bytes = Utilities.base64Decode(body.base64Data);
      var blob = Utilities.newBlob(bytes, body.mimeType || "image/jpeg", body.fileName || ("img_" + Date.now() + ".jpg"));
      var file = sub.createFile(blob);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      var fileId = file.getId();
      return jsonOut({
        ok: true,
        fileId: fileId,
        directUrl: "https://lh3.googleusercontent.com/d/" + fileId
      });
    }

    if (body.action === "backupDatabase") {
      var backupRoot = getOrCreateFolder(DriveApp.getRootFolder(), body.folderName || ROOT_BACKUP_FOLDER);
      var bName = body.fileName || ("Krupock_FullBackup_" + Date.now() + ".json");
      var bFile = backupRoot.createFile(bName, body.jsonContent || "{}", MimeType.PLAIN_TEXT);
      return jsonOut({
        ok: true,
        fileId: bFile.getId(),
        fileUrl: bFile.getUrl()
      });
    }

    return jsonOut({ ok: false, error: "Unknown action: " + body.action });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}`;

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const SuperAdminBackupPage: React.FC = () => {
  const qc = useQueryClient();
  const [backupNote, setBackupNote] = useState('');
  const [toast, setToast] = useState<{ msg: string; tone: 'ok' | 'err' } | null>(null);
  const [expandedTable, setExpandedTable] = useState<string | null>(null);
  const [showGasGuide, setShowGasGuide] = useState(false);

  const showToast = (msg: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ msg, tone });
    window.setTimeout(() => setToast(null), 5500);
  };

  const statusQuery = useQuery({
    queryKey: ['system-backup-status'],
    queryFn: () => apiRequest<BackupStatusDto>('/system/backup/status'),
  });

  const backupToDriveMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ ok: boolean; log: BackupLogDto }>('/system/backup/drive', {
        method: 'POST',
        body: JSON.stringify({ note: backupNote.trim() || undefined }),
      }),
    onSuccess: async (res) => {
      setBackupNote('');
      await qc.invalidateQueries({ queryKey: ['system-backup-status'] });
      showToast(
        `สำรองฐานข้อมูลและ Schema ไปยัง Google Drive (Krupock_Supabase_Backups/${res.log.file_name}) สำเร็จเรียบร้อย!`,
        'ok'
      );
    },
    onError: async (e) => {
      await qc.invalidateQueries({ queryKey: ['system-backup-status'] });
      showToast(e instanceof Error ? e.message : 'สำรองข้อมูลไปยัง Google Drive ไม่สำเร็จ', 'err');
    },
  });

  const downloadLocalMutation = useMutation({
    mutationFn: (format: 'json' | 'sql') =>
      apiRequest<{
        ok: boolean;
        fileName: string;
        mimeType: string;
        content: string;
        log: BackupLogDto;
      }>('/system/backup/download', {
        method: 'POST',
        body: JSON.stringify({ format }),
      }),
    onSuccess: async (res) => {
      const blob = new Blob([res.content], { type: res.mimeType });
      triggerBlobDownload(blob, res.fileName);
      await qc.invalidateQueries({ queryKey: ['system-backup-status'] });
      showToast(`ดาวน์โหลดไฟล์สำรอง "${res.fileName}" ลงเครื่องเรียบร้อยแล้ว (บันทึกประวัติลง backup_logs แล้ว)`, 'ok');
    },
    onError: (e) =>
      showToast(e instanceof Error ? e.message : 'ดาวน์โหลดไฟล์ Backup ไม่สำเร็จ', 'err'),
  });

  const backupToSupabaseMutation = useMutation({
    mutationFn: (asAuto15d: boolean) =>
      apiRequest<{ ok: boolean; snapshot: SupabaseSnapshotMetaDto; log: BackupLogDto }>(
        '/system/backup/supabase',
        {
          method: 'POST',
          body: JSON.stringify({ note: backupNote.trim() || undefined, asAuto15d }),
        }
      ),
    onSuccess: async (res) => {
      setBackupNote('');
      await qc.invalidateQueries({ queryKey: ['system-backup-status'] });
      showToast(
        `สำรองฐานข้อมูลและ Schema เก็บลง Supabase (${res.snapshot.file_name} · ${formatBytes(res.snapshot.size_bytes)}) เรียบร้อยแล้ว!`,
        'ok'
      );
    },
    onError: (e) =>
      showToast(e instanceof Error ? e.message : 'สำรองข้อมูลลงฐานข้อมูล Supabase ไม่สำเร็จ', 'err'),
  });

  const updateAutoConfigMutation = useMutation({
    mutationFn: (patch: { enabled?: boolean; retentionCount?: number; alsoMirrorToDrive?: boolean }) =>
      apiRequest('/system/backup/auto-config', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['system-backup-status'] });
      showToast('บันทึกการตั้งค่าระบบ Auto-Backup ทุก 15 วันเรียบร้อยแล้ว!', 'ok');
    },
    onError: (e) =>
      showToast(e instanceof Error ? e.message : 'บันทึกตั้งค่า Auto-Backup ไม่สำเร็จ', 'err'),
  });

  const downloadSupabaseSnapshotMutation = useMutation({
    mutationFn: ({ id, format }: { id: string; format: 'json' | 'sql' }) =>
      apiRequest<{ ok: boolean; fileName: string; mimeType: string; content: string }>(
        `/system/backup/supabase/${encodeURIComponent(id)}/download?format=${format}`
      ),
    onSuccess: (res) => {
      const blob = new Blob([res.content], { type: res.mimeType });
      triggerBlobDownload(blob, res.fileName);
      showToast(`ดาวน์โหลดไฟล์สำรองจาก Supabase "${res.fileName}" เรียบร้อยแล้ว!`, 'ok');
    },
    onError: (e) =>
      showToast(e instanceof Error ? e.message : 'ดาวน์โหลดชุดสำรองจาก Supabase ไม่สำเร็จ', 'err'),
  });

  const deleteSupabaseSnapshotMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/system/backup/supabase/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['system-backup-status'] });
      showToast('ลบชุดสำรองข้อมูลออกจาก Supabase เรียบร้อยแล้ว', 'ok');
    },
    onError: (e) =>
      showToast(e instanceof Error ? e.message : 'ลบชุดสำรองข้อมูลไม่สำเร็จ', 'err'),
  });

  const d = statusQuery.data;
  const totalRecords = (d?.collectionStats || []).reduce((acc, c) => acc + c.count, 0);

  return (
    <div className="space-y-5">
      {/* Super Admin Exclusive Banner */}
      <div className="rounded-[26px] bg-gradient-to-r from-slate-900 via-indigo-900 to-emerald-800 text-white p-5 sm:p-6 shadow-xl flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-400/40 text-emerald-200 text-[11px] font-black">
            <ShieldCheck className="w-3.5 h-3.5" />
            SUPER ADMIN ONLY · DATABASE &amp; SCHEMA BACKUP VAULT
          </div>
          <h1 className="text-xl sm:text-2xl font-black flex items-center gap-2">
            <HardDriveDownload className="w-6 h-6 text-emerald-300 shrink-0" />
            <span>สำรองข้อมูลระบบ &amp; โครงสร้าง Database Schema</span>
          </h1>
          <p className="text-xs text-slate-200 leading-relaxed">
            ดึงโครงสร้างตาราง คอลัมน์ ชนิดข้อมูล (PostgreSQL Schema) และข้อมูลทั้งหมดในระบบ KRUPOCK.COM
            สำรองเก็บไว้ในโฟลเดอร์ <code className="px-1.5 py-0.5 rounded bg-white/15 font-mono">Krupock_Supabase_Backups</code> บน Google Drive หรือดาวน์โหลดไฟล์ JSON / SQL ลงเครื่องได้ทันที
          </p>
        </div>

        <button
          type="button"
          onClick={() => void statusQuery.refetch()}
          disabled={statusQuery.isFetching}
          className="px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${statusQuery.isFetching ? 'animate-spin' : ''}`} />
          รีเฟรชสถานะ
        </button>
      </div>

      {toast && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs font-black flex items-center gap-2 ${
            toast.tone === 'ok'
              ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
              : 'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
          }`}
        >
          {toast.tone === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Telemetry KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] font-bold text-slate-500">ตาราง Supabase Postgres</div>
          <div className="text-2xl font-black text-indigo-700 dark:text-indigo-300 mt-1 tabular-nums">
            {d?.postgresTables?.length ?? 0} ตาราง
          </div>
          <div className="text-[10.5px] text-slate-400 mt-0.5">Schema: public (Postgres 17)</div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] font-bold text-slate-500">ข้อมูลทั้งหมดในแพลตฟอร์ม</div>
          <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300 mt-1 tabular-nums">
            {totalRecords.toLocaleString('th-TH')} รายการ
          </div>
          <div className="text-[10.5px] text-slate-400 mt-0.5">
            {(d?.collectionStats || []).length} คอลเลกชันข้อมูล
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] font-bold text-slate-500">การเชื่อมต่อ Google Drive (GAS)</div>
          <div
            className={`text-sm font-black mt-1.5 ${
              d?.gas?.configured ? 'text-emerald-600' : 'text-amber-600'
            }`}
          >
            {d?.gas?.configured
              ? '● พร้อมเชื่อมต่อ Google Drive'
              : '○ รอตั้งค่า GAS_WEBAPP_URL / SECRET'}
          </div>
          <div className="text-[10.5px] text-slate-400 mt-0.5 font-mono truncate">
            Folder: {d?.gas?.backupFolderName || 'Krupock_Supabase_Backups'}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] font-bold text-slate-500">ประวัติการสำรอง (backup_logs)</div>
          <div className="text-2xl font-black text-violet-700 dark:text-violet-300 mt-1 tabular-nums">
            {(d?.logs || []).length} ครั้ง
          </div>
          <div className="text-[10.5px] text-slate-400 mt-0.5">
            ล่าสุด:{' '}
            {d?.logs?.[0]?.created_at
              ? new Date(d.logs[0].created_at).toLocaleDateString('th-TH')
              : 'ยังไม่มีประวัติ'}
          </div>
        </div>
      </div>

      {/* Automated 15-Day Supabase Cloud Auto-Backup Control Card */}
      <div className="rounded-[24px] border-2 border-indigo-200 dark:border-indigo-900/70 bg-gradient-to-br from-indigo-50/80 via-white to-sky-50/60 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/30 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 text-[10.5px] font-black">
              <CalendarClock className="w-3.5 h-3.5" />
              VERCEL SCHEDULE · AUTO-BACKUP EVERY 15 DAYS ON SUPABASE
            </div>
            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Server className="w-4 h-4 text-indigo-600" />
              ระบบออโต้แบ็คอัพอัตโนมัติทุก 15 วัน (เก็บลงฐานข้อมูล Supabase อัตโนมัติ)
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              ตั้งตารางเวลารันอัตโนมัติทุกวันที่ <b>1 และ 16 ของเดือน เวลา 02:00 น. (Asia/Bangkok)</b> (
              <code className="font-mono text-[11px]">0 2 1,16 * *</code>) เก็บสแนปช็อตฐานข้อมูล + Schema SQL ไว้ในตาราง{' '}
              <code className="font-mono text-[11px] font-bold">public.database_backup_snapshots</code> บน Supabase โดยตรง
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={updateAutoConfigMutation.isPending}
              onClick={() =>
                updateAutoConfigMutation.mutate({
                  enabled: !(d?.autoBackup?.enabled ?? true),
                })
              }
              className={`px-4 py-2 rounded-full font-black text-xs transition cursor-pointer shadow-xs ${
                d?.autoBackup?.enabled ?? true
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-slate-200 hover:bg-slate-300 text-slate-700'
              }`}
            >
              {d?.autoBackup?.enabled ?? true
                ? '● เปิดใช้งาน Auto-Backup ทุก 15 วัน'
                : '○ ปิดชั่วคราว (คลิกเพื่อเปิด)'}
            </button>

            <select
              value={d?.autoBackup?.retentionCount ?? 12}
              disabled={updateAutoConfigMutation.isPending}
              onChange={(e) =>
                updateAutoConfigMutation.mutate({ retentionCount: Number(e.target.value) })
              }
              className="rounded-full border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-black text-indigo-900 dark:text-indigo-200"
            >
              <option value={6}>เก็บย้อนหลัง 6 ชุด (3 เดือน)</option>
              <option value={12}>เก็บย้อนหลัง 12 ชุด (6 เดือน)</option>
              <option value={24}>เก็บย้อนหลัง 24 ชุด (1 ปี)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white/90 dark:bg-slate-950/70 p-3.5">
            <div className="text-[11px] font-bold text-slate-500">รอบรันอัตโนมัติถัดไป</div>
            <div className="text-sm font-black text-indigo-700 dark:text-indigo-300 mt-1">
              {d?.autoBackup?.nextScheduledRunIso
                ? new Date(d.autoBackup.nextScheduledRunIso).toLocaleString('th-TH', {
                    dateStyle: 'long',
                    timeStyle: 'short',
                  })
                : 'วันที่ 1 / 16 ของเดือน เวลา 02:00 น.'}
            </div>
            <div className="text-[10.5px] text-slate-400 mt-0.5">
              Cron: 0 2 1,16 * * (ทุก 15 วัน)
            </div>
          </div>

          <div className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white/90 dark:bg-slate-950/70 p-3.5">
            <div className="text-[11px] font-bold text-slate-500">ชุดสำรองที่เก็บไว้บน Supabase</div>
            <div className="text-sm font-black text-emerald-700 dark:text-emerald-300 mt-1">
              {(d?.supabaseSnapshots || []).length} / {d?.autoBackup?.retentionCount ?? 12} ชุด
            </div>
            <div className="text-[10.5px] text-slate-400 mt-0.5">
              ล่าสุด:{' '}
              {d?.autoBackup?.lastSnapshotAt
                ? new Date(d.autoBackup.lastSnapshotAt).toLocaleString('th-TH')
                : 'ยังไม่มีชุดสำรอง (กดทดสอบได้เลย)'}
            </div>
          </div>

          <div className="flex flex-col justify-center gap-2">
            <button
              type="button"
              disabled={backupToSupabaseMutation.isPending}
              onClick={() => backupToSupabaseMutation.mutate(false)}
              className="w-full rounded-2xl bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-600 hover:brightness-105 text-white px-4 py-3 font-black text-xs shadow-md cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              {backupToSupabaseMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Database className="w-4 h-4" />
              )}
              <span>
                {backupToSupabaseMutation.isPending
                  ? 'กำลังบันทึกชุดสำรองลง Supabase...'
                  : 'สำรองเก็บลงฐานข้อมูล Supabase ทันที'}
              </span>
            </button>
          </div>
        </div>

        {/* Supabase Stored Snapshots Vault Table */}
        <div className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-950 overflow-hidden">
          <div className="px-4 py-2.5 bg-indigo-50/70 dark:bg-slate-900 border-b border-indigo-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="font-black text-indigo-900 dark:text-indigo-200">
              คลังไฟล์สำรองบนฐานข้อมูล Supabase (public.database_backup_snapshots)
            </span>
            <span className="text-[11px] font-bold text-slate-500">
              {(d?.supabaseSnapshots || []).length} ชุด
            </span>
          </div>
          {(d?.supabaseSnapshots || []).length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400 font-bold">
              ยังไม่มีชุดสำรองในตาราง database_backup_snapshots — กดปุ่ม “สำรองเก็บลงฐานข้อมูล Supabase ทันที” เพื่อสร้างชุดแรก หรือรอระบบรันอัตโนมัติในรอบวันที่ 1 / 16 ของเดือน
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-900/70 text-[11px] text-slate-500">
                  <tr>
                    <th className="px-3.5 py-2.5 font-black">วัน-เวลาที่สำรอง</th>
                    <th className="px-3.5 py-2.5 font-black">ประเภท</th>
                    <th className="px-3.5 py-2.5 font-black">ชื่อชุดสำรอง</th>
                    <th className="px-3.5 py-2.5 font-black">ขนาด / ข้อมูล</th>
                    <th className="px-3.5 py-2.5 font-black text-right">ดาวน์โหลด / จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(d?.supabaseSnapshots || []).map((snap) => (
                    <tr key={snap.id} className="hover:bg-indigo-50/40 dark:hover:bg-slate-800/40">
                      <td className="px-3.5 py-2.5 whitespace-nowrap font-bold tabular-nums">
                        {new Date(snap.created_at).toLocaleString('th-TH')}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            snap.backup_source === 'AUTO_15D_SCHEDULE'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-indigo-100 text-indigo-800'
                          }`}
                        >
                          {snap.backup_source === 'AUTO_15D_SCHEDULE'
                            ? '⚡ Auto ทุก 15 วัน'
                            : '☁️ Supabase Cloud'}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-[11px] font-bold">
                        <div>{snap.file_name}</div>
                        {snap.note && (
                          <div className="font-sans text-[10px] text-slate-400">{snap.note}</div>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap tabular-nums text-slate-600 dark:text-slate-300">
                        {snap.tables_count} ตาราง · {snap.total_records.toLocaleString('th-TH')} แถว ·{' '}
                        <b>{formatBytes(snap.size_bytes)}</b>
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={downloadSupabaseSnapshotMutation.isPending}
                            onClick={() =>
                              downloadSupabaseSnapshotMutation.mutate({ id: snap.id, format: 'json' })
                            }
                            className="px-2.5 py-1 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-[10.5px] font-black cursor-pointer inline-flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" /> .JSON
                          </button>
                          <button
                            type="button"
                            disabled={downloadSupabaseSnapshotMutation.isPending}
                            onClick={() =>
                              downloadSupabaseSnapshotMutation.mutate({ id: snap.id, format: 'sql' })
                            }
                            className="px-2.5 py-1 rounded-full bg-amber-500 hover:bg-amber-600 text-white text-[10.5px] font-black cursor-pointer inline-flex items-center gap-1"
                          >
                            <FileCode2 className="w-3 h-3" /> .SQL
                          </button>
                          <button
                            type="button"
                            disabled={deleteSupabaseSnapshotMutation.isPending}
                            onClick={() => {
                              if (window.confirm(`ต้องการลบชุดสำรอง "${snap.file_name}" ออกจาก Supabase?`)) {
                                deleteSupabaseSnapshotMutation.mutate(snap.id);
                              }
                            }}
                            title="ลบชุดสำรองนี้"
                            className="p-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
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
      </div>

      {/* Primary Backup Actions Panel */}
      <div className="rounded-[24px] border border-emerald-200/80 dark:border-emerald-900/60 bg-gradient-to-br from-emerald-50/60 via-white to-indigo-50/50 dark:from-slate-900 dark:to-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Database className="w-4 h-4 text-emerald-600" />
              สั่งสำรองฐานข้อมูลและโครงสร้าง Schema ทันที
            </h2>
            <p className="text-xs text-slate-500">
              ชุดไฟล์ Backup ประกอบด้วย <code className="font-mono font-bold">metadata</code>,{' '}
              <code className="font-mono font-bold">schema</code> (คอลัมน์ &amp; Data Types จาก information_schema) และ{' '}
              <code className="font-mono font-bold">tables_data</code> ครบทุกตาราง
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowGasGuide((v) => !v)}
            className="px-3.5 py-1.5 rounded-full bg-slate-900 dark:bg-slate-800 text-white text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5 text-amber-300" />
            {showGasGuide ? 'ซ่อนคู่มือ .env & Code.gs' : 'คู่มือตั้งค่า .env & โค้ด Google Apps Script'}
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            value={backupNote}
            onChange={(e) => setBackupNote(e.target.value)}
            placeholder="หมายเหตุการสำรองข้อมูลครั้งนี้ (ไม่บังคับ) เช่น ก่อนปิดภาคเรียนที่ 2/2569..."
            className="flex-1 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-2.5 text-xs font-semibold"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Action 1: Backup Now to Google Drive */}
          <button
            type="button"
            disabled={backupToDriveMutation.isPending}
            onClick={() => backupToDriveMutation.mutate()}
            className="rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 hover:brightness-105 text-white p-4 text-left shadow-lg cursor-pointer disabled:opacity-60 transition flex items-center gap-3"
          >
            <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              {backupToDriveMutation.isPending ? (
                <Loader2 className="w-6 h-6 animate-spin" />
              ) : (
                <CloudUpload className="w-6 h-6" />
              )}
            </div>
            <div>
              <div className="font-black text-sm">
                {backupToDriveMutation.isPending
                  ? 'กำลังส่ง Backup ไป Google Drive...'
                  : 'สำรองข้อมูลทันที (Backup to Google Drive)'}
              </div>
              <div className="text-[11px] text-white/85 mt-0.5">
                เก็บในโฟลเดอร์ Krupock_Supabase_Backups
              </div>
            </div>
          </button>

          {/* Action 2: Download Local Full JSON Backup */}
          <button
            type="button"
            disabled={downloadLocalMutation.isPending}
            onClick={() => downloadLocalMutation.mutate('json')}
            className="rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-105 text-white p-4 text-left shadow-lg cursor-pointer disabled:opacity-60 transition flex items-center gap-3"
          >
            <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              {downloadLocalMutation.isPending ? (
                <Loader2 className="w-6 h-6 animate-spin" />
              ) : (
                <FileJson className="w-6 h-6" />
              )}
            </div>
            <div>
              <div className="font-black text-sm">ดาวน์โหลด Backup ลงเครื่อง (.JSON)</div>
              <div className="text-[11px] text-white/85 mt-0.5">
                รวม Schema + ข้อมูลทุกตารางครบ 100%
              </div>
            </div>
          </button>

          {/* Action 3: Download Local SQL DDL Schema */}
          <button
            type="button"
            disabled={downloadLocalMutation.isPending}
            onClick={() => downloadLocalMutation.mutate('sql')}
            className="rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 hover:brightness-105 text-white p-4 text-left shadow-lg cursor-pointer disabled:opacity-60 transition flex items-center gap-3"
          >
            <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              {downloadLocalMutation.isPending ? (
                <Loader2 className="w-6 h-6 animate-spin" />
              ) : (
                <FileCode2 className="w-6 h-6" />
              )}
            </div>
            <div>
              <div className="font-black text-sm">ดาวน์โหลด Schema DDL (.SQL)</div>
              <div className="text-[11px] text-white/85 mt-0.5">
                โครงสร้างตาราง คอลัมน์ และชนิดข้อมูล Postgres
              </div>
            </div>
          </button>
        </div>

        {/* Collapsible .env & Google Apps Script Setup Guide */}
        {showGasGuide && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-950 text-slate-100 p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-black text-amber-300">
                ตัวแปร Environment Variables ที่ต้องใส่ใน .env หรือ Vercel Project Settings:
              </div>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(GAS_SCRIPT_TEMPLATE);
                  showToast('คัดลอกโค้ด Google Apps Script (Code.gs) เรียบร้อยแล้ว!', 'ok');
                }}
                className="px-3 py-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3 h-3" /> คัดลอกโค้ด Code.gs
              </button>
            </div>
            <pre className="rounded-xl bg-slate-900 p-3 font-mono text-[11px] text-emerald-300 overflow-x-auto">{`GAS_WEBAPP_URL="https://script.google.com/macros/s/YOUR_DEPLOY_ID/exec"
GAS_SECRET_KEY="ตั้งรหัสลับยาวๆสำหรับเซิร์ฟเวอร์เท่านั้น_ห้ามเผยแพร่"
# (ไม่บังคับ) หากต้องการอ้างอิง URL ฝั่ง Vite:
VITE_GAS_WEBAPP_URL="https://script.google.com/macros/s/YOUR_DEPLOY_ID/exec"`}</pre>
            <div className="text-[11px] text-slate-300">
              * ระบบส่งคำขอผ่าน Server Proxy (<code>/api/media/upload-gdrive</code> และ <code>/api/system/backup/drive</code>) ทำให้ค่า <code>GAS_SECRET_KEY</code> ปลอดภัยอยู่บน Server 100% ไม่หลุดไปที่ Browser
            </div>
            <pre className="rounded-xl bg-slate-900 p-3 font-mono text-[10.5px] text-sky-200 overflow-x-auto max-h-72">
              {GAS_SCRIPT_TEMPLATE}
            </pre>
          </div>
        )}
      </div>

      {/* Live Supabase Postgres Schema Inspector */}
      <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <h2 className="text-sm font-black flex items-center gap-2 text-slate-900 dark:text-white">
          <Table2 className="w-4 h-4 text-indigo-600" />
          โครงสร้าง Database Schema ปัจจุบันบน Supabase ({d?.postgresTables?.length ?? 0} ตาราง)
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          {(d?.postgresTables || []).map((tbl) => {
            const isOpen = expandedTable === tbl.table_name;
            return (
              <div
                key={tbl.table_name}
                className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setExpandedTable(isOpen ? null : tbl.table_name)}
                  className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-indigo-50/60 dark:hover:bg-slate-800/60"
                >
                  <span className="font-mono font-black text-[11px] text-indigo-800 dark:text-indigo-300 truncate">
                    public.{tbl.table_name}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 text-[10px] font-bold text-slate-500 shrink-0">
                    {tbl.column_count} col
                  </span>
                </button>
                {isOpen && (
                  <div className="px-3 pb-2.5 pt-1 border-t border-slate-200/70 dark:border-slate-800 space-y-1 max-h-48 overflow-y-auto">
                    {tbl.columns.map((col) => (
                      <div
                        key={col.column_name}
                        className="flex items-center justify-between gap-2 text-[10.5px] font-mono"
                      >
                        <span className="font-bold text-slate-700 dark:text-slate-200 truncate">
                          {col.column_name}
                        </span>
                        <span className="text-slate-400 shrink-0">{col.data_type}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Backup History Log Table (public.backup_logs) */}
      <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-black flex items-center gap-2 text-slate-900 dark:text-white">
            <History className="w-4 h-4 text-emerald-600" />
            ประวัติการสำรองข้อมูล (Backup History Log · ตาราง public.backup_logs)
          </h2>
          <span className="text-xs font-bold text-slate-500">
            ทั้งหมด {(d?.logs || []).length} รายการ
          </span>
        </div>

        {(d?.logs || []).length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400 font-bold">
            ยังไม่มีประวัติการสำรองข้อมูล — กดปุ่ม “สำรองข้อมูลทันที” หรือ “ดาวน์โหลดลงเครื่อง” ด้านบนเพื่อเริ่มต้นได้เลยครับ
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-950 text-[11px] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-black">วัน-เวลา</th>
                  <th className="px-4 py-3 font-black">ช่องทาง</th>
                  <th className="px-4 py-3 font-black">ชื่อไฟล์ Backup</th>
                  <th className="px-4 py-3 font-black">ตาราง / รายการ / ขนาด</th>
                  <th className="px-4 py-3 font-black">ผู้ดำเนินการ</th>
                  <th className="px-4 py-3 font-black">สถานะ</th>
                  <th className="px-4 py-3 font-black text-right">ไฟล์ Google Drive</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(d?.logs || []).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 whitespace-nowrap font-bold tabular-nums">
                      {new Date(log.created_at).toLocaleString('th-TH')}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                          log.backup_target === 'GOOGLE_DRIVE'
                            ? 'bg-emerald-100 text-emerald-800'
                            : log.backup_target === 'SUPABASE_AUTO_15D'
                            ? 'bg-cyan-100 text-cyan-800'
                            : log.backup_target === 'SUPABASE_CLOUD'
                            ? 'bg-sky-100 text-sky-800'
                            : log.backup_target === 'LOCAL_SQL'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-indigo-100 text-indigo-800'
                        }`}
                      >
                        {log.backup_target === 'GOOGLE_DRIVE'
                          ? 'Google Drive'
                          : log.backup_target === 'SUPABASE_AUTO_15D'
                          ? 'Supabase Auto 15d'
                          : log.backup_target === 'SUPABASE_CLOUD'
                          ? 'Supabase DB'
                          : log.backup_target === 'LOCAL_SQL'
                          ? 'Local SQL'
                          : 'Local JSON'}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      <div>{log.file_name}</div>
                      {log.note && <div className="font-sans text-[10px] text-slate-400">{log.note}</div>}
                      {log.error_message && (
                        <div className="font-sans text-[10px] text-rose-600">{log.error_message}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300 tabular-nums">
                      {log.tables_count} ตาราง · {log.total_records.toLocaleString('th-TH')} แถว ·{' '}
                      <b>{formatBytes(log.size_bytes)}</b>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-semibold">{log.performed_by}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                          log.status === 'SUCCESS'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {log.status === 'SUCCESS' ? '✓ สำเร็จ' : '✕ ล้มเหลว'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {log.drive_file_url ? (
                        <a
                          href={log.drive_file_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-black"
                        >
                          <ExternalLink className="w-3 h-3" /> เปิดใน Drive
                        </a>
                      ) : log.backup_target !== 'GOOGLE_DRIVE' ? (
                        <span className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                          <Download className="w-3 h-3" /> ลงเครื่องแล้ว
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
