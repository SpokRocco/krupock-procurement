import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  RotateCcw,
  Save,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  getObecTalentQuestions,
  OBEC_TALENT_DOMAIN_MAP,
  OBEC_TALENT_DOMAINS,
  resolveTalentLevelBand,
  scoreObecPreliminary,
  scoreObecSpecificDomain,
  type ObecTalentDomainKey,
  type ObecTalentFormKind,
  type ObecTalentRespondentMode,
} from '@obec/shared';
import { apiRequest } from '../../lib/apiClient';
import { useAuth } from '../../context/AuthContext';

interface BriefStudentRef {
  student_id: string;
  student_number: number;
  full_name: string;
  grade_level: string;
  room_number: string;
  assessed: boolean;
  cleared_domains?: ObecTalentDomainKey[];
}

interface SavedSessionRow {
  id: string;
  student_id: string;
  student_full_name: string;
  grade_level: string;
  academic_year: string;
  form_kind: ObecTalentFormKind;
  specific_domain?: ObecTalentDomainKey;
  cleared_domains?: ObecTalentDomainKey[];
  respondent_mode: ObecTalentRespondentMode;
  respondent_name: string;
  answers: Record<string, boolean>;
  updated_at: string;
}

interface TeacherTalentAssessmentPanelProps {
  students: BriefStudentRef[];
  academicYear: string;
  availableYears?: string[];
  onChangeAcademicYear?: (yr: string) => void;
  initialStudentId?: string;
  onSaved: (msg: string) => void;
}

export const TeacherTalentAssessmentPanel: React.FC<TeacherTalentAssessmentPanelProps> = ({
  students,
  academicYear,
  availableYears = [],
  onChangeAcademicYear,
  initialStudentId,
  onSaved,
}) => {
  const { user } = useAuth();
  const [gradeFilter, setGradeFilter] = useState<string>('ป.4');
  const [studentId, setStudentId] = useState<string>(initialStudentId || '');
  const [formKind, setFormKind] = useState<ObecTalentFormKind>('PRELIMINARY');
  const [specificDomain, setSpecificDomain] = useState<ObecTalentDomainKey>('linguistic');
  const [respondentMode, setRespondentMode] = useState<ObecTalentRespondentMode>('TEACHER_OBSERVER');
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [note, setNote] = useState('');

  const grades = useMemo(() => {
    const order = ['อ.3', 'ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6', 'ม.1', 'ม.2', 'ม.3'];
    const set = new Set(students.map((s) => s.grade_level));
    return Array.from(set).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  }, [students]);

  const studentsInGrade = useMemo(
    () =>
      students
        .filter((s) => s.grade_level === gradeFilter)
        .sort((a, b) => a.student_number - b.student_number),
    [students, gradeFilter]
  );

  useEffect(() => {
    if (initialStudentId) {
      const found = students.find((s) => s.student_id === initialStudentId);
      if (found) {
        setGradeFilter(found.grade_level);
        setStudentId(found.student_id);
      }
    }
  }, [initialStudentId, students]);

  useEffect(() => {
    if (studentsInGrade.length > 0 && !studentsInGrade.some((s) => s.student_id === studentId)) {
      setStudentId(studentsInGrade[0].student_id);
    }
  }, [studentsInGrade, studentId]);

  const selectedStudent = students.find((s) => s.student_id === studentId) || null;
  const levelBand = selectedStudent ? resolveTalentLevelBand(selectedStudent.grade_level) : 'PRIMARY';

  const formMeta = useMemo(
    () =>
      getObecTalentQuestions(
        levelBand,
        formKind,
        formKind === 'SPECIFIC' ? specificDomain : undefined
      ),
    [levelBand, formKind, specificDomain]
  );

  const sessionsQuery = useQuery({
    queryKey: ['talent-student-sessions', studentId, academicYear],
    enabled: Boolean(studentId),
    queryFn: () =>
      apiRequest<{ ok: boolean; items: SavedSessionRow[] }>(
        `/talent-screening/sessions?student_id=${encodeURIComponent(
          studentId
        )}&academic_year=${encodeURIComponent(academicYear)}`
      ),
  });

  // Auto-load existing answers if matching session already exists
  useEffect(() => {
    const existing = (sessionsQuery.data?.items || []).find(
      (s) =>
        s.form_kind === formKind &&
        (s.specific_domain || '') === (formKind === 'SPECIFIC' ? specificDomain : '') &&
        s.respondent_mode === respondentMode
    );
    if (existing) {
      setAnswers(existing.answers || {});
    } else {
      setAnswers({});
    }
  }, [sessionsQuery.data?.items, formKind, specificDomain, respondentMode, studentId]);

  const livePrelimScore = useMemo(
    () => (formKind === 'PRELIMINARY' ? scoreObecPreliminary(levelBand, answers) : null),
    [formKind, levelBand, answers]
  );

  const liveSpecificScore = useMemo(
    () =>
      formKind === 'SPECIFIC'
        ? scoreObecSpecificDomain(levelBand, specificDomain, answers)
        : null,
    [formKind, levelBand, specificDomain, answers]
  );

  const saveMutation = useMutation({
    mutationFn: () => {
      if (!selectedStudent) throw new Error('กรุณาเลือกรายชื่อนักเรียน');
      return apiRequest('/talent-screening/sessions', {
        method: 'POST',
        body: JSON.stringify({
          student_id: selectedStudent.student_id,
          form_kind: formKind,
          specific_domain: formKind === 'SPECIFIC' ? specificDomain : undefined,
          respondent_mode: respondentMode,
          respondent_name: user?.fullName || 'ครูผู้ประเมิน',
          used_audio_reader: false,
          academic_year: academicYear,
          answers,
          note: note.trim() || `ประเมินโดย ${user?.fullName || 'ครูผู้ประเมิน'}`,
        }),
      });
    },
    onSuccess: () => {
      void sessionsQuery.refetch();
      onSaved(
        `บันทึกผล${formMeta.titleTh} ของ ${selectedStudent?.full_name || ''} ลงฐานข้อมูลเรียบร้อย!`
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/talent-screening/sessions/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void sessionsQuery.refetch();
      onSaved('ลบรายการประเมินเรียบร้อยแล้ว');
    },
  });

  const clearMutation = useMutation({
    mutationFn: (payload: {
      mode: 'STUDENT_ALL' | 'STUDENT_DOMAIN' | 'GRADE_ALL' | 'GRADE_DOMAIN';
      student_id?: string;
      grade_level?: string;
      domain_key?: ObecTalentDomainKey;
    }) =>
      apiRequest<{ ok: boolean; messageTh: string }>('/talent-screening/sessions/clear', {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          academic_year: academicYear,
        }),
      }),
    onSuccess: (res) => {
      void sessionsQuery.refetch();
      setAnswers({});
      onSaved(res.messageTh || 'เคลียร์ข้อมูลในฐานข้อมูลเรียบร้อยแล้ว');
    },
  });

  const handleClearStudentDomain = (dk: ObecTalentDomainKey) => {
    if (!selectedStudent) return;
    const dom = OBEC_TALENT_DOMAIN_MAP[dk];
    if (
      !window.confirm(
        `ยืนยันเคลียร์ข้อมูล "${dom.nameTh}" ของ ${selectedStudent.full_name} (ปีการศึกษา ${academicYear}) เพื่อให้เด็กตอบคำถามด้านนี้ใหม่ใช่หรือไม่?`
      )
    ) {
      return;
    }
    clearMutation.mutate({
      mode: 'STUDENT_DOMAIN',
      student_id: selectedStudent.student_id,
      domain_key: dk,
    });
  };

  const handleClearStudentAll = () => {
    if (!selectedStudent) return;
    if (
      !window.confirm(
        `ยืนยันเคลียร์ผลวัดแววทั้งหมด (ทั้ง 8 ด้าน + เฉพาะด้าน) ของ ${selectedStudent.full_name} ในปีการศึกษา ${academicYear} เพื่อให้เด็กเข้าตอบใหม่ทั้งหมดใช่หรือไม่?`
      )
    ) {
      return;
    }
    clearMutation.mutate({
      mode: 'STUDENT_ALL',
      student_id: selectedStudent.student_id,
    });
  };

  const handleClearGradeAll = () => {
    if (
      !window.confirm(
        `คำเตือน: ยืนยันเคลียร์ผลวัดแววทั้งหมดของ "ชั้น ${gradeFilter}" ในปีการศึกษา ${academicYear} ใช่หรือไม่?`
      )
    ) {
      return;
    }
    clearMutation.mutate({
      mode: 'GRADE_ALL',
      grade_level: gradeFilter,
    });
  };

  const setAllItems = (val: boolean) => {
    const next: Record<string, boolean> = {};
    for (const item of formMeta.items) {
      next[String(item.no)] = val;
    }
    setAnswers(next);
  };

  const speakItem = (no: number, text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(`ข้อที่ ${no} ${text}`);
    u.lang = 'th-TH';
    u.rate = 0.95;
    window.speechSynthesis.speak(u);
  };

  const answeredCount = Object.keys(answers).length;

  return (
    <div className="space-y-4 text-xs">
      {/* Control Bar */}
      <div className="rounded-[24px] border border-indigo-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="font-black text-sm text-indigo-800 dark:text-indigo-200 flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4" />
            บันทึกและจัดการฐานข้อมูลวัดแววความสามารถพิเศษ — ปีการศึกษา {academicYear}
          </div>
          {onChangeAcademicYear && availableYears.length > 0 && (
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-slate-500">เลือกปีการศึกษาที่บันทึก/เคลียร์:</span>
              <select
                value={academicYear}
                onChange={(e) => onChangeAcademicYear(e.target.value)}
                className="rounded-full border border-indigo-200 dark:border-slate-700 bg-indigo-50/70 dark:bg-slate-950 px-3 py-1 font-black text-indigo-800 dark:text-indigo-200 cursor-pointer"
              >
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    ปีการศึกษา {yr}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="space-y-1">
            <span className="font-black text-slate-700 dark:text-slate-200">1. เลือกระดับชั้น</span>
            <select
              value={gradeFilter}
              onChange={(e) => setGradeFilter(e.target.value)}
              className="w-full rounded-xl border border-indigo-200 dark:border-slate-700 bg-indigo-50/50 dark:bg-slate-950 px-3 py-2 font-black"
            >
              {grades.map((g) => (
                <option key={g} value={g}>
                  ชั้น {g} ({resolveTalentLevelBand(g) === 'SECONDARY' ? 'ชุดมัธยมฯ' : 'ชุดประถมฯ'})
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-black text-slate-700 dark:text-slate-200">2. เลือกรายชื่อนักเรียน</span>
            <select
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className="w-full rounded-xl border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-black"
            >
              {studentsInGrade.map((s) => (
                <option key={s.student_id} value={s.student_id}>
                  เลขที่ {s.student_number} · {s.full_name} {s.assessed ? '✓' : ''}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-black text-slate-700 dark:text-slate-200">3. เลือกฉบับแบบสำรวจ สพฐ.</span>
            <select
              value={formKind === 'PRELIMINARY' ? 'PRELIMINARY' : `SPECIFIC:${specificDomain}`}
              onChange={(e) => {
                const v = e.target.value;
                if (v === 'PRELIMINARY') {
                  setFormKind('PRELIMINARY');
                } else {
                  setFormKind('SPECIFIC');
                  setSpecificDomain(v.replace('SPECIFIC:', '') as ObecTalentDomainKey);
                }
              }}
              className="w-full rounded-xl border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-black"
            >
              <option value="PRELIMINARY">
                ★ แบบสำรวจขั้นต้น ({levelBand === 'SECONDARY' ? '58 ข้อ' : '56 ข้อ'} — ครบ 8 ด้าน)
              </option>
              <optgroup label="แบบสำรวจเจาะลึกเฉพาะด้าน (8 ฉบับ สพฐ.)">
                {OBEC_TALENT_DOMAINS.map((d) => (
                  <option key={d.key} value={`SPECIFIC:${d.key}`}>
                    {d.emoji} เฉพาะ{d.nameTh}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-black text-slate-700 dark:text-slate-200">4. บทบาทผู้ประเมิน</span>
            <select
              value={respondentMode}
              onChange={(e) => setRespondentMode(e.target.value as ObecTalentRespondentMode)}
              className="w-full rounded-xl border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-black"
            >
              <option value="TEACHER_OBSERVER">ครูประจำชั้น / ผู้วิจัยสังเกตประเมิน</option>
              <option value="PARENT_GUARDIAN">ผู้ปกครอง / ผู้ใกล้ชิดให้ข้อมูล</option>
              <option value="STUDENT_SELF">บันทึกแทนนักเรียนประเมินตนเอง</option>
            </select>
          </label>
        </div>

        {/* Teacher Full-Access Database Clear / Reset Control Bar (Per-Domain & Full Student/Grade Reset) */}
        {selectedStudent && (
          <div className="rounded-2xl border border-rose-200/90 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-black text-rose-800 dark:text-rose-200 flex items-center gap-1.5">
                <RotateCcw className="w-4 h-4" />
                สิทธิ์ครูผู้สอน (Full DB Access): เคลียร์ข้อมูลเพื่อให้ {selectedStudent.full_name} เข้าตอบคำถามใหม่ (ปี {academicYear})
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={clearMutation.isPending}
                  onClick={handleClearStudentAll}
                  className="px-3 py-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" /> เคลียร์ทั้งหมดของคนนี้ (ปี {academicYear})
                </button>
                <button
                  type="button"
                  disabled={clearMutation.isPending}
                  onClick={handleClearGradeAll}
                  className="px-3 py-1.5 rounded-full bg-white hover:bg-rose-100 dark:bg-slate-900 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-black text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <AlertTriangle className="w-3.5 h-3.5" /> เคลียร์ทั้งชั้น {gradeFilter}
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                หรือกดเคลียร์แยกเฉพาะด้าน (1 ใน 8 ด้าน) — ระบบจะรีเซ็ตเฉพาะด้านที่เลือกเพื่อให้เด็กเข้าตอบใหม่โดยไม่กระทบอีก 7 ด้าน:
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5">
                {OBEC_TALENT_DOMAINS.map((dom) => {
                  const isCleared = (selectedStudent.cleared_domains || []).includes(dom.key);
                  return (
                    <button
                      key={`clr-${dom.key}`}
                      type="button"
                      disabled={clearMutation.isPending}
                      onClick={() => handleClearStudentDomain(dom.key)}
                      className={`px-2 py-1.5 rounded-xl border text-[10.5px] font-black transition cursor-pointer flex flex-col items-center gap-0.5 disabled:opacity-50 ${
                        isCleared
                          ? 'bg-amber-100 border-amber-400 text-amber-900'
                          : 'bg-white dark:bg-slate-900 border-rose-200 dark:border-rose-900 text-slate-700 dark:text-slate-200 hover:bg-rose-100 hover:border-rose-400'
                      }`}
                    >
                      <span className="truncate max-w-full">
                        {dom.emoji} {dom.shortTh.replace('ด้าน', '')}
                      </span>
                      <span className="text-[9.5px] font-bold text-rose-600 dark:text-rose-400">
                        {isCleared ? 'รอเด็กตอบใหม่' : 'เคลียร์ด้านนี้'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Live Scoring Preview Bar */}
        {livePrelimScore && (
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-black text-indigo-800 dark:text-indigo-200">
                คำนวณคะแนนสดตามตาราง {levelBand === 'SECONDARY' ? '3' : '2'} สพฐ. (ตอบแล้ว{' '}
                {answeredCount}/{formMeta.items.length} ข้อ · ตอบใช่ {livePrelimScore.yesCount} ข้อ)
              </span>
              <span className="font-black text-emerald-700 dark:text-emerald-300">
                ผ่านเกณฑ์ (≥50%): {livePrelimScore.passedDomains.length} ด้าน
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5">
              {livePrelimScore.domains.map((d) => (
                <div
                  key={d.domainKey}
                  className={`rounded-xl px-2 py-1.5 border text-center ${
                    d.passed
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="text-[10px] font-bold text-slate-600 dark:text-slate-300 truncate">
                    {d.shortTh}
                  </div>
                  <div
                    className={`font-black text-xs tabular-nums ${
                      d.passed ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {d.score}/{d.maxScore} ({Math.round(d.pct)}%)
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {liveSpecificScore && (
          <div className="rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="font-black text-indigo-900 dark:text-indigo-200">
                {OBEC_TALENT_DOMAIN_MAP[specificDomain].emoji} คะแนนสดตามตาราง{' '}
                {levelBand === 'SECONDARY' ? '5' : '4'} สพฐ. —{' '}
                <span className="text-emerald-700 dark:text-emerald-300">
                  {liveSpecificScore.verdictLabelTh}
                </span>
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300">
                รวมทั้งฉบับ: <b>{liveSpecificScore.totalScore}/{liveSpecificScore.totalMax}</b> (เกณฑ์{' '}
                {liveSpecificScore.totalPass}) · ความชอบ:{' '}
                <b>{liveSpecificScore.interestScore}/{liveSpecificScore.interestMax}</b> (เกณฑ์{' '}
                {liveSpecificScore.interestPass}) · ความสามารถเฉพาะด้าน:{' '}
                <b>{liveSpecificScore.abilityScore}/{liveSpecificScore.abilityMax}</b> (เกณฑ์{' '}
                {liveSpecificScore.abilityPass})
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-white dark:bg-slate-900 font-black text-indigo-700">
              ตอบแล้ว {answeredCount}/{formMeta.items.length} ข้อ
            </span>
          </div>
        )}
      </div>

      {/* Checklist Items Table */}
      <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
        <div className="px-4 py-3 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-indigo-600" />
            {formMeta.titleTh} ({formMeta.items.length} ข้อต้นฉบับ สพฐ.)
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAllItems(false)}
              className="px-3 py-1 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
            >
              ตั้งค่าเริ่มต้น "ไม่ใช่" ทั้งหมด (แล้วค่อยติ๊กข้อที่ "ใช่")
            </button>
            <button
              type="button"
              onClick={() => setAnswers({})}
              className="px-3 py-1 rounded-full border border-slate-300 dark:border-slate-700 font-bold cursor-pointer"
            >
              ล้างคำตอบ
            </button>
          </div>
        </div>

        <div className="max-h-[470px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {formMeta.items.map((item) => {
            const val = answers[String(item.no)];
            return (
              <div
                key={item.no}
                className={`px-4 py-2.5 flex items-center justify-between gap-3 transition ${
                  val === true
                    ? 'bg-emerald-50/60 dark:bg-emerald-950/20'
                    : val === false
                    ? 'bg-slate-50/40 dark:bg-slate-950/30'
                    : 'bg-white dark:bg-slate-900'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <span className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-black flex items-center justify-center shrink-0">
                    {item.no}
                  </span>
                  <span className="text-xs sm:text-[13px] font-semibold text-slate-800 dark:text-slate-100 leading-relaxed pt-0.5">
                    {item.text}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    title="ฟังเสียงอ่านข้อนี้"
                    onClick={() => speakItem(item.no, item.text)}
                    className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-indigo-50 text-indigo-600 flex items-center justify-center cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnswers((p) => ({ ...p, [String(item.no)]: true }))}
                    className={`px-3 py-1.5 rounded-xl font-black inline-flex items-center gap-1 cursor-pointer transition ${
                      val === true
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-emerald-100'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" /> ใช่
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnswers((p) => ({ ...p, [String(item.no)]: false }))}
                    className={`px-3 py-1.5 rounded-xl font-black inline-flex items-center gap-1 cursor-pointer transition ${
                      val === false
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-rose-100'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" /> ไม่ใช่
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Sticky Save Footer */}
        <div className="px-4 py-3.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="หมายเหตุสังเกตพฤติกรรมเพิ่มเติมของครู/ผู้วิจัย (ไม่บังคับ)..."
            className="flex-1 min-w-[240px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
          />
          <button
            type="button"
            disabled={!selectedStudent || answeredCount === 0 || saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
            className="px-6 py-2.5 rounded-full bg-gradient-to-r from-indigo-600 to-emerald-600 hover:brightness-105 text-white font-black inline-flex items-center gap-2 shadow-md cursor-pointer disabled:opacity-45"
          >
            {saveMutation.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>บันทึกผลแบบสำรวจลงฐานข้อมูล ({answeredCount}/{formMeta.items.length} ข้อ)</span>
          </button>
        </div>
      </div>

      {/* Saved Sessions History for This Student */}
      {(sessionsQuery.data?.items || []).length > 0 && (
        <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 shadow-xs">
          <div className="font-black text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            ประวัติแบบสำรวจที่บันทึกแล้วของ {selectedStudent?.full_name}
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(sessionsQuery.data?.items || []).map((ses) => (
              <div key={ses.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 font-black text-[10.5px]">
                    {ses.form_kind === 'PRELIMINARY'
                      ? 'แบบสำรวจขั้นต้น'
                      : `เฉพาะ${OBEC_TALENT_DOMAIN_MAP[ses.specific_domain!]?.shortTh || ses.specific_domain}`}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-bold text-[10.5px]">
                    {ses.respondent_mode === 'STUDENT_SELF'
                      ? 'นักเรียนตอบเอง'
                      : ses.respondent_mode === 'PARENT_GUARDIAN'
                      ? 'ผู้ปกครอง'
                      : 'ครูผู้ประเมิน'}
                  </span>
                  <span className="text-slate-500">
                    ผู้ตอบ: {ses.respondent_name} · อัปเดต {new Date(ses.updated_at).toLocaleString('th-TH')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('ต้องการลบประวัติการประเมินรายการนี้หรือไม่?')) {
                      deleteMutation.mutate(ses.id);
                    }
                  }}
                  className="px-2.5 py-1 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" /> ลบ
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
