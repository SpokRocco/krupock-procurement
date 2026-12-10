import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Copy,
  FileDown,
  FileText,
  Loader2,
  Printer,
  RefreshCw,
  Save,
  Settings2,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  apiRequest,
  getStoredSession,
  SchoolReportHeaderFooterDto,
  SchoolStudentReportCardDto,
} from '../lib/apiClient';
import { generateA4PdfFromIframe, triggerBlobDownload } from '../lib/pdfGenerator';
import { useAuth } from '../context/AuthContext';
import { HomeroomSetupBar, LEVEL_GROUP_LABEL } from '../components/classroom/HomeroomSetupBar';

interface SchoolReportCardPageProps {
  onNavigate?: (route: string) => void;
}

const GRADE_LEVELS = ['ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6', 'ม.1', 'ม.2', 'ม.3'];
const EVAL_OPTIONS = ['ดีเยี่ยม', 'ดี', 'ผ่านเกณฑ์', 'ไม่ผ่าน'];
const API_BASE = import.meta.env.VITE_API_URL || '/api';

function scoreToGrade(score: number | null | undefined): number | null {
  if (score === null || score === undefined || Number.isNaN(Number(score))) return null;
  const s = Number(score);
  if (s >= 80) return 4;
  if (s >= 75) return 3.5;
  if (s >= 70) return 3;
  if (s >= 65) return 2.5;
  if (s >= 60) return 2;
  if (s >= 55) return 1.5;
  if (s >= 50) return 1;
  return 0;
}

export const SchoolReportCardPage: React.FC<SchoolReportCardPageProps> = ({ onNavigate }) => {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [reportViewMode, setReportViewMode] = useState<'class_cards' | 'level_summary'>('class_cards');
  const [gradeLevel, setGradeLevel] = useState(user?.homeroomGradeLevel || 'ม.1');
  const [roomNumber, setRoomNumber] = useState(user?.homeroomRoomNumber || '1');
  const [levelGroup, setLevelGroup] = useState(user?.homeroomLevelGroup || 'LOWER_SECONDARY');
  const [academicYear, setAcademicYear] = useState('2569');
  const [semester, setSemester] = useState('1');

  useEffect(() => {
    if (user?.homeroomGradeLevel && GRADE_LEVELS.includes(user.homeroomGradeLevel)) {
      setGradeLevel(user.homeroomGradeLevel);
    }
    if (user?.homeroomRoomNumber) setRoomNumber(user.homeroomRoomNumber);
    if (user?.homeroomLevelGroup) setLevelGroup(user.homeroomLevelGroup);
  }, [user?.homeroomGradeLevel, user?.homeroomRoomNumber, user?.homeroomLevelGroup]);

  const levelSummaryQuery = useQuery({
    queryKey: ['school-reports-level-summary', levelGroup, academicYear, semester],
    enabled: reportViewMode === 'level_summary',
    queryFn: () =>
      apiRequest<{
        ok: boolean;
        level_group: string;
        level_label: string;
        academic_year: string;
        semester: string;
        total_students: number;
        classes: Array<{
          grade_level: string;
          student_count: number;
          pp5_docs_count: number;
          graded_students: number;
          avg_gpa: number;
          pass_pct: number;
          students: Array<{
            student_id: string;
            student_number: number;
            student_code: string;
            full_name: string;
            grade_level: string;
            room_number: string;
            scored_subjects: number;
            total_subjects: number;
            gpa_term1: number;
            rtw_summary: string;
            traits_summary: string;
          }>;
        }>;
      }>(
        `/school-academic/school-reports/level-summary?level_group=${encodeURIComponent(
          levelGroup
        )}&academic_year=${encodeURIComponent(academicYear)}&semester=${encodeURIComponent(
          semester
        )}`
      ),
  });

  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [draftCard, setDraftCard] = useState<SchoolStudentReportCardDto | null>(null);
  const [hfConfig, setHfConfig] = useState<SchoolReportHeaderFooterDto | null>(null);
  const [showHeaderFooterEditor, setShowHeaderFooterEditor] = useState(true);
  const [toast, setToast] = useState('');

  // Live 1-Page A4 Preview Modal
  const [previewModal, setPreviewModal] = useState<{
    open: boolean;
    html: string;
    pageCount: number;
    fileBaseName: string;
    scope: 'single' | 'class';
    loading: boolean;
  }>({
    open: false,
    html: '',
    pageCount: 1,
    fileBaseName: 'school-report',
    scope: 'single',
    loading: false,
  });
  const [pdfBusy, setPdfBusy] = useState('');
  const [wordBusy, setWordBusy] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3800);
  };

  const reportsQuery = useQuery({
    queryKey: ['school-reports', gradeLevel, roomNumber, academicYear, semester],
    queryFn: () =>
      apiRequest<{
        ok: boolean;
        grade_level: string;
        room_number: string;
        academic_year: string;
        semester: string;
        defaultHeaderFooter: SchoolReportHeaderFooterDto;
        items: SchoolStudentReportCardDto[];
      }>(
        `/school-academic/school-reports?grade_level=${encodeURIComponent(
          gradeLevel
        )}&room_number=${encodeURIComponent(roomNumber)}&academic_year=${encodeURIComponent(
          academicYear
        )}&semester=${encodeURIComponent(semester)}`
      ),
  });

  const items = reportsQuery.data?.items || [];

  // Initialize Header/Footer config and first selected student when class loads
  useEffect(() => {
    if (!reportsQuery.data) return;
    if (reportsQuery.data.defaultHeaderFooter) {
      setHfConfig((prev) =>
        prev
          ? {
              ...prev,
              header_term_line: `ภาคเรียนที่ ${semester}   ปีการศึกษา ${academicYear}`,
            }
          : {
              ...reportsQuery.data!.defaultHeaderFooter,
              header_term_line: `ภาคเรียนที่ ${semester}   ปีการศึกษา ${academicYear}`,
            }
      );
    }
    if (items.length > 0) {
      const stillExists = items.find((i) => i.student_id === selectedStudentId);
      const chosen = stillExists || items[0];
      setSelectedStudentId(chosen.student_id);
      setDraftCard(chosen);
    } else {
      setSelectedStudentId('');
      setDraftCard(null);
    }
  }, [reportsQuery.data]);

  const handleSelectStudent = (card: SchoolStudentReportCardDto) => {
    setSelectedStudentId(card.student_id);
    setDraftCard({
      ...card,
      header_footer: hfConfig ? { ...card.header_footer, ...hfConfig } : card.header_footer,
    });
  };

  // Live GPA calculation on draftCard
  const liveMetrics = useMemo(() => {
    if (!draftCard) return { gpaT1: 0, gpaYear: 0 };
    const isSec = draftCard.grade_level.startsWith('ม.');
    let w1Sum = 0;
    let g1Sum = 0;
    let wYSum = 0;
    let gYSum = 0;
    for (const r of draftCard.scores) {
      const g1 = scoreToGrade(r.term1_score);
      const t1 = r.term1_score !== null && r.term1_score !== undefined ? Number(r.term1_score) : null;
      const t2 = r.term2_score !== null && r.term2_score !== undefined ? Number(r.term2_score) : null;
      const yScore =
        t1 !== null && t2 !== null ? (t1 + t2) / 2 : t1 !== null ? t1 : t2 !== null ? t2 : null;
      const gY = scoreToGrade(yScore);
      const w1 = isSec ? r.credits || 0.5 : r.hours_per_semester || 20;
      const wY = isSec ? r.credits || 0.5 : r.hours_per_year || 40;
      if (g1 !== null && w1 > 0) {
        w1Sum += w1;
        g1Sum += g1 * w1;
      }
      if (gY !== null && wY > 0) {
        wYSum += wY;
        gYSum += gY * wY;
      }
    }
    return {
      gpaT1: w1Sum > 0 ? Number((g1Sum / w1Sum).toFixed(2)) : 0,
      gpaYear: wYSum > 0 ? Number((gYSum / wYSum).toFixed(2)) : 0,
    };
  }, [draftCard]);

  const saveCardMutation = useMutation({
    mutationFn: (card: SchoolStudentReportCardDto) =>
      apiRequest<{ ok: boolean; item: SchoolStudentReportCardDto }>(
        `/school-academic/school-reports/${card.student_id}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            ...card,
            header_footer: hfConfig || card.header_footer,
          }),
        }
      ),
    onSuccess: async (res) => {
      setDraftCard(res.item);
      await qc.invalidateQueries({ queryKey: ['school-reports'] });
      showToast(`บันทึกรายงานผลการเรียนของ "${res.item.student_full_name}" เรียบร้อย!`);
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ'),
  });

  const saveHeaderFooterMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ ok: boolean; header_footer: SchoolReportHeaderFooterDto }>(
        '/school-academic/school-reports/header-footer',
        {
          method: 'PUT',
          body: JSON.stringify({
            header_footer: hfConfig,
            applyToClass: {
              grade_level: gradeLevel,
              room_number: roomNumber,
              academic_year: academicYear,
              semester,
            },
          }),
        }
      ),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['school-reports'] });
      showToast('บันทึกส่วนหัวและส่วนท้ายกระดาษสำหรับพิมพ์ทั้งชั้นเรียบร้อยแล้ว!');
    },
  });

  const syncFromPp5Mutation = useMutation({
    mutationFn: () =>
      apiRequest<{ ok: boolean; syncedCount: number }>(
        '/school-academic/school-reports/sync-from-pp5',
        {
          method: 'POST',
          body: JSON.stringify({
            grade_level: gradeLevel,
            room_number: roomNumber,
            academic_year: academicYear,
            semester,
          }),
        }
      ),
    onSuccess: async (res) => {
      await qc.invalidateQueries({ queryKey: ['school-reports'] });
      showToast(`ซิงค์คะแนนจากเล่ม ปพ.5 สำเร็จ (${res.syncedCount} คน)!`);
    },
  });

  const openA4Preview = async (scope: 'single' | 'class') => {
    setPreviewModal((prev) => ({ ...prev, open: true, loading: true, scope }));
    try {
      const payload =
        scope === 'single' && draftCard
          ? {
              draftCard: {
                ...draftCard,
                header_footer: hfConfig || draftCard.header_footer,
              },
              header_footer: hfConfig,
            }
          : {
              grade_level: gradeLevel,
              room_number: roomNumber,
              academic_year: academicYear,
              semester,
              header_footer: hfConfig,
            };

      const res = await apiRequest<{
        ok: boolean;
        pageCount: number;
        file_base_name: string;
        html: string;
      }>('/school-academic/school-reports/export/html', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setPreviewModal({
        open: true,
        html: res.html,
        pageCount: res.pageCount,
        fileBaseName: res.file_base_name,
        scope,
        loading: false,
      });
    } catch (err) {
      setPreviewModal((prev) => ({ ...prev, open: false, loading: false }));
      showToast(err instanceof Error ? err.message : 'ไม่สามารถสร้างตัวอย่าง A4 ได้');
    }
  };

  const handleDownloadPdf = async () => {
    if (!iframeRef.current) return;
    setPdfBusy('กำลังสร้าง PDF...');
    try {
      const res = await generateA4PdfFromIframe(
        iframeRef.current,
        `${previewModal.fileBaseName}.pdf`,
        (c, t) => setPdfBusy(`สร้าง PDF (${c}/${t})`)
      );
      triggerBlobDownload(res.blob, res.file.name);
      showToast(`ดาวน์โหลด PDF (${res.pageCount} แผ่น A4 · TH Sarabun 16pt) สำเร็จ!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'สร้างไฟล์ PDF ไม่สำเร็จ');
    } finally {
      setPdfBusy('');
    }
  };

  const handleDownloadWord = async () => {
    setWordBusy(true);
    try {
      const session = getStoredSession();
      const headers = new Headers({ 'Content-Type': 'application/json' });
      if (session.accessToken) headers.set('Authorization', `Bearer ${session.accessToken}`);
      if (session.previewRole) headers.set('X-Preview-Role', session.previewRole);

      const payload =
        previewModal.scope === 'single' && draftCard
          ? {
              draftCard: {
                ...draftCard,
                header_footer: hfConfig || draftCard.header_footer,
              },
              header_footer: hfConfig,
            }
          : {
              grade_level: gradeLevel,
              room_number: roomNumber,
              academic_year: academicYear,
              semester,
              header_footer: hfConfig,
            };

      const res = await fetch(`${API_BASE}/school-academic/school-reports/export/word`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('ดาวน์โหลดไฟล์ Word ไม่สำเร็จ');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${previewModal.fileBaseName}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 3500);
      showToast('ดาวน์โหลดไฟล์ Word Office 365 / Google Docs (.docx) เรียบร้อย!');
    } finally {
      setWordBusy(false);
    }
  };

  const isSecondary = gradeLevel.startsWith('ม.');

  return (
    <div className="space-y-5 text-xs">
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-full bg-slate-900 text-white text-xs font-extrabold shadow-2xl flex items-center gap-2 animate-popup-spring">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      {/* Homeroom & Level-Group Assignment Bar */}
      <HomeroomSetupBar
        onApplied={(g, r, lvl) => {
          if (GRADE_LEVELS.includes(g)) setGradeLevel(g);
          setRoomNumber(r);
          setLevelGroup(lvl);
        }}
        onToast={showToast}
      />

      {/* Mode Switcher: Per-Class Report Cards vs Level-Group Grade Submission */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setReportViewMode('class_cards')}
          className={`px-4 py-2 rounded-full font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
            reportViewMode === 'class_cards'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" /> รายงานผลรายชั้น / รายบุคคล (1 แผ่น A4)
        </button>
        <button
          type="button"
          onClick={() => setReportViewMode('level_summary')}
          className={`px-4 py-2 rounded-full font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
            reportViewMode === 'level_summary'
              ? 'bg-gradient-to-r from-[#FF5200] to-rose-600 text-white shadow-sm'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
          }`}
        >
          <Award className="w-3.5 h-3.5" /> สรุปส่งเกรดทั้งช่วงชั้น (ปพ. ระดับช่วงชั้น)
        </button>
      </div>

      {reportViewMode === 'level_summary' && (
        <div className="space-y-4">
          <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-black text-slate-800 dark:text-slate-100">เลือกช่วงชั้นส่งเกรด:</span>
              <select
                value={levelGroup}
                onChange={(e) => setLevelGroup(e.target.value)}
                className="rounded-xl border-2 border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-slate-950 px-3 py-1.5 font-black text-indigo-800 dark:text-indigo-200"
              >
                {Object.entries(LEVEL_GROUP_LABEL).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
              <span className="font-bold text-slate-500">
                ภาคเรียนที่ {semester}/{academicYear} · นักเรียนทั้งช่วงชั้น{' '}
                <b className="text-indigo-700">{levelSummaryQuery.data?.total_students ?? 0} คน</b>
              </span>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> พิมพ์สรุปส่งเกรดทั้งช่วงชั้น (A4)
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(levelSummaryQuery.data?.classes || []).map((cls) => (
              <div
                key={cls.grade_level}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="text-base font-black text-indigo-700 dark:text-indigo-300">
                    ระดับชั้น {cls.grade_level}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (GRADE_LEVELS.includes(cls.grade_level)) setGradeLevel(cls.grade_level);
                      setReportViewMode('class_cards');
                    }}
                    className="text-[11px] font-black text-orange-600 hover:underline cursor-pointer"
                  >
                    เปิด ปพ. รายชั้น →
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-950">
                    <div className="text-slate-500">นักเรียนทั้งหมด</div>
                    <div className="text-sm font-black">{cls.student_count} คน</div>
                  </div>
                  <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/30">
                    <div className="text-emerald-700">GPA เฉลี่ยชั้น</div>
                    <div className="text-sm font-black text-emerald-800">{cls.avg_gpa.toFixed(2)}</div>
                  </div>
                  <div className="p-2 rounded-xl bg-sky-50 dark:bg-sky-950/30">
                    <div className="text-sky-700">เล่ม ปพ.5 ในระบบ</div>
                    <div className="text-sm font-black text-sky-800">{cls.pp5_docs_count} เล่ม</div>
                  </div>
                  <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/30">
                    <div className="text-amber-800">ผ่านเกณฑ์ (GPA ≥ 1)</div>
                    <div className="text-sm font-black text-amber-900">{cls.pass_pct}%</div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-[24px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs overflow-x-auto">
            <h3 className="text-sm font-black text-slate-900 dark:text-white mb-2">
              บัญชีสรุปส่งเกรดรายบุคคลทั้งช่วงชั้น — {levelSummaryQuery.data?.level_label || LEVEL_GROUP_LABEL[levelGroup]}
            </h3>
            <table className="w-full min-w-[680px] text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-[11px]">
                  <th className="py-2 px-2">ชั้น/ห้อง</th>
                  <th className="py-2 px-2 text-center">เลขที่</th>
                  <th className="py-2 px-2">ชื่อ-สกุล</th>
                  <th className="py-2 px-2 text-center">วิชาที่มีคะแนน</th>
                  <th className="py-2 px-2 text-center">เกรดเฉลี่ย (GPA)</th>
                  <th className="py-2 px-2 text-center">อ่านคิดวิเคราะห์</th>
                  <th className="py-2 px-2 text-center">คุณลักษณะฯ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(levelSummaryQuery.data?.classes || []).flatMap((cls) =>
                  cls.students.map((stu) => (
                    <tr key={stu.student_id}>
                      <td className="py-2 px-2 font-black text-indigo-700">
                        {stu.grade_level}/{stu.room_number}
                      </td>
                      <td className="py-2 px-2 text-center font-bold">{stu.student_number}</td>
                      <td className="py-2 px-2 font-bold">{stu.full_name}</td>
                      <td className="py-2 px-2 text-center font-mono">
                        {stu.scored_subjects}/{stu.total_subjects || '-'}
                      </td>
                      <td className="py-2 px-2 text-center font-mono font-black text-emerald-700">
                        {stu.gpa_term1.toFixed(2)}
                      </td>
                      <td className="py-2 px-2 text-center">{stu.rtw_summary}</td>
                      <td className="py-2 px-2 text-center">{stu.traits_summary}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Hero Header */}
      <div className="rounded-[28px] bg-gradient-to-br from-indigo-800 via-violet-700 to-fuchsia-600 text-white p-5 sm:p-6 shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur text-[11px] font-extrabold">
              <Sparkles className="w-3.5 h-3.5 text-amber-200" />
              รูปแบบของสถานศึกษา · 1 คน = 1 แผ่นกระดาษ A4 เป๊ะ · TH Sarabun 16pt
            </span>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight">
              รายงานผลโรงเรียน — แบบรายงานผลการเรียนรายบุคคล (โรงเรียนบ้านหาดเค็ด)
            </h1>
            <p className="text-xs text-white/90">
              ดึงโครงสร้างรายวิชาและคะแนนจาก ปพ.5 อัตโนมัติ คำนวณเกรดเฉลี่ยภาคเรียน/ทั้งปี ปรับแก้ไขส่วนหัวและส่วนท้ายกระดาษก่อนสั่งพิมพ์หรือส่งออก PDF / Word ได้ทันที
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('/classroom/timetable?tab=curriculum')}
                className="px-4 py-2 rounded-full bg-white/20 hover:bg-white/30 text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CalendarDays className="w-4 h-4" /> จัดการโครงสร้างรายวิชา
              </button>
            )}
            <button
              type="button"
              disabled={syncFromPp5Mutation.isPending}
              onClick={() => syncFromPp5Mutation.mutate()}
              className="px-4 py-2 rounded-full bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${syncFromPp5Mutation.isPending ? 'animate-spin' : ''}`} />
              <span>ดึงคะแนนจาก ปพ.5 อัตโนมัติ</span>
            </button>
            <button
              type="button"
              disabled={items.length === 0}
              onClick={() => void openA4Preview('class')}
              className="px-4 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-4 h-4" /> พิมพ์ / PDF ทั้งชั้น ({items.length} แผ่น A4)
            </button>
          </div>
        </div>

        {/* Class & Term Selector Strip */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5 bg-white/15 backdrop-blur rounded-2xl p-1.5">
            {GRADE_LEVELS.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGradeLevel(g)}
                className={`px-3 py-1 rounded-xl font-black cursor-pointer transition ${
                  gradeLevel === g
                    ? 'bg-white text-indigo-900 shadow-xs'
                    : 'text-white/90 hover:bg-white/15'
                }`}
              >
                {g}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 bg-white/15 backdrop-blur rounded-2xl px-3 py-1.5">
            <span className="font-bold">ห้อง:</span>
            <input
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value)}
              className="w-10 rounded-lg bg-white text-slate-900 px-1.5 py-0.5 text-center font-black"
            />
            <span className="font-bold">ภาค:</span>
            <select
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              className="rounded-lg bg-white text-slate-900 px-2 py-0.5 font-black"
            >
              <option value="1">1</option>
              <option value="2">2</option>
              <option value="ฤดูร้อน">ฤดูร้อน</option>
            </select>
            <span className="font-bold">ปี:</span>
            <input
              type="number"
              min={2500}
              max={2999}
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              className="w-16 rounded-lg bg-white text-slate-900 px-1.5 py-0.5 text-center font-black"
            />
          </div>
        </div>
      </div>

      {/* Main 2-Pane Bento Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: Student List + Editable Header & Footer Panel */}
        <div className="lg:col-span-4 space-y-4">
          {/* Student List */}
          <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-600" />
                รายชื่อนักเรียน ชั้น {gradeLevel}/{roomNumber} ({items.length} คน)
              </h2>
            </div>

            {items.length === 0 ? (
              <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-4 text-center space-y-2">
                <p className="font-bold text-amber-900 dark:text-amber-200">
                  ยังไม่มีรายชื่อนักเรียนชั้น {gradeLevel}/{roomNumber} ในฐานข้อมูลโรงเรียน
                </p>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('/classroom/timetable?tab=roster')}
                    className="px-4 py-1.5 rounded-full bg-amber-500 text-white font-extrabold cursor-pointer"
                  >
                    ไปนำเข้านักเรียนชั้น {gradeLevel}/{roomNumber}
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
                {items.map((item) => {
                  const active = item.student_id === selectedStudentId;
                  return (
                    <button
                      key={item.student_id}
                      type="button"
                      onClick={() => handleSelectStudent(item)}
                      className={`w-full text-left py-2.5 px-2.5 rounded-xl flex items-center justify-between gap-2 cursor-pointer transition ${
                        active
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span
                          className={`w-6 h-6 rounded-full text-[11px] font-black flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-white/20 text-white'
                              : 'bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'
                          }`}
                        >
                          {item.student_number}
                        </span>
                        <div className="min-w-0">
                          <div className="font-extrabold truncate">{item.student_full_name}</div>
                          <div className={`text-[10px] font-mono ${active ? 'text-indigo-100' : 'text-slate-400'}`}>
                            รหัส {item.student_code || '-'}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className={`text-[11px] font-black tabular-nums ${active ? 'text-amber-200' : 'text-emerald-700 dark:text-emerald-400'}`}>
                          GPA {(item.gpa_term1 ?? 0).toFixed(2)}
                        </div>
                        <div className={`text-[9.5px] ${active ? 'text-white/80' : 'text-slate-400'}`}>
                          ทั้งปี {(item.gpa_yearly ?? 0).toFixed(2)}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Editable Header & Footer Configuration Before Printing */}
          {hfConfig && (
            <div className="rounded-[24px] border-2 border-indigo-200 dark:border-indigo-900 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-xs">
              <button
                type="button"
                onClick={() => setShowHeaderFooterEditor((v) => !v)}
                className="w-full flex items-center justify-between text-left cursor-pointer"
              >
                <span className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Settings2 className="w-4 h-4 text-indigo-600" />
                  แก้ไขส่วนหัว &amp; ส่วนท้ายกระดาษก่อนพิมพ์
                </span>
                <span className="text-[11px] font-bold text-indigo-600">
                  {showHeaderFooterEditor ? 'ซ่อน' : 'เปิดแก้ไข'}
                </span>
              </button>

              {showHeaderFooterEditor && (
                <div className="space-y-2.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <div className="text-[11px] font-black text-indigo-700 dark:text-indigo-300">
                    ส่วนหัวกระดาษ (Header)
                  </div>
                  <label className="block space-y-0.5">
                    <span className="font-bold">ชื่อเรื่องหลัก (ตัวหนา)</span>
                    <input
                      value={hfConfig.header_title}
                      onChange={(e) => setHfConfig({ ...hfConfig, header_title: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-bold"
                    />
                  </label>
                  <label className="block space-y-0.5">
                    <span className="font-bold">สังกัด / บรรทัดรอง</span>
                    <input
                      value={hfConfig.header_subtitle}
                      onChange={(e) => setHfConfig({ ...hfConfig, header_subtitle: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5"
                    />
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="col-span-2 space-y-0.5">
                      <span className="font-bold">ภาคเรียน / ปีการศึกษา</span>
                      <input
                        value={hfConfig.header_term_line}
                        onChange={(e) =>
                          setHfConfig({ ...hfConfig, header_term_line: e.target.value })
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="font-bold">ฟอนต์ (pt)</span>
                      <input
                        type="number"
                        min={13}
                        max={18}
                        value={hfConfig.font_size_pt}
                        onChange={(e) =>
                          setHfConfig({ ...hfConfig, font_size_pt: Number(e.target.value) || 16 })
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5 text-center font-bold"
                      />
                    </label>
                  </div>

                  <div className="text-[11px] font-black text-indigo-700 dark:text-indigo-300 pt-2">
                    ส่วนท้าย &amp; ผู้ลงนาม (Footer &amp; Signatures)
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-0.5">
                      <span className="font-bold">ผู้รายงาน 1 (ครูประจำชั้น)</span>
                      <input
                        value={hfConfig.reporter1_name}
                        onChange={(e) =>
                          setHfConfig({ ...hfConfig, reporter1_name: e.target.value })
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="font-bold">ตำแหน่งผู้รายงาน 1</span>
                      <input
                        value={hfConfig.reporter1_title}
                        onChange={(e) =>
                          setHfConfig({ ...hfConfig, reporter1_title: e.target.value })
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="font-bold">ครูประจำชั้นร่วม (เว้นว่างได้)</span>
                      <input
                        value={hfConfig.reporter2_name}
                        onChange={(e) =>
                          setHfConfig({ ...hfConfig, reporter2_name: e.target.value })
                        }
                        placeholder="เว้นว่างหากมี 1 ท่าน"
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="font-bold">นายทะเบียน (เว้นว่างได้)</span>
                      <input
                        value={hfConfig.registrar_name}
                        onChange={(e) =>
                          setHfConfig({ ...hfConfig, registrar_name: e.target.value })
                        }
                        placeholder="ชื่อนายทะเบียน"
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="font-bold">ผู้รับรอง (ผู้อำนวยการ)</span>
                      <input
                        value={hfConfig.certifier_name}
                        onChange={(e) =>
                          setHfConfig({ ...hfConfig, certifier_name: e.target.value })
                        }
                        placeholder="เว้นว่างไว้เติมเองได้"
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="font-bold">ตำแหน่งผู้รับรอง</span>
                      <input
                        value={hfConfig.certifier_title}
                        onChange={(e) =>
                          setHfConfig({ ...hfConfig, certifier_title: e.target.value })
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                      />
                    </label>
                  </div>

                  <label className="block space-y-0.5">
                    <span className="font-bold">ความเห็นครูประจำชั้น (แสดงบนใบรายงาน)</span>
                    <textarea
                      rows={2}
                      value={hfConfig.teacher_comment}
                      onChange={(e) =>
                        setHfConfig({ ...hfConfig, teacher_comment: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                    />
                  </label>

                  <label className="block space-y-0.5">
                    <span className="font-bold">ข้อความท้ายกระดาษ (Footer Note)</span>
                    <input
                      value={hfConfig.footer_note}
                      onChange={(e) => setHfConfig({ ...hfConfig, footer_note: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                    />
                  </label>

                  <div className="flex flex-wrap gap-3 pt-1">
                    <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={hfConfig.show_logo}
                        onChange={(e) => setHfConfig({ ...hfConfig, show_logo: e.target.checked })}
                      />
                      <span>แสดงตราโรงเรียน</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={hfConfig.show_parent_ack}
                        onChange={(e) =>
                          setHfConfig({ ...hfConfig, show_parent_ack: e.target.checked })
                        }
                      />
                      <span>แสดงช่องลงนามผู้ปกครอง</span>
                    </label>
                  </div>

                  <button
                    type="button"
                    disabled={saveHeaderFooterMutation.isPending}
                    onClick={() => saveHeaderFooterMutation.mutate()}
                    className="w-full py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>บันทึกส่วนหัว-ท้ายนี้สำหรับทั้งชั้น</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Individual Student Report Card Workbench */}
        <div className="lg:col-span-8 space-y-4">
          {!draftCard ? (
            <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-slate-500 font-bold">
              เลือกนักเรียนทางด้านซ้ายเพื่อตรวจสอบคะแนน แก้ไข และออกใบรายงานผลการเรียน 1 แผ่น A4
            </div>
          ) : (
            <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
              {/* Student Header Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                    ชั้น {draftCard.grade_level}/{draftCard.room_number} · เลขที่{' '}
                    {draftCard.student_number} · รหัสประจำตัว {draftCard.student_code || '-'}
                  </div>
                  <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                    {draftCard.student_full_name}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="px-3 py-1.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-center">
                    <div className="text-[9.5px] font-bold text-emerald-700 dark:text-emerald-300">
                      เกรดเฉลี่ย ท.1
                    </div>
                    <div className="text-sm font-black text-emerald-800 dark:text-emerald-200 tabular-nums">
                      {liveMetrics.gpaT1.toFixed(2)}
                    </div>
                  </div>
                  <div className="px-3 py-1.5 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-900 text-center">
                    <div className="text-[9.5px] font-bold text-indigo-700 dark:text-indigo-300">
                      เกรดเฉลี่ยทั้งปี
                    </div>
                    <div className="text-sm font-black text-indigo-800 dark:text-indigo-200 tabular-nums">
                      {liveMetrics.gpaYear.toFixed(2)}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={saveCardMutation.isPending}
                    onClick={() => saveCardMutation.mutate(draftCard)}
                    className="px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" /> บันทึกคนนี้
                  </button>
                  <button
                    type="button"
                    onClick={() => void openA4Preview('single')}
                    className="px-4 py-2 rounded-full bg-gradient-to-r from-[#FF5200] to-amber-500 hover:brightness-105 text-white font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <Printer className="w-4 h-4" /> ตัวอย่าง 1 แผ่น A4 / PDF
                  </button>
                </div>
              </div>

              {/* Helper Bar: Copy Term 1 -> Term 2 (matching Ban Hat Khet's Excel note!) */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-black text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-indigo-600" />
                  ตารางคะแนนและผลการเรียนรู้ ({draftCard.scores.length} รายวิชา ตามโครงสร้างชั้น{' '}
                  {draftCard.grade_level})
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDraftCard({
                      ...draftCard,
                      scores: draftCard.scores.map((r) => ({
                        ...r,
                        term2_score: r.term1_score,
                      })),
                    });
                    showToast('คัดลอกคะแนนภาคเรียนที่ 1 ไปภาคเรียนที่ 2 เรียบร้อย (สูตรคำนวณเฉพาะเทอม 1)');
                  }}
                  className="px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 text-slate-700 dark:text-slate-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> คัดลอกคะแนน ท.1 → ท.2
                </button>
              </div>

              {/* Subject Scores Table */}
              <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-slate-800">
                <table className="w-full text-xs">
                  <thead className="bg-indigo-50/70 dark:bg-slate-800/80">
                    <tr>
                      <th className="p-2 text-center w-20">รหัสวิชา</th>
                      <th className="p-2 text-left">รายวิชา / กลุ่มสาระฯ</th>
                      <th className="p-2 text-center w-20">คะแนน ท.1</th>
                      <th className="p-2 text-center w-14">เกรด 1</th>
                      <th className="p-2 text-center w-20">คะแนน ท.2</th>
                      <th className="p-2 text-center w-14">เกรด 2</th>
                      <th className="p-2 text-center w-16">เฉลี่ยปี</th>
                      <th className="p-2 text-center w-14">เกรดปี</th>
                      <th className="p-2 text-center w-16">{isSecondary ? 'นก.' : 'ชม./ปี'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {draftCard.scores.map((row, idx) => {
                      const g1 = scoreToGrade(row.term1_score);
                      const g2 = scoreToGrade(row.term2_score);
                      const t1 = row.term1_score !== null && row.term1_score !== undefined ? Number(row.term1_score) : null;
                      const t2 = row.term2_score !== null && row.term2_score !== undefined ? Number(row.term2_score) : null;
                      const yScore =
                        t1 !== null && t2 !== null
                          ? Math.round(((t1 + t2) / 2) * 10) / 10
                          : t1 !== null
                          ? t1
                          : t2;
                      const gY = scoreToGrade(yScore);

                      return (
                        <tr key={`${row.subject_code}-${idx}`} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                          <td className="p-1.5 text-center font-mono font-bold text-indigo-700 dark:text-indigo-300">
                            {row.subject_code}
                          </td>
                          <td className="p-1.5 font-bold">{row.subject_name}</td>
                          <td className="p-1 text-center">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={row.term1_score ?? ''}
                              placeholder="-"
                              onChange={(e) => {
                                const next = [...draftCard.scores];
                                next[idx] = {
                                  ...next[idx],
                                  term1_score: e.target.value === '' ? null : Number(e.target.value),
                                };
                                setDraftCard({ ...draftCard, scores: next });
                              }}
                              className="w-16 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1 text-center font-bold tabular-nums"
                            />
                          </td>
                          <td className="p-1.5 text-center font-black text-indigo-700 dark:text-indigo-300">
                            {g1 !== null ? g1 : '-'}
                          </td>
                          <td className="p-1 text-center">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={row.term2_score ?? ''}
                              placeholder="-"
                              onChange={(e) => {
                                const next = [...draftCard.scores];
                                next[idx] = {
                                  ...next[idx],
                                  term2_score: e.target.value === '' ? null : Number(e.target.value),
                                };
                                setDraftCard({ ...draftCard, scores: next });
                              }}
                              className="w-16 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1 text-center font-bold tabular-nums"
                            />
                          </td>
                          <td className="p-1.5 text-center font-bold text-slate-600 dark:text-slate-300">
                            {g2 !== null ? g2 : '-'}
                          </td>
                          <td className="p-1.5 text-center font-bold tabular-nums">
                            {yScore !== null ? yScore : '-'}
                          </td>
                          <td className="p-1.5 text-center font-black text-emerald-700 dark:text-emerald-400">
                            {gY !== null ? gY : '-'}
                          </td>
                          <td className="p-1.5 text-center font-mono text-slate-500">
                            {isSecondary ? row.credits : row.hours_per_year}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Attendance + OBEC RTW / Traits + 3 Activities Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
                {/* Attendance & RTW/Traits */}
                <div className="rounded-2xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
                  <div className="font-black text-slate-800 dark:text-white">
                    เวลาเรียน · อ่านคิดเขียน &amp; คุณลักษณะฯ
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="space-y-0.5">
                      <span className="font-bold">เวลาเรียน (วัน)</span>
                      <input
                        type="number"
                        value={draftCard.total_school_days}
                        onChange={(e) =>
                          setDraftCard({
                            ...draftCard,
                            total_school_days: Number(e.target.value) || 100,
                          })
                        }
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-center font-bold"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="font-bold">มาเรียน (วัน)</span>
                      <input
                        type="number"
                        value={draftCard.attended_days}
                        onChange={(e) =>
                          setDraftCard({
                            ...draftCard,
                            attended_days: Number(e.target.value) || 0,
                          })
                        }
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-center font-bold"
                      />
                    </label>
                    <div className="space-y-0.5">
                      <span className="font-bold">ร้อยละ</span>
                      <div className="rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 py-1 text-center font-black tabular-nums">
                        {Math.min(
                          100,
                          (draftCard.attended_days / Math.max(1, draftCard.total_school_days)) * 100
                        ).toFixed(1)}
                        %
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-0.5">
                      <span className="font-bold">อ่าน คิดวิเคราะห์ เขียน (สรุป)</span>
                      <select
                        value={draftCard.rtw_summary}
                        onChange={(e) =>
                          setDraftCard({
                            ...draftCard,
                            rtw_term1: e.target.value,
                            rtw_summary: e.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 font-bold"
                      >
                        {EVAL_OPTIONS.map((o) => (
                          <option key={o} value={o}>
                            {o}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-0.5">
                      <span className="font-bold">คุณลักษณะอันพึงประสงค์ (สรุป)</span>
                      <select
                        value={draftCard.traits_summary}
                        onChange={(e) =>
                          setDraftCard({
                            ...draftCard,
                            traits_term1: e.target.value,
                            traits_summary: e.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 font-bold"
                      >
                        {EVAL_OPTIONS.map((o) => (
                          <option key={o} value={o}>
                            {o}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>

                {/* 3 OBEC Learner Development Activities */}
                <div className="rounded-2xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
                  <div className="font-black text-slate-800 dark:text-white flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-amber-500" /> กิจกรรมพัฒนาผู้เรียน (ผ่าน / ไม่ผ่าน)
                  </div>
                  <div className="space-y-2">
                    {draftCard.activities.map((act, aIdx) => (
                      <div
                        key={act.id}
                        className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 px-3 py-2"
                      >
                        <div className="font-bold truncate">
                          {act.title}{' '}
                          <span className="text-slate-400 font-normal">({act.hours_label})</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              const next = [...draftCard.activities];
                              next[aIdx] = { ...next[aIdx], term1_pass: !act.term1_pass };
                              setDraftCard({ ...draftCard, activities: next });
                            }}
                            className={`px-2 py-0.5 rounded-full text-[10.5px] font-black cursor-pointer ${
                              act.term1_pass
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            ท.1: {act.term1_pass ? '✓ ผ่าน' : '✗ ไม่ผ่าน'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = [...draftCard.activities];
                              next[aIdx] = { ...next[aIdx], term2_pass: !act.term2_pass };
                              setDraftCard({ ...draftCard, activities: next });
                            }}
                            className={`px-2 py-0.5 rounded-full text-[10.5px] font-black cursor-pointer ${
                              act.term2_pass
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            ท.2: {act.term2_pass ? '✓ ผ่าน' : '✗ ไม่ผ่าน'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* =================================================================== */}
      {/* FULL-SCREEN 1-PAGE A4 PORTRAIT LIVE PREVIEW & PDF/WORD/PRINT MODAL  */}
      {/* =================================================================== */}
      {previewModal.open && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
          onClick={() => setPreviewModal((p) => ({ ...p, open: false }))}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl h-[94vh] rounded-[28px] bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col animate-popup-spring"
          >
            <div className="px-5 py-3 bg-gradient-to-r from-indigo-700 via-violet-700 to-fuchsia-700 text-white flex flex-wrap items-center justify-between gap-2.5 shrink-0">
              <div className="min-w-0">
                <div className="text-[10.5px] font-extrabold text-amber-200 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    รูปแบบสถานศึกษา · TH Sarabun {hfConfig?.font_size_pt || 16}pt · A4 แนวตั้ง (
                    {previewModal.pageCount} แผ่น)
                  </span>
                </div>
                <h3 className="text-sm sm:text-base font-black truncate">
                  {previewModal.scope === 'single'
                    ? `รายงานผลการเรียนรายบุคคล — ${draftCard?.student_full_name || ''}`
                    : `รายงานผลการเรียนทั้งชั้น ${gradeLevel}/${roomNumber} (${previewModal.pageCount} แผ่น A4)`}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  disabled={previewModal.loading || Boolean(pdfBusy)}
                  onClick={() => void handleDownloadPdf()}
                  className="px-4 py-2 rounded-full bg-rose-500 hover:bg-rose-400 text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-60"
                >
                  {pdfBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileDown className="w-4 h-4" />
                  )}
                  <span>{pdfBusy || 'ดาวน์โหลด PDF (.pdf)'}</span>
                </button>
                <button
                  type="button"
                  disabled={previewModal.loading || wordBusy}
                  onClick={() => void handleDownloadWord()}
                  className="px-3.5 py-2 rounded-full bg-white text-indigo-800 hover:bg-indigo-50 font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{wordBusy ? 'กำลังสร้าง...' : 'Word 365 (.docx)'}</span>
                </button>
                <button
                  type="button"
                  disabled={previewModal.loading}
                  onClick={() => {
                    const win = iframeRef.current?.contentWindow;
                    if (win) {
                      win.focus();
                      win.print();
                    }
                  }}
                  className="px-4 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Printer className="w-4 h-4" /> สั่งพิมพ์ A4
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewModal((p) => ({ ...p, open: false }))}
                  className="w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-200 dark:bg-slate-950 overflow-hidden relative">
              {previewModal.loading ? (
                <div className="h-full flex flex-col items-center justify-center gap-2 text-sm font-bold text-slate-600">
                  <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
                  <span>กำลังจัดหน้า A4 แนวตั้ง ฟอนต์ TH Sarabun 16pt...</span>
                </div>
              ) : (
                <iframe
                  ref={iframeRef}
                  title="School Report Card A4 Preview"
                  srcDoc={previewModal.html}
                  className="w-full h-full border-0 bg-slate-200"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
