import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Coins,
  Eye,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Layers,
  Loader2,
  Milk,
  Plus,
  RefreshCw,
  Save,
  Scale,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/apiClient';
import { resizeImageFileToDataUrl } from '../../lib/imageResizeHelper';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import {
  formatThaiMonthKey,
  gradeToLevelGroup,
  ThaiMonthYearPicker,
} from './HomeroomSetupBar';

export type NotebookScanMode = 'growth' | 'savings' | 'milk_brushing';
type MilkIntakeStatus = 'DRANK_FULL' | 'DRANK_PARTIAL' | 'NOT_DRANK' | 'ABSENT';
type BrushingStatus = 'BRUSHED' | 'NOT_BRUSHED' | 'ABSENT';
type WizardStep = 'select_class' | 'upload' | 'review';

interface LevelGroupCardDef {
  key: 'EARLY_CHILDHOOD' | 'LOWER_PRIMARY' | 'UPPER_PRIMARY' | 'LOWER_SECONDARY';
  shortTitle: string;
  subtitle: string;
  grades: string[];
  accentCls: string;
}

const LEVEL_GROUPS: LevelGroupCardDef[] = [
  {
    key: 'EARLY_CHILDHOOD',
    shortTitle: 'ปฐมวัย',
    subtitle: 'อนุบาล 3 (อ.3)',
    grades: ['อ.3'],
    accentCls: 'from-pink-500 to-rose-500',
  },
  {
    key: 'LOWER_PRIMARY',
    shortTitle: 'ประถมศึกษาตอนต้น',
    subtitle: 'ป.1 – ป.3',
    grades: ['ป.1', 'ป.2', 'ป.3'],
    accentCls: 'from-amber-500 to-orange-500',
  },
  {
    key: 'UPPER_PRIMARY',
    shortTitle: 'ประถมศึกษาตอนปลาย',
    subtitle: 'ป.4 – ป.6',
    grades: ['ป.4', 'ป.5', 'ป.6'],
    accentCls: 'from-emerald-500 to-teal-600',
  },
  {
    key: 'LOWER_SECONDARY',
    shortTitle: 'มัธยมศึกษาตอนต้น',
    subtitle: 'ม.1 – ม.3',
    grades: ['ม.1', 'ม.2', 'ม.3'],
    accentCls: 'from-indigo-500 to-violet-600',
  },
];

interface AnalyzedGrowthRow {
  student_id: string;
  student_number: number;
  student_code: string;
  full_name: string;
  weight_kg: number | null;
  height_cm: number | null;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  matched_from: string;
  note: string;
  selected: boolean;
}

interface AnalyzedSavingsRow {
  student_id: string;
  student_number: number;
  student_code: string;
  full_name: string;
  daily_entries: Array<{ day: number; amount: number }>;
  monthly_total: number;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  matched_from: string;
  note: string;
  selected: boolean;
}

interface AnalyzedMilkBrushingRow {
  student_id: string;
  student_number: number;
  student_code: string;
  full_name: string;
  days: Record<number, { milk: MilkIntakeStatus; brushing: BrushingStatus }>;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  matched_from: string;
  note: string;
  selected: boolean;
}

interface NotebookImageAnalyzerModalProps {
  open: boolean;
  onClose: () => void;
  mode: NotebookScanMode;
  monthKey: string;
  gradeLevel: string;
  roomNumber: string;
  gradeLabel: string;
  defaultDay?: number;
  /** Optional list of allowed classes (for homeroom teachers with scoped grades) */
  availableClasses?: Array<{ grade_level: string; room_number: string; student_count: number }>;
  onMonthChange?: (nextMonthKey: string) => void;
  onGradeChange?: (nextGrade: string, nextRoom: string) => void;
  onSaved: (message: string) => void;
}

const MILK_CYCLE: MilkIntakeStatus[] = ['DRANK_FULL', 'DRANK_PARTIAL', 'NOT_DRANK', 'ABSENT'];
const BRUSH_CYCLE: BrushingStatus[] = ['BRUSHED', 'NOT_BRUSHED', 'ABSENT'];

const MILK_SHORT: Record<MilkIntakeStatus, { sym: string; cls: string; title: string }> = {
  DRANK_FULL: { sym: '✓', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300', title: 'ดื่มหมด' },
  DRANK_PARTIAL: { sym: '½', cls: 'bg-amber-100 text-amber-900 border-amber-300', title: 'ดื่มบางส่วน' },
  NOT_DRANK: { sym: '✗', cls: 'bg-rose-100 text-rose-800 border-rose-300', title: 'ไม่ดื่ม/แพ้นม' },
  ABSENT: { sym: 'ข', cls: 'bg-slate-200 text-slate-700 border-slate-300', title: 'ขาดเรียน' },
};

const BRUSH_SHORT: Record<BrushingStatus, { sym: string; cls: string; title: string }> = {
  BRUSHED: { sym: '🪥', cls: 'bg-sky-100 text-sky-800 border-sky-300', title: 'แปรงฟันแล้ว' },
  NOT_BRUSHED: { sym: '✗', cls: 'bg-rose-100 text-rose-800 border-rose-300', title: 'ไม่แปรงฟัน' },
  ABSENT: { sym: 'ข', cls: 'bg-slate-200 text-slate-700 border-slate-300', title: 'ขาดเรียน' },
};

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์เอกสารได้'));
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านข้อความในไฟล์ได้'));
    reader.readAsText(file, 'utf-8');
  });
}

export const NotebookImageAnalyzerModal: React.FC<NotebookImageAnalyzerModalProps> = ({
  open,
  onClose,
  mode,
  monthKey,
  gradeLevel,
  roomNumber,
  defaultDay = 5,
  availableClasses,
  onMonthChange,
  onGradeChange,
  onSaved,
}) => {
  const { formatGrade } = useSiteSettings();

  // 3-Step Guided Wizard: Step 1 (Select Level Group & Grade) -> Step 2 (Upload Photo & AI Analyze) -> Step 3 (Editable Preview & Confirm)
  const [wizardStep, setWizardStep] = useState<WizardStep>('select_class');
  const [selectedLevelGroup, setSelectedLevelGroup] = useState<LevelGroupCardDef['key']>(
    (gradeToLevelGroup(gradeLevel) as LevelGroupCardDef['key']) || 'UPPER_PRIMARY'
  );
  const [selectedGrade, setSelectedGrade] = useState<string>(gradeLevel || 'ป.4');
  const [selectedRoom, setSelectedRoom] = useState<string>(roomNumber || '1');
  const [activeMonthKey, setActiveMonthKey] = useState(monthKey);

  // Upload & AI params
  const [fileDataUrl, setFileDataUrl] = useState<string>('');
  const [fileMime, setFileMime] = useState<string>('image/jpeg');
  const [fileName, setFileName] = useState<string>('');
  const [rawText, setRawText] = useState<string>('');
  const [targetDay, setTargetDay] = useState<number>(defaultDay);
  const [milkType, setMilkType] = useState<'PASTEURIZED' | 'UHT'>('PASTEURIZED');
  const [milkReviewLayer, setMilkReviewLayer] = useState<'milk' | 'brushing'>('milk');

  // Review state
  const [analysisMode, setAnalysisMode] = useState<'gemini-vision' | 'smart-parser'>('smart-parser');
  const [analysisNote, setAnalysisNote] = useState('');
  const [growthRows, setGrowthRows] = useState<AnalyzedGrowthRow[]>([]);
  const [savingsRows, setSavingsRows] = useState<AnalyzedSavingsRow[]>([]);
  const [milkDays, setMilkDays] = useState<number[]>([]);
  const [milkRows, setMilkRows] = useState<AnalyzedMilkBrushingRow[]>([]);
  const [newMilkDayInput, setNewMilkDayInput] = useState<string>('');
  const [teacherVerified, setTeacherVerified] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Fetch master student roster so teacher sees real student counts & names for the chosen grade BEFORE scanning
  const masterRosterQuery = useQuery({
    queryKey: ['master-directory-overview-for-ai-scan'],
    enabled: open,
    staleTime: 60_000,
    queryFn: () =>
      apiRequest<{
        ok: boolean;
        grades: string[];
        students: Array<{
          id: string;
          student_code: string;
          full_name: string;
          grade_level: string;
          room_number: string;
          student_number: number;
          status: string;
        }>;
      }>('/master-directory/overview'),
  });

  useEffect(() => {
    if (open) {
      const initGrade = gradeLevel || 'ป.4';
      setWizardStep('select_class');
      setSelectedLevelGroup(
        (gradeToLevelGroup(initGrade) as LevelGroupCardDef['key']) || 'UPPER_PRIMARY'
      );
      setSelectedGrade(initGrade);
      setSelectedRoom(roomNumber || '1');
      setActiveMonthKey(monthKey);
      setTargetDay(defaultDay);
      setTeacherVerified(false);
      setErrorMsg('');
    }
  }, [open, gradeLevel, roomNumber, monthKey, defaultDay]);

  const allowedGradeSet = useMemo(() => {
    if (availableClasses && availableClasses.length > 0) {
      return new Set(availableClasses.map((c) => c.grade_level));
    }
    return null;
  }, [availableClasses]);

  const studentsByGrade = useMemo(() => {
    const map = new Map<
      string,
      Array<{
        id: string;
        student_code: string;
        full_name: string;
        grade_level: string;
        room_number: string;
        student_number: number;
      }>
    >();
    for (const s of masterRosterQuery.data?.students || []) {
      if (s.status !== 'ACTIVE') continue;
      const list = map.get(s.grade_level) || [];
      list.push(s);
      map.set(s.grade_level, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.student_number - b.student_number);
    }
    return map;
  }, [masterRosterQuery.data?.students]);

  const visibleLevelGroups = useMemo(() => {
    if (!allowedGradeSet) return LEVEL_GROUPS;
    const filtered = LEVEL_GROUPS.filter((lg) => lg.grades.some((g) => allowedGradeSet.has(g)));
    return filtered.length > 0 ? filtered : LEVEL_GROUPS;
  }, [allowedGradeSet]);

  const activeGroupDef = useMemo(
    () =>
      visibleLevelGroups.find((g) => g.key === selectedLevelGroup) ||
      visibleLevelGroups[0] ||
      LEVEL_GROUPS[2],
    [visibleLevelGroups, selectedLevelGroup]
  );

  const gradesInActiveGroup = useMemo(() => {
    if (!allowedGradeSet) return activeGroupDef.grades;
    const f = activeGroupDef.grades.filter((g) => allowedGradeSet.has(g));
    return f.length > 0 ? f : activeGroupDef.grades;
  }, [activeGroupDef, allowedGradeSet]);

  const selectedGradeStudents = useMemo(
    () => studentsByGrade.get(selectedGrade) || [],
    [studentsByGrade, selectedGrade]
  );

  const activeGradeLabel = formatGrade(selectedGrade, selectedRoom);

  const handleSelectLevelGroup = (lgKey: LevelGroupCardDef['key']) => {
    setSelectedLevelGroup(lgKey);
    const def = LEVEL_GROUPS.find((x) => x.key === lgKey);
    if (!def) return;
    const candidates = allowedGradeSet
      ? def.grades.filter((g) => allowedGradeSet.has(g))
      : def.grades;
    const pool = candidates.length > 0 ? candidates : def.grades;
    if (!pool.includes(selectedGrade)) {
      const nextGrade = pool[0];
      const matchedClass = availableClasses?.find((c) => c.grade_level === nextGrade);
      setSelectedGrade(nextGrade);
      setSelectedRoom(matchedClass?.room_number || '1');
    }
  };

  const handleSelectGrade = (grade: string) => {
    setSelectedGrade(grade);
    const matchedClass = availableClasses?.find((c) => c.grade_level === grade);
    const room = matchedClass?.room_number || '1';
    setSelectedRoom(room);
    setSelectedLevelGroup(
      (gradeToLevelGroup(grade) as LevelGroupCardDef['key']) || selectedLevelGroup
    );
  };

  const handleConfirmClassAndProceed = () => {
    setErrorMsg('');
    onGradeChange?.(selectedGrade, selectedRoom);
    setWizardStep('upload');
  };

  const handleMonthSwitch = (nextMk: string) => {
    setActiveMonthKey(nextMk);
    onMonthChange?.(nextMk);
  };

  const handleFilePick = async (file?: File) => {
    if (!file) return;
    setErrorMsg('');
    try {
      const lower = file.name.toLowerCase();
      setFileName(file.name);
      if (file.type.startsWith('image/')) {
        const resized = await resizeImageFileToDataUrl(file, 1600, 1600, 0.88);
        setFileDataUrl(resized);
        setFileMime(file.type || 'image/jpeg');
      } else if (
        lower.endsWith('.csv') ||
        lower.endsWith('.txt') ||
        file.type === 'text/csv' ||
        file.type === 'text/plain'
      ) {
        const txt = await readFileAsText(file);
        setRawText(txt);
        setFileDataUrl('');
        setFileMime('text/csv');
      } else {
        const dataUrl = await readFileAsDataUrl(file);
        setFileDataUrl(dataUrl);
        setFileMime(
          file.type ||
            (lower.endsWith('.pdf')
              ? 'application/pdf'
              : lower.endsWith('.xlsx')
              ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
              : 'application/octet-stream')
        );
      }
      setTeacherVerified(false);
    } catch {
      setErrorMsg('ไม่สามารถอ่านไฟล์ที่เลือกได้ กรุณาลองใหม่อีกครั้ง');
    }
  };

  const analyzeMutation = useMutation({
    mutationFn: async () => {
      setErrorMsg('');
      if (mode === 'growth') {
        return apiRequest<{
          ok: boolean;
          mode: 'gemini-vision' | 'smart-parser';
          detectedMonthKey: string;
          rows: AnalyzedGrowthRow[];
          matchedCount: number;
          note: string;
        }>('/school-health/growth/ai-analyze-image', {
          method: 'POST',
          body: JSON.stringify({
            month_key: activeMonthKey,
            grade_level: selectedGrade,
            room_number: selectedRoom,
            imageBase64: fileDataUrl || undefined,
            mimeType: fileMime,
            rawText: rawText.trim() || undefined,
          }),
        });
      }
      if (mode === 'milk_brushing') {
        return apiRequest<{
          ok: boolean;
          mode: 'gemini-vision' | 'smart-parser';
          detectedMonthKey: string;
          detectedDays: number[];
          rows: AnalyzedMilkBrushingRow[];
          matchedCount: number;
          note: string;
        }>('/school-health/milk/ai-analyze-document', {
          method: 'POST',
          body: JSON.stringify({
            month_key: activeMonthKey,
            grade_level: selectedGrade,
            room_number: selectedRoom,
            imageBase64: fileDataUrl || undefined,
            mimeType: fileMime,
            rawText: rawText.trim() || undefined,
          }),
        });
      }
      return apiRequest<{
        ok: boolean;
        mode: 'gemini-vision' | 'smart-parser';
        detectedMonthKey: string;
        rows: AnalyzedSavingsRow[];
        matchedCount: number;
        totalDetectedBaht: number;
        note: string;
      }>('/school-savings/ai-analyze-image', {
        method: 'POST',
        body: JSON.stringify({
          month_key: activeMonthKey,
          grade_level: selectedGrade,
          room_number: selectedRoom,
          default_day: targetDay,
          imageBase64: fileDataUrl || undefined,
          mimeType: fileMime,
          rawText: rawText.trim() || undefined,
        }),
      });
    },
    onSuccess: (res) => {
      setAnalysisMode(res.mode);
      setAnalysisNote(res.note);
      if (mode === 'growth' && 'rows' in res) {
        setGrowthRows(res.rows as AnalyzedGrowthRow[]);
      } else if (mode === 'milk_brushing' && 'detectedDays' in res) {
        setMilkDays(res.detectedDays || []);
        setMilkRows(res.rows as AnalyzedMilkBrushingRow[]);
      } else if ('rows' in res) {
        setSavingsRows(res.rows as AnalyzedSavingsRow[]);
      }
      setTeacherVerified(false);
      setWizardStep('review');
    },
    onError: (e: unknown) => {
      setErrorMsg(e instanceof Error ? e.message : 'วิเคราะห์เอกสารไม่สำเร็จ');
    },
  });

  const confirmSaveMutation = useMutation({
    mutationFn: async () => {
      if (!teacherVerified) {
        throw new Error('กรุณาติ๊กยืนยันว่าได้ตรวจสอบความถูกต้องของข้อมูลเทียบกับเอกสารจริงแล้ว');
      }
      if (mode === 'growth') {
        const entries = growthRows
          .filter((r) => r.selected && r.weight_kg && r.height_cm && r.weight_kg > 0 && r.height_cm > 50)
          .map((r) => ({
            student_id: r.student_id,
            weight_kg: Number(r.weight_kg),
            height_cm: Number(r.height_cm),
            note: r.note || 'บันทึกจากการสแกนเอกสารสมุดบันทึก (ยืนยันแล้ว)',
          }));
        if (entries.length === 0) {
          throw new Error('กรุณาเลือกและกรอกน้ำหนัก–ส่วนสูงอย่างน้อย 1 คนก่อนยืนยัน');
        }
        return apiRequest<{ ok: boolean; savedCount: number }>('/school-health/growth/batch', {
          method: 'POST',
          body: JSON.stringify({
            month_key: activeMonthKey,
            grade_level: selectedGrade,
            room_number: selectedRoom,
            entries,
          }),
        });
      }
      if (mode === 'milk_brushing') {
        const pickedRows = milkRows.filter((r) => r.selected);
        if (pickedRows.length === 0 || milkDays.length === 0) {
          throw new Error('กรุณาเลือกนักเรียนและวันที่อย่างน้อย 1 รายการก่อนยืนยัน');
        }
        const daysPayload = milkDays.map((day) => {
          const records: Record<string, MilkIntakeStatus> = {};
          const brushing_records: Record<string, BrushingStatus> = {};
          for (const r of pickedRows) {
            const cell = r.days[day];
            if (!cell) continue;
            records[r.student_id] = cell.milk;
            brushing_records[r.student_id] = cell.brushing;
          }
          return { day, milk_type: milkType, records, brushing_records };
        });
        return apiRequest<{ ok: boolean; savedDays: number }>('/school-health/milk/batch-month', {
          method: 'POST',
          body: JSON.stringify({
            month_key: activeMonthKey,
            grade_level: selectedGrade,
            room_number: selectedRoom,
            milk_type: milkType,
            note: `บันทึกดื่มนม & แปรงฟันจากการสแกนเอกสารรายเดือน ${formatThaiMonthKey(activeMonthKey)} (ยืนยันแล้ว)`,
            days: daysPayload,
          }),
        });
      }
      // Savings mode: saves EVERY student's day-by-day entries into the chosen grade & month!
      const flatEntries: Array<{ student_id: string; day: number; amount: number; note: string }> = [];
      for (const r of savingsRows.filter((x) => x.selected)) {
        if (r.daily_entries && r.daily_entries.length > 0) {
          for (const d of r.daily_entries) {
            if (Number(d.amount) !== 0) {
              flatEntries.push({
                student_id: r.student_id,
                day: d.day,
                amount: Number(d.amount),
                note:
                  r.note ||
                  `บันทึกจากการสแกนเอกสารสมุดออมเงิน ${formatThaiMonthKey(activeMonthKey)} (ยืนยันแล้ว)`,
              });
            }
          }
        } else if (Number(r.monthly_total) !== 0) {
          flatEntries.push({
            student_id: r.student_id,
            day: targetDay,
            amount: Number(r.monthly_total),
            note:
              r.note ||
              `บันทึกจากการสแกนเอกสารสมุดออมเงิน ${formatThaiMonthKey(activeMonthKey)} (ยืนยันแล้ว)`,
          });
        }
      }
      if (flatEntries.length === 0) throw new Error('กรุณาเลือกอย่างน้อย 1 รายการที่มียอดเงินออม');
      return apiRequest<{ ok: boolean; savedCount: number }>('/school-savings/batch-month', {
        method: 'POST',
        body: JSON.stringify({
          month_key: activeMonthKey,
          grade_level: selectedGrade,
          room_number: selectedRoom,
          entries: flatEntries,
        }),
      });
    },
    onSuccess: (res) => {
      onGradeChange?.(selectedGrade, selectedRoom);
      if (mode === 'growth') {
        const cnt = 'savedCount' in res ? res.savedCount : 0;
        onSaved(
          `ยืนยันและบันทึกน้ำหนัก–ส่วนสูง ชั้น ${activeGradeLabel} เดือน ${formatThaiMonthKey(activeMonthKey)} (${cnt} คน) ลงฐานข้อมูลเรียบร้อย!`
        );
      } else if (mode === 'milk_brushing') {
        const days = 'savedDays' in res ? res.savedDays : milkDays.length;
        onSaved(
          `ยืนยันและเติมข้อมูลดื่มนม & แปรงฟัน ชั้น ${activeGradeLabel} เดือน ${formatThaiMonthKey(activeMonthKey)} (${days} วัน) ลงฐานข้อมูลเรียบร้อย!`
        );
      } else {
        const cnt = 'savedCount' in res ? res.savedCount : 0;
        onSaved(
          `ยืนยันและเติมยอดออมเงินรายวัน ชั้น ${activeGradeLabel} เดือน ${formatThaiMonthKey(activeMonthKey)} (${cnt} รายการ) ลงฐานข้อมูลเรียบร้อย!`
        );
      }
      setWizardStep('select_class');
      setTeacherVerified(false);
      onClose();
    },
    onError: (e: unknown) => {
      setErrorMsg(e instanceof Error ? e.message : 'บันทึกลงฐานข้อมูลไม่สำเร็จ');
    },
  });

  const selectedGrowthCount = useMemo(
    () => growthRows.filter((r) => r.selected && r.weight_kg && r.height_cm).length,
    [growthRows]
  );

  const selectedSavingsStats = useMemo(() => {
    const picked = savingsRows.filter(
      (r) =>
        r.selected &&
        ((r.daily_entries || []).some((d) => Number(d.amount) !== 0) || Number(r.monthly_total) !== 0)
    );
    const totalEntries = picked.reduce(
      (sum, r) => sum + ((r.daily_entries || []).filter((d) => Number(d.amount) !== 0).length || 1),
      0
    );
    const sumBaht = picked.reduce((s, r) => s + (Number(r.monthly_total) || 0), 0);
    return { count: picked.length, totalEntries, sumBaht };
  }, [savingsRows]);

  const selectedMilkCount = useMemo(
    () => milkRows.filter((r) => r.selected).length,
    [milkRows]
  );

  if (!open) return null;

  const isGrowth = mode === 'growth';
  const isMilk = mode === 'milk_brushing';
  const isImagePreview = Boolean(fileDataUrl && fileMime.startsWith('image/'));

  const headerGrad = isGrowth
    ? 'from-teal-700 via-emerald-600 to-indigo-700'
    : isMilk
    ? 'from-sky-700 via-teal-600 to-emerald-700'
    : 'from-amber-600 via-orange-600 to-rose-600';

  const headerTitle = isGrowth
    ? `สแกนเอกสาร / ภาพสมุดน้ำหนัก–ส่วนสูง ชั้น ${activeGradeLabel} (${formatThaiMonthKey(activeMonthKey)})`
    : isMilk
    ? `สแกนเอกสารใบเช็คชื่อดื่มนม & แปรงฟัน ชั้น ${activeGradeLabel} (${formatThaiMonthKey(activeMonthKey)})`
    : `สแกนเอกสาร / ภาพสมุดออมเงินด้วย AI — ชั้น ${activeGradeLabel} (${formatThaiMonthKey(activeMonthKey)})`;

  const updateSavingsDailyEntry = (
    studentId: string,
    entryIdx: number,
    patch: { day?: number; amount?: number }
  ) => {
    setSavingsRows((prev) =>
      prev.map((row) => {
        if (row.student_id !== studentId) return row;
        const nextDaily = row.daily_entries.map((d, i) =>
          i === entryIdx ? { ...d, ...patch } : d
        );
        const sum = nextDaily.reduce((s, x) => s + (Number(x.amount) || 0), 0);
        return {
          ...row,
          daily_entries: nextDaily,
          monthly_total: Number(sum.toFixed(2)),
          selected: sum !== 0,
        };
      })
    );
  };

  const addSavingsDayEntry = (studentId: string, presetAmount = 10) => {
    setSavingsRows((prev) =>
      prev.map((row) => {
        if (row.student_id !== studentId) return row;
        const usedDays = new Set(row.daily_entries.map((d) => d.day));
        let nextDay = targetDay;
        while (usedDays.has(nextDay) && nextDay < 28) nextDay += 1;
        const nextDaily = [...row.daily_entries, { day: nextDay, amount: presetAmount }];
        const sum = nextDaily.reduce((s, x) => s + (Number(x.amount) || 0), 0);
        return {
          ...row,
          daily_entries: nextDaily,
          monthly_total: Number(sum.toFixed(2)),
          selected: true,
        };
      })
    );
  };

  const removeSavingsDayEntry = (studentId: string, entryIdx: number) => {
    setSavingsRows((prev) =>
      prev.map((row) => {
        if (row.student_id !== studentId) return row;
        const nextDaily = row.daily_entries.filter((_, i) => i !== entryIdx);
        const sum = nextDaily.reduce((s, x) => s + (Number(x.amount) || 0), 0);
        return {
          ...row,
          daily_entries: nextDaily,
          monthly_total: Number(sum.toFixed(2)),
          selected: sum !== 0,
        };
      })
    );
  };

  const cycleMilkCell = (studentId: string, day: number) => {
    setMilkRows((prev) =>
      prev.map((row) => {
        if (row.student_id !== studentId) return row;
        const cur = row.days[day] || { milk: 'DRANK_FULL', brushing: 'BRUSHED' };
        if (milkReviewLayer === 'milk') {
          const nextMilk = MILK_CYCLE[(MILK_CYCLE.indexOf(cur.milk) + 1) % MILK_CYCLE.length];
          return {
            ...row,
            days: {
              ...row.days,
              [day]: {
                milk: nextMilk,
                brushing:
                  nextMilk === 'ABSENT'
                    ? 'ABSENT'
                    : cur.brushing === 'ABSENT'
                    ? 'BRUSHED'
                    : cur.brushing,
              },
            },
          };
        }
        const nextBrush = BRUSH_CYCLE[(BRUSH_CYCLE.indexOf(cur.brushing) + 1) % BRUSH_CYCLE.length];
        return {
          ...row,
          days: { ...row.days, [day]: { ...cur, brushing: nextBrush } },
        };
      })
    );
  };

  const handleAddMilkDayColumn = () => {
    const d = Math.round(Number(newMilkDayInput));
    if (!Number.isFinite(d) || d < 1 || d > 31 || milkDays.includes(d)) return;
    setMilkDays((prev) => [...prev, d].sort((a, b) => a - b));
    setMilkRows((prev) =>
      prev.map((r) => ({
        ...r,
        days: { ...r.days, [d]: { milk: 'DRANK_FULL', brushing: 'BRUSHED' } },
      }))
    );
    setNewMilkDayInput('');
  };

  const stepIndex = wizardStep === 'select_class' ? 1 : wizardStep === 'upload' ? 2 : 3;

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-6xl max-h-[93vh] rounded-[28px] bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden animate-popup-spring text-xs"
      >
        {/* Header */}
        <div
          className={`shrink-0 px-5 py-4 text-white flex items-center justify-between gap-3 bg-gradient-to-r ${headerGrad}`}
        >
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wide text-amber-200">
              <Sparkles className="w-3.5 h-3.5" />
              สแกน AI อัจฉริยะ 3 ขั้นตอน: เลือกช่วงชั้น &amp; ระดับชั้น → เพิ่มภาพให้ AI วิเคราะห์ → แก้ไขตารางตัวอย่างก่อนบันทึก
            </div>
            <h3 className="text-base sm:text-lg font-black mt-0.5 flex items-center gap-2">
              {isGrowth ? (
                <Scale className="w-5 h-5" />
              ) : isMilk ? (
                <Milk className="w-5 h-5" />
              ) : (
                <Coins className="w-5 h-5" />
              )}
              <span>{headerTitle}</span>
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

        {/* 3-Step Visual Stepper Bar */}
        <div className="shrink-0 px-5 py-2.5 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { no: 1, key: 'select_class' as const, label: '1. เลือกช่วงชั้น & ระดับชั้น' },
              { no: 2, key: 'upload' as const, label: '2. เพิ่มรูปภาพ / สแกนให้ AI วิเคราะห์' },
              { no: 3, key: 'review' as const, label: '3. ตรวจสอบ & แก้ไขตารางตัวอย่างก่อนยืนยัน' },
            ].map((st, idx) => {
              const isCurrent = stepIndex === st.no;
              const isDone = stepIndex > st.no;
              const canJump = st.no < stepIndex;
              return (
                <React.Fragment key={st.key}>
                  <button
                    type="button"
                    disabled={!canJump}
                    onClick={() => canJump && setWizardStep(st.key)}
                    className={`px-3 py-1 rounded-full font-black text-[11px] inline-flex items-center gap-1.5 transition ${
                      isCurrent
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : isDone
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200 cursor-pointer hover:bg-emerald-200'
                        : 'bg-slate-200/80 dark:bg-slate-800 text-slate-500'
                    }`}
                  >
                    {isDone && <CheckCircle2 className="w-3.5 h-3.5" />}
                    <span>{st.label}</span>
                  </button>
                  {idx < 2 && <ArrowRight className="w-3.5 h-3.5 text-slate-400" />}
                </React.Fragment>
              );
            })}
          </div>
          <span className="px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 font-black text-[11px]">
            {activeGroupDef.shortTitle} · ชั้น {activeGradeLabel} ({selectedGradeStudents.length} คน)
          </span>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          {errorMsg && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-rose-700 dark:text-rose-200 font-bold">
              {errorMsg}
            </div>
          )}

          {/* =============================================================== */}
          {/* STEP 1: CHOOSE LEVEL GROUP (ช่วงชั้น) & GRADE LEVEL (ระดับชั้น)   */}
          {/* =============================================================== */}
          {wizardStep === 'select_class' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-gradient-to-r from-indigo-50 via-amber-50/70 to-emerald-50 dark:from-indigo-950/40 dark:via-slate-900 dark:to-emerald-950/30 border border-indigo-200 dark:border-indigo-900 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="font-black text-sm text-indigo-950 dark:text-white flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-indigo-600" />
                    ขั้นตอนที่ 1: เลือกช่วงชั้น และเลือกระดับชั้นก่อนคลิกเพิ่มรูปภาพสแกน AI
                  </div>
                  <p className="text-[11.5px] text-slate-600 dark:text-slate-300">
                    ระบบจะดึงรายชื่อนักเรียนจริงของระดับชั้นที่เลือก เพื่อให้ AI จับคู่ชื่อเด็กแต่ละคนและเติมจำนวนเงินจากภาพถ่ายได้อย่างแม่นยำ 100%
                  </p>
                </div>
                <ThaiMonthYearPicker
                  monthKey={activeMonthKey}
                  onChange={handleMonthSwitch}
                  label="ประจำเดือน:"
                />
              </div>

              {/* 1A. Level Group Cards (ช่วงชั้น) */}
              <div className="space-y-2">
                <div className="font-black text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <GraduationCap className="w-4 h-4 text-orange-500" />
                  1) เลือกช่วงชั้น
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {visibleLevelGroups.map((lg) => {
                    const isSelected = activeGroupDef.key === lg.key;
                    const groupStuCount = lg.grades.reduce(
                      (sum, g) => sum + (studentsByGrade.get(g)?.length || 0),
                      0
                    );
                    return (
                      <button
                        key={lg.key}
                        type="button"
                        onClick={() => handleSelectLevelGroup(lg.key)}
                        className={`rounded-2xl border-2 p-3.5 text-left transition cursor-pointer ${
                          isSelected
                            ? 'border-indigo-600 bg-indigo-50/80 dark:bg-indigo-950/50 shadow-md ring-2 ring-indigo-500/20'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-black text-white bg-gradient-to-r ${lg.accentCls}`}
                          >
                            {lg.subtitle}
                          </span>
                          {isSelected && <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0" />}
                        </div>
                        <div className="font-black text-sm text-slate-900 dark:text-white mt-2">
                          {lg.shortTitle}
                        </div>
                        <div className="text-[11px] font-bold text-slate-500 mt-0.5">
                          นักเรียนในฐานข้อมูล {groupStuCount} คน
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 1B. Grade Level Buttons (ระดับชั้น) */}
              <div className="space-y-2">
                <div className="font-black text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-emerald-600" />
                  2) เลือกระดับชั้นใน{activeGroupDef.shortTitle}
                </div>
                <div className="flex flex-wrap gap-2.5">
                  {gradesInActiveGroup.map((g) => {
                    const count = studentsByGrade.get(g)?.length || 0;
                    const isSelected = selectedGrade === g;
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => handleSelectGrade(g)}
                        className={`px-5 py-3 rounded-2xl border-2 font-black text-sm inline-flex items-center gap-2 transition cursor-pointer ${
                          isSelected
                            ? 'border-orange-500 bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-md scale-[1.02]'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:border-orange-300 hover:bg-orange-50/50'
                        }`}
                      >
                        <span>ชั้น {g}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                            isSelected
                              ? 'bg-white/25 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {count} คน
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 1C. Live Student Roster Preview for Selected Grade */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-black text-slate-800 dark:text-slate-100">
                    รายชื่อนักเรียนชั้น {activeGradeLabel} ที่ AI จะใช้จับคู่จากภาพถ่าย ({selectedGradeStudents.length} คน)
                  </div>
                  <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                    ดึงสดจากฐานข้อมูลนักเรียนโรงเรียนบ้านหาดเค็ด
                  </span>
                </div>
                {masterRosterQuery.isLoading ? (
                  <div className="py-4 text-center text-slate-500 font-bold inline-flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" /> กำลังโหลดรายชื่อนักเรียน...
                  </div>
                ) : selectedGradeStudents.length === 0 ? (
                  <div className="py-3 text-amber-700 font-bold">
                    ยังไม่มีรายชื่อนักเรียนในชั้น {activeGradeLabel}
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                    {selectedGradeStudents.map((stu) => (
                      <span
                        key={stu.id}
                        className="px-2.5 py-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11.5px] font-bold text-slate-700 dark:text-slate-200"
                      >
                        <b className="text-indigo-600 dark:text-indigo-400">{stu.student_number}.</b>{' '}
                        {stu.full_name}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Step 1 Footer CTA */}
              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-full bg-slate-100 dark:bg-slate-800 font-bold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={selectedGradeStudents.length === 0}
                  onClick={handleConfirmClassAndProceed}
                  className="px-6 py-2.5 rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-orange-500 hover:brightness-105 text-white font-black inline-flex items-center gap-2 shadow-md cursor-pointer disabled:opacity-45"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    ยืนยันชั้น {activeGradeLabel} &amp; คลิกเพิ่มรูปภาพสแกน AI
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* STEP 2: UPLOAD PHOTO / DOCUMENT & TRIGGER AI ANALYSIS            */}
          {/* =============================================================== */}
          {wizardStep === 'upload' && (
            <div className="space-y-4">
              {/* Locked-in Class & Month Strip */}
              <div className="rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/35 border border-indigo-200 dark:border-indigo-800 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-3 py-1 rounded-full bg-indigo-600 text-white font-black">
                    {activeGroupDef.shortTitle} · ชั้น {activeGradeLabel} ({selectedGradeStudents.length} คน)
                  </span>
                  <ThaiMonthYearPicker
                    monthKey={activeMonthKey}
                    onChange={handleMonthSwitch}
                    label="เดือน:"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setWizardStep('select_class')}
                  className="px-3 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-200 font-black inline-flex items-center gap-1 cursor-pointer hover:bg-indigo-50"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> เปลี่ยนช่วงชั้น / ระดับชั้น
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-6 space-y-3">
                  <div className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Camera className="w-4 h-4 text-indigo-600" />
                    ขั้นตอนที่ 2: อัปโหลดภาพถ่ายสมุดหรือไฟล์เอกสาร ชั้น {activeGradeLabel} ประจำเดือน{' '}
                    {formatThaiMonthKey(activeMonthKey)}
                  </div>

                  <label className="block rounded-2xl border-2 border-dashed border-indigo-300 dark:border-indigo-700 bg-indigo-50/50 dark:bg-slate-950/60 p-5 text-center cursor-pointer hover:bg-indigo-50 transition">
                    {isImagePreview ? (
                      <div className="space-y-2">
                        <img
                          src={fileDataUrl}
                          alt="เอกสารเปเปอร์"
                          className="max-h-60 mx-auto rounded-xl object-contain border border-slate-200 shadow-sm"
                        />
                        <div className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                          ไฟล์ภาพที่เลือก: {fileName} (คลิกเพื่อเปลี่ยนไฟล์)
                        </div>
                      </div>
                    ) : fileName ? (
                      <div className="py-5 space-y-2">
                        <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                          {fileName.toLowerCase().endsWith('.csv') ? (
                            <FileSpreadsheet className="w-6 h-6" />
                          ) : (
                            <FileText className="w-6 h-6" />
                          )}
                        </div>
                        <div className="font-black text-sm text-emerald-800 dark:text-emerald-300">
                          แนบไฟล์เอกสารแล้ว: {fileName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          คลิกเพื่อเปลี่ยนไฟล์ (รองรับ .JPG, .PNG, .PDF, .CSV, .XLSX, .TXT)
                        </div>
                      </div>
                    ) : (
                      <div className="py-7 space-y-2">
                        <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-100 dark:bg-indigo-950 text-indigo-600 flex items-center justify-center">
                          <Upload className="w-7 h-7" />
                        </div>
                        <div className="font-black text-sm text-slate-800 dark:text-slate-100">
                          คลิกเพื่อถ่ายภาพ หรือเลือกไฟล์สแกนสมุดชั้น {activeGradeLabel} (.JPG / .PNG / .PDF / .CSV)
                        </div>
                        <p className="text-[11px] text-slate-500">
                          AI จะอ่านชื่อเด็กและตัวเลขจำนวนเงินจากภาพ แล้วจับคู่เข้ากับนักเรียนทั้ง{' '}
                          <b>{selectedGradeStudents.length} คน</b> ของชั้น <b>{activeGradeLabel}</b>{' '}
                          ให้ตรวจสอบแก้ไขก่อนบันทึก
                        </p>
                      </div>
                    )}
                    <input
                      type="file"
                      accept="image/*,.pdf,.csv,.txt,.xlsx,.xls,.docx"
                      onChange={(e) => void handleFilePick(e.target.files?.[0])}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="lg:col-span-6 space-y-3 flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="font-black text-sm text-slate-900 dark:text-white">
                      ตั้งค่าการวิเคราะห์ &amp; ช่องวางข้อมูลเสริมจากเปเปอร์
                    </div>
                    <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-3.5 space-y-1.5 text-[11.5px] text-slate-600 dark:text-slate-300">
                      <div>
                        • AI จะอ้างอิงรายชื่อจริงของ<b>ชั้น {activeGradeLabel}</b> เพื่อจับคู่ชื่อ-สกุลและเลขที่เด็กแต่ละคนให้ตรงกับจำนวนเงินในภาพ
                      </div>
                      <div>
                        • หลัง AI วิเคราะห์เสร็จ จะแสดง<b>ตารางตัวอย่างแบบแก้ไขได้ทุกช่อง</b> เทียบกับรูปภาพด้านซ้าย ก่อนที่ครูจะกดยืนยันบันทึกลงฐานข้อมูล
                      </div>
                    </div>

                    {mode === 'savings' && (
                      <label className="block space-y-1">
                        <span className="font-bold text-slate-700 dark:text-slate-200">
                          วันที่ตั้งต้น (กรณีในภาพเป็นยอดเงินวันเดียวไม่ระบุคอลัมน์วันที่)
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={31}
                          value={targetDay}
                          onChange={(e) =>
                            setTargetDay(Math.max(1, Math.min(31, Number(e.target.value) || 5)))
                          }
                          className="w-32 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-mono font-black text-center"
                        />
                      </label>
                    )}

                    {isMilk && (
                      <label className="block space-y-1">
                        <span className="font-bold text-slate-700 dark:text-slate-200">
                          ชนิดนมโรงเรียนประจำเดือนนี้
                        </span>
                        <select
                          value={milkType}
                          onChange={(e) => setMilkType(e.target.value as 'PASTEURIZED' | 'UHT')}
                          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-bold"
                        >
                          <option value="PASTEURIZED">นมพาสเจอร์ไรส์ (ถุง)</option>
                          <option value="UHT">นม UHT (กล่อง)</option>
                        </select>
                      </label>
                    )}

                    <label className="block space-y-1">
                      <span className="font-bold text-slate-700 dark:text-slate-200">
                        ข้อความ / ตาราง CSV จากสมุดบันทึก (ไม่บังคับ — อัปโหลดไฟล์ .CSV จะดึงเข้าช่องนี้ให้อัตโนมัติ)
                      </span>
                      <textarea
                        rows={5}
                        value={rawText}
                        onChange={(e) => setRawText(e.target.value)}
                        placeholder={
                          isGrowth
                            ? 'ตัวอย่าง:\n1 32.5 138\n2 29.0 134.5\n3 35.2 141'
                            : isMilk
                            ? 'ตัวอย่างแบบตาราง CSV:\nเลขที่,ชื่อ,2,3,4,9\n1,ด.ช.สมชาย,✓/✓,✓/✓,ข/ข,✓/✓'
                            : 'ตัวอย่างยอดออมรายวันหรือยอดรวม (จับคู่ชื่อเด็กอัตโนมัติ):\n1 วันที่ 2: 10, วันที่ 5: 20\n2 ทิพรดา วันที่ 2: 15\nหรือ CSV: เลขที่,ชื่อ,2,5,9'
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 font-mono text-[11.5px]"
                      />
                    </label>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setWizardStep('select_class')}
                      className="px-4 py-2.5 rounded-full bg-slate-100 dark:bg-slate-800 font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> ย้อนกลับ
                    </button>
                    <button
                      type="button"
                      disabled={(!fileDataUrl && !rawText.trim()) || analyzeMutation.isPending}
                      onClick={() => analyzeMutation.mutate()}
                      className="px-6 py-2.5 rounded-full bg-gradient-to-r from-indigo-600 to-emerald-600 hover:brightness-105 text-white font-black inline-flex items-center gap-2 shadow-md cursor-pointer disabled:opacity-50"
                    >
                      {analyzeMutation.isPending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Sparkles className="w-4 h-4" />
                      )}
                      <span>
                        {analyzeMutation.isPending
                          ? 'AI กำลังวิเคราะห์ภาพและจับคู่ชื่อนักเรียน...'
                          : `ให้ AI วิเคราะห์ภาพ & จับคู่ชั้น ${activeGradeLabel}`}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* STEP 3: EDITABLE PREVIEW TABLE BEFORE CONFIRMATION               */}
          {/* =============================================================== */}
          {wizardStep === 'review' && (
            <div className="space-y-3">
              <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Eye className="w-4 h-4 text-emerald-700 dark:text-emerald-300 shrink-0" />
                  <div>
                    <div className="font-black text-emerald-900 dark:text-emerald-200">
                      ขั้นตอนที่ 3: ตารางตัวอย่างผลวิเคราะห์ ชั้น {activeGradeLabel} ·{' '}
                      {formatThaiMonthKey(activeMonthKey)} (แก้ไขทุกช่องได้ก่อนกดยืนยันบันทึก ·{' '}
                      {analysisMode === 'gemini-vision' ? 'Gemini AI Vision' : 'Smart Parser'})
                    </div>
                    <div className="text-[11px] text-emerald-800/90 dark:text-emerald-300">
                      {analysisNote}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setWizardStep('select_class');
                      setTeacherVerified(false);
                    }}
                    className="px-3 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-indigo-300 text-indigo-800 dark:text-indigo-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5" /> เปลี่ยนชั้น
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWizardStep('upload');
                      setTeacherVerified(false);
                    }}
                    className="px-3 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-emerald-300 text-emerald-800 dark:text-emerald-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> อัปโหลดภาพใหม่
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* Left: Reference Scanned Photo / Document Preview */}
                {fileDataUrl && (
                  <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 space-y-2 sticky top-0">
                    <div className="font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <Camera className="w-4 h-4 text-indigo-600" />
                      ภาพถ่ายต้นฉบับสำหรับเทียบตรวจสอบ
                    </div>
                    {isImagePreview ? (
                      <img
                        src={fileDataUrl}
                        alt="เอกสารต้นฉบับ"
                        className="w-full max-h-[430px] object-contain rounded-xl border border-slate-200 bg-white"
                      />
                    ) : (
                      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 p-4 text-center space-y-1.5">
                        <FileText className="w-10 h-10 mx-auto text-indigo-600" />
                        <div className="font-black text-slate-800 dark:text-white break-all">{fileName}</div>
                        <div className="text-[10.5px] text-slate-500">
                          ไฟล์สแกนเอกสาร ({fileMime})
                        </div>
                      </div>
                    )}
                    <div className="text-[10.5px] text-slate-500 text-center">
                      แก้ไขวันและจำนวนเงินในตารางทางขวาได้ทันทีทุกแถวก่อนยืนยัน
                    </div>
                  </div>
                )}

                {/* Right: Editable Verification Table */}
                <div
                  className={`${
                    fileDataUrl ? 'lg:col-span-8' : 'lg:col-span-12'
                  } rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden`}
                >
                  {/* Milk & Brushing Review Layer Switcher */}
                  {isMilk && (
                    <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setMilkReviewLayer('milk')}
                          className={`px-3 py-1 rounded-full font-black cursor-pointer transition ${
                            milkReviewLayer === 'milk'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white dark:bg-slate-900 border border-slate-300 text-slate-600'
                          }`}
                        >
                          🥛 แก้ไขช่องดื่มนม (✓ / ½ / ✗ / ข)
                        </button>
                        <button
                          type="button"
                          onClick={() => setMilkReviewLayer('brushing')}
                          className={`px-3 py-1 rounded-full font-black cursor-pointer transition ${
                            milkReviewLayer === 'brushing'
                              ? 'bg-sky-600 text-white'
                              : 'bg-white dark:bg-slate-900 border border-slate-300 text-slate-600'
                          }`}
                        >
                          🪥 แก้ไขช่องแปรงฟัน (🪥 / ✗ / ข)
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={1}
                          max={31}
                          value={newMilkDayInput}
                          onChange={(e) => setNewMilkDayInput(e.target.value)}
                          placeholder="เพิ่มวันที่..."
                          className="w-24 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-center font-mono font-bold"
                        />
                        <button
                          type="button"
                          onClick={handleAddMilkDayColumn}
                          className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-black inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" /> เพิ่มวัน
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="overflow-x-auto max-h-[430px] overflow-y-auto">
                    {isGrowth ? (
                      <table className="w-full text-left border-collapse">
                        <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10 text-[11px]">
                          <tr>
                            <th className="py-2 px-2 w-9 text-center">เลือก</th>
                            <th className="py-2 px-2 w-10 text-center">ที่</th>
                            <th className="py-2 px-2">ชื่อ-สกุลนักเรียน</th>
                            <th className="py-2 px-2 text-center w-24">น้ำหนัก (กก.)</th>
                            <th className="py-2 px-2 text-center w-24">ส่วนสูง (ซม.)</th>
                            <th className="py-2 px-2 text-center w-16">BMI สด</th>
                            <th className="py-2 px-2 text-center w-20">สถานะ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {growthRows.map((row) => {
                            const w = Number(row.weight_kg);
                            const h = Number(row.height_cm);
                            const bmi = w > 0 && h > 50 ? (w / ((h / 100) * (h / 100))).toFixed(1) : '-';
                            return (
                              <tr key={row.student_id} className={row.selected ? 'bg-white dark:bg-slate-900' : 'opacity-55'}>
                                <td className="py-2 px-2 text-center">
                                  <input
                                    type="checkbox"
                                    checked={row.selected}
                                    onChange={(e) =>
                                      setGrowthRows((prev) =>
                                        prev.map((x) =>
                                          x.student_id === row.student_id
                                            ? { ...x, selected: e.target.checked }
                                            : x
                                        )
                                      )
                                    }
                                    className="w-4 h-4 accent-indigo-600 cursor-pointer"
                                  />
                                </td>
                                <td className="py-2 px-2 text-center font-black">{row.student_number}</td>
                                <td className="py-2 px-2">
                                  <div className="font-bold text-slate-900 dark:text-white">{row.full_name}</div>
                                  <div className="text-[10px] text-slate-400 truncate max-w-[200px]">{row.matched_from}</div>
                                </td>
                                <td className="py-2 px-2 text-center">
                                  <input
                                    type="number"
                                    step="0.1"
                                    value={row.weight_kg ?? ''}
                                    onChange={(e) => {
                                      const val = e.target.value === '' ? null : Number(e.target.value);
                                      setGrowthRows((prev) =>
                                        prev.map((x) =>
                                          x.student_id === row.student_id
                                            ? { ...x, weight_kg: val, selected: Boolean(val && x.height_cm) }
                                            : x
                                        )
                                      );
                                    }}
                                    className="w-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-center font-mono font-bold"
                                  />
                                </td>
                                <td className="py-2 px-2 text-center">
                                  <input
                                    type="number"
                                    step="0.1"
                                    value={row.height_cm ?? ''}
                                    onChange={(e) => {
                                      const val = e.target.value === '' ? null : Number(e.target.value);
                                      setGrowthRows((prev) =>
                                        prev.map((x) =>
                                          x.student_id === row.student_id
                                            ? { ...x, height_cm: val, selected: Boolean(x.weight_kg && val) }
                                            : x
                                        )
                                      );
                                    }}
                                    className="w-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-center font-mono font-bold"
                                  />
                                </td>
                                <td className="py-2 px-2 text-center font-mono font-black text-indigo-700">{bmi}</td>
                                <td className="py-2 px-2 text-center">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                                      row.confidence === 'HIGH'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : row.confidence === 'MEDIUM'
                                        ? 'bg-amber-100 text-amber-800'
                                        : 'bg-slate-100 text-slate-600'
                                    }`}
                                  >
                                    {row.confidence === 'HIGH' ? 'ชัดมาก' : row.confidence === 'MEDIUM' ? 'ตรวจทาน' : 'ตรวจสอบ'}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    ) : isMilk ? (
                      <table className="w-full text-left border-collapse">
                        <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10 text-[11px]">
                          <tr>
                            <th className="py-2 px-2 w-8 text-center">เลือก</th>
                            <th className="py-2 px-2 w-9 text-center">ที่</th>
                            <th className="py-2 px-2 min-w-[155px]">ชื่อ-สกุลนักเรียน</th>
                            {milkDays.map((d) => (
                              <th key={d} className="py-2 px-1 text-center w-12 font-mono">
                                ว.{d}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {milkRows.map((row) => (
                            <tr key={row.student_id} className={row.selected ? 'bg-white dark:bg-slate-900' : 'opacity-50'}>
                              <td className="py-1.5 px-2 text-center">
                                <input
                                  type="checkbox"
                                  checked={row.selected}
                                  onChange={(e) =>
                                    setMilkRows((prev) =>
                                      prev.map((x) =>
                                        x.student_id === row.student_id ? { ...x, selected: e.target.checked } : x
                                      )
                                    )
                                  }
                                  className="w-4 h-4 accent-teal-600 cursor-pointer"
                                />
                              </td>
                              <td className="py-1.5 px-2 text-center font-black">{row.student_number}</td>
                              <td className="py-1.5 px-2 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                                {row.full_name}
                              </td>
                              {milkDays.map((d) => {
                                const cell = row.days[d] || { milk: 'DRANK_FULL', brushing: 'BRUSHED' };
                                const badge =
                                  milkReviewLayer === 'milk'
                                    ? MILK_SHORT[cell.milk]
                                    : BRUSH_SHORT[cell.brushing];
                                return (
                                  <td key={d} className="py-1 px-0.5 text-center">
                                    <button
                                      type="button"
                                      onClick={() => cycleMilkCell(row.student_id, d)}
                                      title={`คลิกเปลี่ยนสถานะ วันที่ ${d}: ดื่มนม=${MILK_SHORT[cell.milk].title}, แปรงฟัน=${BRUSH_SHORT[cell.brushing].title}`}
                                      className={`w-9 h-7 rounded-lg border font-black text-[11px] cursor-pointer transition hover:scale-105 ${badge.cls}`}
                                    >
                                      {badge.sym}
                                    </button>
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      /* SAVINGS DAY-BY-DAY EDITABLE PREVIEW TABLE */
                      <table className="w-full text-left border-collapse">
                        <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10 text-[11px]">
                          <tr>
                            <th className="py-2 px-2 w-8 text-center">เลือก</th>
                            <th className="py-2 px-2 w-9 text-center">ที่</th>
                            <th className="py-2 px-2 min-w-[165px]">ชื่อ-สกุลนักเรียน (ชั้น {activeGradeLabel})</th>
                            <th className="py-2 px-2">
                              ยอดเงินออมรายวัน (แก้ไขวัน / จำนวนเงิน / เพิ่มวันได้ทุกช่องก่อนบันทึก)
                            </th>
                            <th className="py-2 px-2 text-right w-20">รวม (฿)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {savingsRows.map((row) => (
                            <tr
                              key={row.student_id}
                              className={row.selected ? 'bg-white dark:bg-slate-900' : 'opacity-65'}
                            >
                              <td className="py-2 px-2 text-center">
                                <input
                                  type="checkbox"
                                  checked={row.selected}
                                  onChange={(e) =>
                                    setSavingsRows((prev) =>
                                      prev.map((x) =>
                                        x.student_id === row.student_id
                                          ? { ...x, selected: e.target.checked }
                                          : x
                                      )
                                    )
                                  }
                                  className="w-4 h-4 accent-orange-600 cursor-pointer"
                                />
                              </td>
                              <td className="py-2 px-2 text-center font-black">{row.student_number}</td>
                              <td className="py-2 px-2">
                                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                  <span>{row.full_name}</span>
                                  <span
                                    className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-black ${
                                      row.confidence === 'HIGH'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : row.confidence === 'MEDIUM'
                                        ? 'bg-amber-100 text-amber-800'
                                        : 'bg-slate-100 text-slate-500'
                                    }`}
                                  >
                                    {row.confidence === 'HIGH'
                                      ? 'ตรงชื่อ'
                                      : row.confidence === 'MEDIUM'
                                      ? 'ตรวจทาน'
                                      : 'เพิ่มเองได้'}
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-400 truncate max-w-[180px]">
                                  {row.matched_from}
                                </div>
                              </td>
                              <td className="py-2 px-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {row.daily_entries.map((de, dIdx) => (
                                    <div
                                      key={dIdx}
                                      className="inline-flex items-center gap-1 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 px-1.5 py-1"
                                    >
                                      <span className="text-[10px] font-bold text-amber-800 dark:text-amber-300">
                                        ว.
                                      </span>
                                      <input
                                        type="number"
                                        min={1}
                                        max={31}
                                        value={de.day}
                                        onChange={(e) =>
                                          updateSavingsDailyEntry(row.student_id, dIdx, {
                                            day: Math.max(1, Math.min(31, Number(e.target.value) || 1)),
                                          })
                                        }
                                        className="w-9 rounded border border-amber-300 bg-white dark:bg-slate-900 text-center font-mono font-bold text-[11px]"
                                      />
                                      <span className="text-[10px] text-slate-400">:</span>
                                      <input
                                        type="number"
                                        step="1"
                                        value={de.amount}
                                        onChange={(e) =>
                                          updateSavingsDailyEntry(row.student_id, dIdx, {
                                            amount: Number(e.target.value) || 0,
                                          })
                                        }
                                        className="w-16 rounded border border-emerald-300 bg-white dark:bg-slate-900 text-center font-mono font-black text-emerald-700 text-[11px]"
                                      />
                                      <span className="text-[10px] font-bold">฿</span>
                                      <button
                                        type="button"
                                        onClick={() => removeSavingsDayEntry(row.student_id, dIdx)}
                                        className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                        title="ลบรายการวันนี้"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  ))}
                                  {row.daily_entries.length === 0 &&
                                    [5, 10, 20].map((coin) => (
                                      <button
                                        key={coin}
                                        type="button"
                                        onClick={() => addSavingsDayEntry(row.student_id, coin)}
                                        className="px-2 py-0.5 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-black text-[10px] cursor-pointer"
                                      >
                                        +{coin}฿
                                      </button>
                                    ))}
                                  <button
                                    type="button"
                                    onClick={() => addSavingsDayEntry(row.student_id, 10)}
                                    className="px-2 py-1 rounded-xl border border-dashed border-orange-300 text-orange-700 hover:bg-orange-50 font-black text-[10.5px] inline-flex items-center gap-0.5 cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3" /> เพิ่มวัน
                                  </button>
                                </div>
                              </td>
                              <td className="py-2 px-2 text-right font-mono font-black text-emerald-700 dark:text-emerald-300">
                                {row.monthly_total.toLocaleString('th-TH')}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="bg-emerald-50/80 dark:bg-emerald-950/40 border-t-2 border-emerald-200 dark:border-emerald-800">
                          <tr>
                            <td colSpan={4} className="py-2.5 px-3 text-right font-black text-emerald-900 dark:text-emerald-200">
                              รวมยอดเงินออมที่เลือกบันทึกทั้งหมด ({selectedSavingsStats.count} คน · {selectedSavingsStats.totalEntries} รายการ)
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono font-black text-sm text-emerald-700 dark:text-emerald-300">
                              {selectedSavingsStats.sumBaht.toLocaleString('th-TH')} ฿
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Verification & Confirm Footer (Step 3) */}
        {wizardStep === 'review' && (
          <div className="shrink-0 px-5 py-3.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={teacherVerified}
                onChange={(e) => setTeacherVerified(e.target.checked)}
                className="w-4 h-4 accent-emerald-600 cursor-pointer"
              />
              <span className="font-black text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                ครูประจำชั้นตรวจสอบชื่อนักเรียนและตัวเลขชั้น {activeGradeLabel} ประจำเดือน{' '}
                {formatThaiMonthKey(activeMonthKey)} เทียบกับภาพถ่ายเรียบร้อยแล้ว
              </span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-full bg-slate-200 dark:bg-slate-800 font-bold cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={!teacherVerified || confirmSaveMutation.isPending}
                onClick={() => confirmSaveMutation.mutate()}
                className="px-5 py-2.5 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {confirmSaveMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>
                  {confirmSaveMutation.isPending
                    ? 'กำลังบันทึกลงฐานข้อมูล...'
                    : isGrowth
                    ? `ยืนยัน & บันทึกน้ำหนัก–ส่วนสูง (${selectedGrowthCount} คน)`
                    : isMilk
                    ? `ยืนยัน & บันทึกดื่มนม–แปรงฟัน (${selectedMilkCount} คน · ${milkDays.length} วัน)`
                    : `ยืนยัน & บันทึกเงินออมชั้น ${activeGradeLabel} (${selectedSavingsStats.totalEntries} รายการ · ${selectedSavingsStats.sumBaht.toLocaleString('th-TH')} ฿)`}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
