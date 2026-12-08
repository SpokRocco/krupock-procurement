import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { calculateThaiGrade } from '@obec/shared';
import { BookOpenCheck, CheckSquare, MapPin, Save } from 'lucide-react';
import { apiRequest } from '../lib/apiClient';
import { HomeVisitGisMapDashboard } from '../components/classroom/HomeVisitGisMapDashboard';

interface ClassroomOverviewDto {
  ok: boolean;
  date: string;
  classrooms: Array<{ id: string; gradeLevel: string; roomNumber: string; academicYear: string; semester: string }>;
  students: Array<{ id: string; studentCode: string; prefix: string; firstName: string; lastName: string; studentNumber: number }>;
  attendance: Array<{ studentId: string; status: 'PRESENT' | 'LATE' | 'SICK' | 'PERSONAL' | 'ABSENT' }>;
  courses: Array<{
    id: string;
    subjectCode: string;
    subjectName: string;
    indicators: Array<{ code: string; title: string; maxScore: number }>;
  }>;
  gradebookScores: Array<{
    studentId: string;
    courseId: string;
    indicatorScoresJson: Record<string, number>;
    formativeTotal: number;
    midtermScore: number;
    finalScore: number;
    totalScore: number;
    grade: string;
  }>;
  homeVisits: Array<{
    id: string;
    studentId: string;
    visitDate: string;
    latitude: number | null;
    longitude: number | null;
    addressText: string;
    summaryNote: string;
    sdqRiskLevel: 'NORMAL' | 'RISK' | 'PROBLEM';
  }>;
}

const ATT_OPTIONS: Array<{ val: 'PRESENT' | 'LATE' | 'SICK' | 'PERSONAL' | 'ABSENT'; label: string; cls: string }> = [
  { val: 'PRESENT', label: 'มา', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  { val: 'LATE', label: 'สาย', cls: 'bg-amber-100 text-amber-800 border-amber-300' },
  { val: 'SICK', label: 'ป่วย', cls: 'bg-sky-100 text-sky-800 border-sky-300' },
  { val: 'PERSONAL', label: 'ลา', cls: 'bg-violet-100 text-violet-800 border-violet-300' },
  { val: 'ABSENT', label: 'ขาด', cls: 'bg-rose-100 text-rose-800 border-rose-300' },
];

export const ClassroomPage: React.FC<{ initialRoute: string; onNavigate?: (path: string) => void }> = ({
  initialRoute,
  onNavigate,
}) => {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'attendance' | 'gradebook' | 'home-visits'>(() =>
    initialRoute.includes('gradebook')
      ? 'gradebook'
      : initialRoute.includes('home-visits')
      ? 'home-visits'
      : 'attendance'
  );
  const [attMap, setAttMap] = useState<Record<string, 'PRESENT' | 'LATE' | 'SICK' | 'PERSONAL' | 'ABSENT'>>({});
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (initialRoute.includes('gradebook')) setTab('gradebook');
    else if (initialRoute.includes('home-visits')) setTab('home-visits');
    else if (initialRoute.includes('attendance')) setTab('attendance');
  }, [initialRoute]);

  const { data, isLoading } = useQuery({
    queryKey: ['classroom-overview'],
    queryFn: () => apiRequest<ClassroomOverviewDto>('/classroom/overview'),
  });

  useEffect(() => {
    if (!data) return;
    const next: Record<string, 'PRESENT' | 'LATE' | 'SICK' | 'PERSONAL' | 'ABSENT'> = {};
    data.students.forEach((s) => {
      const found = data.attendance.find((a) => a.studentId === s.id);
      next[s.id] = found?.status || 'PRESENT';
    });
    setAttMap(next);
  }, [data]);

  const saveAttMutation = useMutation({
    mutationFn: () =>
      apiRequest('/classroom/attendance', {
        method: 'POST',
        body: JSON.stringify({
          classroomId: data?.classrooms[0]?.id || 'cls-p6-1',
          attendanceDate: data?.date || new Date().toISOString().slice(0, 10),
          periodNumber: 1,
          entries: (data?.students || []).map((s) => ({
            studentId: s.id,
            status: attMap[s.id] || 'PRESENT',
          })),
        }),
      }),
    onSuccess: () => {
      setToast('บันทึกเช็กชื่อประจำวันเรียบร้อยแล้ว');
      setTimeout(() => setToast(''), 3000);
      void qc.invalidateQueries({ queryKey: ['classroom-overview'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
  });

  const updateGradeMutation = useMutation({
    mutationFn: (payload: {
      courseId: string;
      studentId: string;
      indicatorScoresJson: Record<string, number>;
      formativeTotal: number;
      midtermScore: number;
      finalScore: number;
    }) =>
      apiRequest('/classroom/gradebook', {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setToast('อัปเดตคะแนน ปพ.5 เรียบร้อย');
      setTimeout(() => setToast(''), 2500);
      void qc.invalidateQueries({ queryKey: ['classroom-overview'] });
    },
  });

  if (isLoading || !data) {
    return <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />;
  }

  const course = data.courses[0];

  return (
    <div className="space-y-5">
      {toast && (
        <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 px-4 py-2.5 text-xs font-bold text-indigo-800 dark:text-indigo-200">
          {toast}
        </div>
      )}

      {/* Header & Tabs */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold">
            เสาหลักที่ 1 · งานธุรการชั้นเรียน &amp; วิชาการ (ปพ.5)
          </span>
          <h1 className="text-lg sm:text-xl font-extrabold mt-1">
            ชั้น {data.classrooms[0]?.gradeLevel}/{data.classrooms[0]?.roomNumber} · {course?.subjectName}
          </h1>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold">
          <button
            type="button"
            onClick={() => setTab('attendance')}
            className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer ${
              tab === 'attendance' ? 'bg-white dark:bg-slate-900 shadow-2xs text-indigo-600' : 'text-slate-500'
            }`}
          >
            <CheckSquare className="w-3.5 h-3.5" /> เช็กชื่อรายวัน
          </button>
          <button
            type="button"
            onClick={() => setTab('gradebook')}
            className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer ${
              tab === 'gradebook' ? 'bg-white dark:bg-slate-900 shadow-2xs text-indigo-600' : 'text-slate-500'
            }`}
          >
            <BookOpenCheck className="w-3.5 h-3.5" /> วัดผล ปพ.5
          </button>
          <button
            type="button"
            onClick={() => setTab('home-visits')}
            className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer ${
              tab === 'home-visits' ? 'bg-white dark:bg-slate-900 shadow-2xs text-indigo-600' : 'text-slate-500'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" /> เยี่ยมบ้าน GIS แผนที่ &amp; SDQ
          </button>
        </div>
      </div>

      {/* TAB 1: Attendance */}
      {tab === 'attendance' && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold">เช็กชื่อวันที่ {data.date}</h2>
            <button
              type="button"
              onClick={() => saveAttMutation.mutate()}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" /> บันทึกเช็กชื่อ
            </button>
          </div>
          <div className="space-y-2.5">
            {data.students.map((st) => {
              const curr = attMap[st.id] || 'PRESENT';
              return (
                <div
                  key={st.id}
                  className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <span className="text-xs font-mono text-slate-400 mr-2">#{st.studentNumber}</span>
                    <span className="text-sm font-bold">
                      {st.prefix}
                      {st.firstName} {st.lastName}
                    </span>
                    <span className="ml-2 text-[11px] font-mono text-slate-400">{st.studentCode}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ATT_OPTIONS.map((op) => (
                      <button
                        key={op.val}
                        type="button"
                        onClick={() => setAttMap((prev) => ({ ...prev, [st.id]: op.val }))}
                        className={`px-3 py-1 rounded-full text-xs font-bold border transition cursor-pointer ${
                          curr === op.val
                            ? op.cls
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {op.label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: Gradebook ปพ.5 */}
      {tab === 'gradebook' && course && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 overflow-x-auto">
          <h2 className="text-sm font-extrabold mb-3">
            ตารางวัดผล ปพ.5 ตามตัวชี้วัด ({course.subjectCode} {course.subjectName})
          </h2>
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 px-2">ชื่อ - สกุล</th>
                <th className="py-2 px-2 text-center">ระหว่างเรียน (60)</th>
                <th className="py-2 px-2 text-center">กลางภาค (20)</th>
                <th className="py-2 px-2 text-center">ปลายภาค (20)</th>
                <th className="py-2 px-2 text-center">รวม (100)</th>
                <th className="py-2 px-2 text-center">เกรด</th>
                <th className="py-2 px-2 text-right">ปรับคะแนน</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
              {data.students.map((st) => {
                const sc = data.gradebookScores.find((g) => g.studentId === st.id);
                const form = sc?.formativeTotal ?? 45;
                const mid = sc?.midtermScore ?? 15;
                const fin = sc?.finalScore ?? 15;
                const total = form + mid + fin;
                const grade = calculateThaiGrade(total);
                return (
                  <tr key={st.id}>
                    <td className="py-2.5 px-2 font-bold">
                      {st.prefix}
                      {st.firstName} {st.lastName}
                    </td>
                    <td className="py-2.5 px-2 text-center">{form}</td>
                    <td className="py-2.5 px-2 text-center">{mid}</td>
                    <td className="py-2.5 px-2 text-center">{fin}</td>
                    <td className="py-2.5 px-2 text-center font-extrabold">{total}</td>
                    <td className="py-2.5 px-2 text-center">
                      <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-200 font-extrabold">
                        {grade}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          updateGradeMutation.mutate({
                            courseId: course.id,
                            studentId: st.id,
                            indicatorScoresJson: sc?.indicatorScoresJson || {},
                            formativeTotal: Math.min(60, form + 2),
                            midtermScore: mid,
                            finalScore: fin,
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-indigo-100 dark:bg-slate-800 text-[11px] font-bold cursor-pointer"
                      >
                        +2 ระหว่างเรียน
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: Home Visits GIS 2D / 2.5D Map + SDQ */}
      {tab === 'home-visits' && <HomeVisitGisMapDashboard onNavigate={onNavigate} />}
    </div>
  );
};
