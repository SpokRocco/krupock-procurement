import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  CheckSquare,
  Database,
  Dices,
  FolderPlus,
  Plus,
  Search,
  Sparkles,
  Square,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  CustomClassGroup,
  PublicRandomizerStudentsResponse,
  RandomizerParticipant,
  SampleGroupPreset,
} from './randomizerTypes';

interface StudentPoolSamplerPanelProps {
  open: boolean;
  onClose: () => void;
  rosterData?: PublicRandomizerStudentsResponse;
  isLoadingRoster: boolean;
  sampleGroups: SampleGroupPreset[];
  onSaveSampleGroup: (group: SampleGroupPreset) => void;
  onDeleteSampleGroup: (id: string) => void;
  customClasses: CustomClassGroup[];
  onChangeCustomClasses: (next: CustomClassGroup[]) => void;
  onApplyParticipants: (
    nextParticipants: RandomizerParticipant[],
    activeGroupLabel?: string
  ) => void;
}

export const StudentPoolSamplerPanel: React.FC<StudentPoolSamplerPanelProps> = ({
  open,
  onClose,
  rosterData,
  isLoadingRoster,
  sampleGroups,
  onSaveSampleGroup,
  onDeleteSampleGroup,
  customClasses,
  onChangeCustomClasses,
  onApplyParticipants,
}) => {
  const [sourceTab, setSourceTab] = useState<'DB' | 'CUSTOM_INDIVIDUAL' | 'CUSTOM_CLASS'>('DB');

  // --- DB Roster Checkbox Sampling State ---
  const [selectedGradeFilter, setSelectedGradeFilter] = useState<string>('ALL');
  const [selectedLevelGroup, setSelectedLevelGroup] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [appendGrade, setAppendGrade] = useState(true);
  const [checkedDbIds, setCheckedDbIds] = useState<Set<string>>(() => new Set());
  const dbInitDoneRef = useRef(false);
  const [randomSampleCount, setRandomSampleCount] = useState(10);
  const [newSampleGroupName, setNewSampleGroupName] = useState('');

  // --- Custom Individual Entry State ---
  const [singleName, setSingleName] = useState('');
  const [singleGrade, setSingleGrade] = useState('');
  const [bulkPasteText, setBulkPasteText] = useState('');
  const [customIndividuals, setCustomIndividuals] = useState<
    Array<{ id: string; name: string; gradeLevel: string; checked: boolean }>
  >([]);

  // --- Custom Class State ---
  const [newClassName, setNewClassName] = useState('');
  const [activeCustomClassId, setActiveCustomClassId] = useState<string>(
    customClasses[0]?.id || ''
  );
  const [classMemberInput, setClassMemberInput] = useState('');

  // Ensure initial DB ids populate once roster finishes loading if none checked yet
  const students = rosterData?.students || [];

  useEffect(() => {
    if (!dbInitDoneRef.current && students.length > 0) {
      setCheckedDbIds(new Set(students.map((s) => s.id)));
      dbInitDoneRef.current = true;
    }
  }, [students]);

  const visibleDbStudents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return students.filter((s) => {
      if (selectedLevelGroup !== 'ALL' && s.level_group !== selectedLevelGroup) return false;
      if (selectedGradeFilter !== 'ALL' && s.grade_level !== selectedGradeFilter) return false;
      if (q) {
        const hay = `${s.full_name} ${s.grade_level} ${s.student_number} ${s.student_code}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [students, selectedLevelGroup, selectedGradeFilter, searchTerm]);

  if (!open) return null;

  const toggleDbStudent = (id: string) => {
    setCheckedDbIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const checkAllVisibleDb = () => {
    setCheckedDbIds((prev) => {
      const next = new Set(prev);
      visibleDbStudents.forEach((s) => next.add(s.id));
      return next;
    });
  };

  const uncheckAllVisibleDb = () => {
    setCheckedDbIds((prev) => {
      const next = new Set(prev);
      visibleDbStudents.forEach((s) => next.delete(s.id));
      return next;
    });
  };

  const selectOnlyVisibleDb = () => {
    setCheckedDbIds(new Set(visibleDbStudents.map((s) => s.id)));
  };

  const selectVisibleByGender = (gender: 'M' | 'F') => {
    setCheckedDbIds(
      new Set(visibleDbStudents.filter((s) => s.gender === gender).map((s) => s.id))
    );
  };

  const selectRandomSampleFromVisible = () => {
    const count = Math.max(1, Math.min(visibleDbStudents.length, Number(randomSampleCount) || 1));
    const copy = [...visibleDbStudents];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    setCheckedDbIds(new Set(copy.slice(0, count).map((s) => s.id)));
  };

  const handleSaveCurrentDbSampleGroup = () => {
    const cleanName = newSampleGroupName.trim();
    if (!cleanName || checkedDbIds.size === 0) return;
    onSaveSampleGroup({
      id: `sg-${Date.now().toString(36)}`,
      name: cleanName,
      sourceKind: 'DB_SUBSET',
      studentIds: Array.from(checkedDbIds),
      appendGrade,
      createdAt: new Date().toISOString(),
    });
    setNewSampleGroupName('');
  };

  const handleApplyDbSelection = (customLabel?: string) => {
    const chosen = students.filter((s) => checkedDbIds.has(s.id));
    if (chosen.length === 0) return;
    const distinctGrades = new Set(chosen.map((s) => s.grade_level));
    const useGradeSuffix = appendGrade && distinctGrades.size > 1;
    const mapped: RandomizerParticipant[] = chosen.map((s) => ({
      id: s.id,
      name: s.full_name,
      displayLabel: useGradeSuffix ? `${s.full_name} (${s.grade_level})` : s.full_name,
      gradeLevel: s.grade_level,
      studentNumber: s.student_number,
      gender: s.gender,
      photoUrl: s.photo_url || '',
      source: 'DB',
    }));
    const label =
      customLabel ||
      (chosen.length === students.length
        ? `ทั้งโรงเรียน (${chosen.length} คน)`
        : distinctGrades.size === 1
        ? `ชั้น ${Array.from(distinctGrades)[0]} (${chosen.length} คน)`
        : `กลุ่มตัวอย่างที่ติ๊กเลือก (${chosen.length} คน)`);
    onApplyParticipants(mapped, label);
    onClose();
  };

  const handleLoadSamplePreset = (preset: SampleGroupPreset) => {
    if (preset.sourceKind === 'DB_SUBSET') {
      const idSet = new Set(preset.studentIds);
      setCheckedDbIds(idSet);
      if (typeof preset.appendGrade === 'boolean') setAppendGrade(preset.appendGrade);
      const chosen = students.filter((s) => idSet.has(s.id));
      if (chosen.length > 0) {
        const distinctGrades = new Set(chosen.map((s) => s.grade_level));
        const useSuffix = Boolean(preset.appendGrade) && distinctGrades.size > 1;
        onApplyParticipants(
          chosen.map((s) => ({
            id: s.id,
            name: s.full_name,
            displayLabel: useSuffix ? `${s.full_name} (${s.grade_level})` : s.full_name,
            gradeLevel: s.grade_level,
            studentNumber: s.student_number,
            gender: s.gender,
            photoUrl: s.photo_url || '',
            source: 'DB',
          })),
          preset.name
        );
        onClose();
      }
    }
  };

  // --- Custom Individual Actions ---
  const addSingleIndividual = () => {
    const clean = singleName.trim();
    if (!clean) return;
    setCustomIndividuals((prev) => [
      ...prev,
      {
        id: `ci-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        name: clean,
        gradeLevel: singleGrade.trim(),
        checked: true,
      },
    ]);
    setSingleName('');
  };

  const importBulkIndividuals = () => {
    const lines = bulkPasteText
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean);
    if (lines.length === 0) return;
    const added = lines.map((line, i) => ({
      id: `ci-${Date.now().toString(36)}-${i}`,
      name: line,
      gradeLevel: singleGrade.trim(),
      checked: true,
    }));
    setCustomIndividuals((prev) => [...prev, ...added]);
    setBulkPasteText('');
  };

  const applyCustomIndividuals = () => {
    const chosen = customIndividuals.filter((c) => c.checked);
    if (chosen.length === 0) return;
    onApplyParticipants(
      chosen.map((c, idx) => ({
        id: c.id,
        name: c.name,
        displayLabel: c.gradeLevel ? `${c.name} (${c.gradeLevel})` : c.name,
        gradeLevel: c.gradeLevel || undefined,
        studentNumber: idx + 1,
        source: 'CUSTOM',
      })),
      `รายชื่อกำหนดเอง (${chosen.length} คน)`
    );
    onClose();
  };

  // --- Custom Class Actions ---
  const createCustomClass = () => {
    const clean = newClassName.trim();
    if (!clean) return;
    const created: CustomClassGroup = {
      id: `cc-${Date.now().toString(36)}`,
      className: clean,
      members: [],
    };
    onChangeCustomClasses([...customClasses, created]);
    setActiveCustomClassId(created.id);
    setNewClassName('');
  };

  const addMembersToActiveCustomClass = () => {
    const targetId = activeCustomClassId || customClasses[0]?.id;
    if (!targetId) return;
    const lines = classMemberInput
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean);
    if (lines.length === 0) return;
    onChangeCustomClasses(
      customClasses.map((cls) => {
        if (cls.id !== targetId) return cls;
        const startNo = cls.members.length + 1;
        return {
          ...cls,
          members: [
            ...cls.members,
            ...lines.map((name, idx) => ({
              id: `cm-${Date.now().toString(36)}-${idx}`,
              name,
              studentNumber: startNo + idx,
              checked: true,
            })),
          ],
        };
      })
    );
    setClassMemberInput('');
  };

  const activeCustomClass =
    customClasses.find((c) => c.id === activeCustomClassId) || customClasses[0] || null;

  const totalCheckedCustomClassMembers = customClasses.reduce(
    (sum, c) => sum + c.members.filter((m) => m.checked).length,
    0
  );

  const applyCustomClassesSelection = () => {
    const selected: RandomizerParticipant[] = [];
    customClasses.forEach((cls) => {
      cls.members
        .filter((m) => m.checked)
        .forEach((m) => {
          selected.push({
            id: m.id,
            name: m.name,
            displayLabel:
              customClasses.length > 1 ? `${m.name} (${cls.className})` : m.name,
            gradeLevel: cls.className,
            studentNumber: m.studentNumber,
            source: 'CUSTOM',
          });
        });
    });
    if (selected.length === 0) return;
    onApplyParticipants(selected, `รายชั้นกำหนดเอง (${selected.length} คน)`);
    onClose();
  };

  return (
    <div
      data-testid="student-pool-sampler-modal"
      className="fixed inset-0 z-[110] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
    >
      <div className="w-full max-w-4xl max-h-[90vh] rounded-[28px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-red-700 via-rose-700 to-indigo-800 text-white flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-black flex items-center gap-2">
              <Users className="w-5 h-5 text-amber-300" />
              <span>จัดการรายชื่อ & ติ๊กเลือกสร้างกลุ่มตัวอย่างก่อนสุ่ม</span>
            </h2>
            <p className="text-[11px] text-rose-100 mt-0.5">
              ดึงรายชื่อจากฐานข้อมูล{rosterData?.school_name || 'โรงเรียนบ้านหาดเค็ด'} หรือกำหนดรายชื่อเองได้ทั้งรายคนและรายชั้น
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Source Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap gap-2 bg-slate-50 dark:bg-slate-950">
          <button
            type="button"
            data-testid="sampler-tab-db"
            onClick={() => setSourceTab('DB')}
            className={`px-3.5 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
              sourceTab === 'DB'
                ? 'bg-indigo-600 text-white shadow'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>ดึงฐานข้อมูลนักเรียน ({students.length} คน)</span>
          </button>
          <button
            type="button"
            data-testid="sampler-tab-custom-individual"
            onClick={() => setSourceTab('CUSTOM_INDIVIDUAL')}
            className={`px-3.5 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
              sourceTab === 'CUSTOM_INDIVIDUAL'
                ? 'bg-rose-600 text-white shadow'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>กำหนดรายชื่อเอง (รายคน)</span>
          </button>
          <button
            type="button"
            data-testid="sampler-tab-custom-class"
            onClick={() => setSourceTab('CUSTOM_CLASS')}
            className={`px-3.5 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
              sourceTab === 'CUSTOM_CLASS'
                ? 'bg-emerald-600 text-white shadow'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
            }`}
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>กำหนดรายชื่อเอง (รายชั้น / กลุ่ม)</span>
          </button>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
          {sourceTab === 'DB' && (
            <>
              {/* Saved Sample Groups Bar */}
              {sampleGroups.length > 0 && (
                <div className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 p-3 space-y-2">
                  <div className="font-black text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>กลุ่มตัวอย่างที่บันทึกไว้ (คลิกโหลดเข้าสุ่มทันที)</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {sampleGroups.map((sg) => (
                      <div
                        key={sg.id}
                        className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 pl-3 pr-1.5 py-1 shadow-xs"
                      >
                        <button
                          type="button"
                          onClick={() => handleLoadSamplePreset(sg)}
                          className="font-black text-slate-800 dark:text-amber-100 hover:text-indigo-600 cursor-pointer"
                        >
                          ⭐ {sg.name} ({sg.studentIds.length} คน)
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSampleGroup(sg.id)}
                          className="p-0.5 rounded-full text-rose-500 hover:bg-rose-50 cursor-pointer"
                          title="ลบกลุ่มตัวอย่างนี้"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Level Group + Individual Grade Filter Pills */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-black text-slate-600 dark:text-slate-300 mr-1">
                    ช่วงชั้น:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedLevelGroup('ALL');
                      setSelectedGradeFilter('ALL');
                    }}
                    className={`px-2.5 py-1 rounded-full font-bold cursor-pointer ${
                      selectedLevelGroup === 'ALL' && selectedGradeFilter === 'ALL'
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    ทั้งโรงเรียน ({students.length})
                  </button>
                  {(rosterData?.level_groups || []).map((lg) => (
                    <button
                      key={lg.key}
                      type="button"
                      onClick={() => {
                        setSelectedLevelGroup(lg.key);
                        setSelectedGradeFilter('ALL');
                      }}
                      className={`px-2.5 py-1 rounded-full font-bold cursor-pointer ${
                        selectedLevelGroup === lg.key
                          ? 'bg-indigo-600 text-white'
                          : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                      }`}
                    >
                      {lg.labelTh}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-black text-slate-600 dark:text-slate-300 mr-1">
                    รายชั้น:
                  </span>
                  {(rosterData?.grades || []).map((g) => (
                    <button
                      key={g.grade_level}
                      type="button"
                      data-testid={`sampler-grade-btn-${g.grade_level}`}
                      onClick={() => {
                        setSelectedLevelGroup('ALL');
                        setSelectedGradeFilter(
                          selectedGradeFilter === g.grade_level ? 'ALL' : g.grade_level
                        );
                      }}
                      className={`px-2.5 py-1 rounded-lg font-black cursor-pointer border transition ${
                        selectedGradeFilter === g.grade_level
                          ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-rose-400'
                      }`}
                    >
                      {g.grade_level} ({g.total})
                    </button>
                  ))}
                </div>
              </div>

              {/* Search + Bulk Sampling Helpers */}
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="ค้นหาชื่อนักเรียน เลขที่ หรือระดับชั้น..."
                      className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                  <label className="inline-flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={appendGrade}
                      onChange={(e) => setAppendGrade(e.target.checked)}
                      className="w-4 h-4 accent-indigo-600"
                    />
                    <span>ต่อท้ายชื่อด้วยชั้น</span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="sampler-select-only-visible-btn"
                    onClick={selectOnlyVisibleDb}
                    className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-black cursor-pointer"
                  >
                    เลือกเฉพาะที่กรองอยู่ ({visibleDbStudents.length})
                  </button>
                  <button
                    type="button"
                    onClick={checkAllVisibleDb}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-bold cursor-pointer inline-flex items-center gap-1"
                  >
                    <CheckSquare className="w-3.5 h-3.5" /> ติ๊กเพิ่มทั้งหมด
                  </button>
                  <button
                    type="button"
                    data-testid="sampler-uncheck-all-btn"
                    onClick={() => setCheckedDbIds(new Set())}
                    className="px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-bold cursor-pointer inline-flex items-center gap-1"
                  >
                    <Square className="w-3.5 h-3.5" /> ล้างที่ติ๊กทั้งหมด
                  </button>
                  <button
                    type="button"
                    onClick={uncheckAllVisibleDb}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold cursor-pointer"
                  >
                    ยกเลิกเฉพาะที่แสดง
                  </button>
                  <button
                    type="button"
                    onClick={() => selectVisibleByGender('M')}
                    className="px-2.5 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 font-bold cursor-pointer"
                  >
                    เฉพาะชาย
                  </button>
                  <button
                    type="button"
                    onClick={() => selectVisibleByGender('F')}
                    className="px-2.5 py-1.5 rounded-lg bg-pink-50 dark:bg-pink-950 text-pink-700 dark:text-pink-300 font-bold cursor-pointer"
                  >
                    เฉพาะหญิง
                  </button>

                  {/* Random Sample Subset Picker */}
                  <div className="inline-flex items-center gap-1 ml-auto bg-white dark:bg-slate-900 border border-violet-200 dark:border-violet-800 rounded-lg px-2 py-1">
                    <Dices className="w-3.5 h-3.5 text-violet-600" />
                    <span className="font-bold text-violet-800 dark:text-violet-300">สุ่มติ๊ก</span>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, visibleDbStudents.length)}
                      value={randomSampleCount}
                      onChange={(e) => setRandomSampleCount(Number(e.target.value) || 1)}
                      className="w-12 text-center font-black border border-slate-200 dark:border-slate-700 rounded px-1 py-0.5 bg-slate-50 dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      onClick={selectRandomSampleFromVisible}
                      className="px-2 py-0.5 rounded bg-violet-600 text-white font-black cursor-pointer"
                    >
                      คน
                    </button>
                  </div>
                </div>
              </div>

              {/* Checkbox Roster Grid */}
              {isLoadingRoster ? (
                <div className="py-12 text-center text-slate-500 font-bold">
                  กำลังดึงรายชื่อนักเรียนจากฐานข้อมูลโรงเรียนบ้านหาดเค็ด...
                </div>
              ) : visibleDbStudents.length === 0 ? (
                <div className="py-10 text-center text-slate-400">
                  ไม่พบรายชื่อนักเรียนที่ตรงกับเงื่อนไขการค้นหา
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[290px] overflow-y-auto pr-1">
                  {visibleDbStudents.map((stu) => {
                    const checked = checkedDbIds.has(stu.id);
                    return (
                      <label
                        key={stu.id}
                        data-testid={`sampler-student-checkbox-${stu.id}`}
                        className={`flex items-center gap-2.5 p-2 rounded-xl border cursor-pointer transition ${
                          checked
                            ? 'bg-indigo-50/90 dark:bg-indigo-950/50 border-indigo-400 dark:border-indigo-700 shadow-xs'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDbStudent(stu.id)}
                          className="w-4 h-4 accent-indigo-600 shrink-0"
                        />
                        {stu.photo_url ? (
                          <img
                            src={stu.photo_url}
                            alt={stu.full_name}
                            className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-white text-[11px] font-black flex items-center justify-center shrink-0">
                            {stu.student_number || '#'}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-slate-900 dark:text-white truncate">
                            {stu.full_name}
                          </div>
                          <div className="text-[10px] text-slate-500 font-semibold">
                            ชั้น {stu.grade_level} · เลขที่ {stu.student_number}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}

              {/* Save Checked Subset as Named Sample Group */}
              <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/50 dark:bg-indigo-950/30 p-3 flex flex-wrap items-center gap-2">
                <BookmarkPlus className="w-4 h-4 text-indigo-600 shrink-0" />
                <input
                  data-testid="sampler-group-name-input"
                  value={newSampleGroupName}
                  onChange={(e) => setNewSampleGroupName(e.target.value)}
                  placeholder="ตั้งชื่อกลุ่มตัวอย่างเพื่อบันทึกไว้ใช้ซ้ำ (เช่น กลุ่มตัวแทนคริสต์มาส ป.4–ป.6)"
                  className="flex-1 min-w-[220px] rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-900 px-3 py-1.5"
                />
                <button
                  type="button"
                  data-testid="sampler-save-group-btn"
                  disabled={!newSampleGroupName.trim() || checkedDbIds.size === 0}
                  onClick={handleSaveCurrentDbSampleGroup}
                  className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black disabled:opacity-40 cursor-pointer"
                >
                  บันทึกกลุ่มตัวอย่าง ({checkedDbIds.size} คน)
                </button>
              </div>
            </>
          )}

          {sourceTab === 'CUSTOM_INDIVIDUAL' && (
            <div className="space-y-4">
              {/* Add Single Person */}
              <div className="rounded-2xl border border-rose-200 dark:border-rose-800 bg-rose-50/40 dark:bg-rose-950/20 p-3.5 space-y-2.5">
                <div className="font-black text-rose-900 dark:text-rose-200">
                  1) เพิ่มรายชื่อทีละคน (รายบุคคล)
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    data-testid="custom-individual-name-input"
                    value={singleName}
                    onChange={(e) => setSingleName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addSingleIndividual();
                      }
                    }}
                    placeholder="พิมพ์ชื่อ-นามสกุล เช่น ด.ช. ต้นกล้า บ้านหาดเค็ด"
                    className="flex-1 min-w-[200px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                  />
                  <input
                    value={singleGrade}
                    onChange={(e) => setSingleGrade(e.target.value)}
                    placeholder="ชั้น/สังกัด (ไม่บังคับ)"
                    className="w-36 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                  />
                  <button
                    type="button"
                    data-testid="custom-individual-add-btn"
                    onClick={addSingleIndividual}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> เพิ่มรายคน
                  </button>
                </div>
              </div>

              {/* Bulk Paste */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-2">
                <div className="font-black text-slate-800 dark:text-slate-200">
                  2) หรือวางหลายรายชื่อพร้อมกัน (บรรทัดละ 1 ชื่อ)
                </div>
                <textarea
                  rows={3}
                  value={bulkPasteText}
                  onChange={(e) => setBulkPasteText(e.target.value)}
                  placeholder={'ด.ช. น่านฟ้า รักเรียน\nด.ญ. ใบบัว สุขใจ\nครูสมใจ ใจดี'}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5"
                />
                <button
                  type="button"
                  onClick={importBulkIndividuals}
                  disabled={!bulkPasteText.trim()}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white font-black disabled:opacity-40 cursor-pointer"
                >
                  + นำเข้ารายชื่อที่วางลงรายการด้านล่าง
                </button>
              </div>

              {/* Checkbox List of Custom Individuals */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-black text-slate-700 dark:text-slate-200">
                    รายชื่อกำหนดเองทั้งหมด ({customIndividuals.length} คน · ติ๊กเลือก{' '}
                    {customIndividuals.filter((x) => x.checked).length} คน)
                  </span>
                  {customIndividuals.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setCustomIndividuals([])}
                      className="text-rose-600 font-bold hover:underline cursor-pointer"
                    >
                      ล้างทั้งหมด
                    </button>
                  )}
                </div>
                {customIndividuals.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 py-6 text-center text-slate-400">
                    ยังไม่มีรายชื่อกำหนดเอง — พิมพ์เพิ่มด้านบนได้เลย
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                    {customIndividuals.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                      >
                        <label className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={item.checked}
                            onChange={(e) =>
                              setCustomIndividuals((prev) =>
                                prev.map((x) =>
                                  x.id === item.id ? { ...x, checked: e.target.checked } : x
                                )
                              )
                            }
                            className="w-4 h-4 accent-rose-600"
                          />
                          <span className="font-bold truncate">{item.name}</span>
                          {item.gradeLevel && (
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-bold">
                              {item.gradeLevel}
                            </span>
                          )}
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setCustomIndividuals((prev) => prev.filter((x) => x.id !== item.id))
                          }
                          className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {sourceTab === 'CUSTOM_CLASS' && (
            <div className="space-y-4">
              {/* Create New Custom Class */}
              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 p-3.5 flex flex-wrap items-center gap-2">
                <input
                  data-testid="custom-class-name-input"
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  placeholder="สร้างกลุ่ม/ชั้นเรียนใหม่ เช่น คณะครูบ้านหาดเค็ด หรือ ป.5 ห้องพิเศษ"
                  className="flex-1 min-w-[220px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                />
                <button
                  type="button"
                  data-testid="custom-class-create-btn"
                  onClick={createCustomClass}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center gap-1 cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" /> สร้างชั้น/กลุ่มใหม่
                </button>
              </div>

              {/* Class Tabs */}
              {customClasses.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 py-8 text-center text-slate-400">
                  ยังไม่มีชั้นเรียนกำหนดเอง — กดสร้างชั้น/กลุ่มด้านบน แล้วเพิ่มรายชื่อแยกตามชั้นได้เลย
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {customClasses.map((cls) => {
                      const checkedCount = cls.members.filter((m) => m.checked).length;
                      const isActive = cls.id === activeCustomClass?.id;
                      return (
                        <div
                          key={cls.id}
                          className={`inline-flex items-center gap-1 rounded-xl border pl-3 pr-1.5 py-1.5 ${
                            isActive
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setActiveCustomClassId(cls.id)}
                            className="font-black cursor-pointer"
                          >
                            {cls.className} ({checkedCount}/{cls.members.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = customClasses.filter((c) => c.id !== cls.id);
                              onChangeCustomClasses(next);
                              if (isActive) setActiveCustomClassId(next[0]?.id || '');
                            }}
                            className="p-0.5 rounded hover:bg-black/15 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {activeCustomClass && (
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3 bg-slate-50/70 dark:bg-slate-950">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-black text-slate-900 dark:text-white">
                          สมาชิกในกลุ่ม: {activeCustomClass.className}
                        </div>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onChangeCustomClasses(
                                customClasses.map((c) =>
                                  c.id === activeCustomClass.id
                                    ? {
                                        ...c,
                                        members: c.members.map((m) => ({ ...m, checked: true })),
                                      }
                                    : c
                                )
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 font-bold cursor-pointer"
                          >
                            ติ๊กทั้งชั้น
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onChangeCustomClasses(
                                customClasses.map((c) =>
                                  c.id === activeCustomClass.id
                                    ? {
                                        ...c,
                                        members: c.members.map((m) => ({ ...m, checked: false })),
                                      }
                                    : c
                                )
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-slate-200 text-slate-700 font-bold cursor-pointer"
                          >
                            ยกเลิกทั้งชั้น
                          </button>
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <textarea
                          rows={2}
                          value={classMemberInput}
                          onChange={(e) => setClassMemberInput(e.target.value)}
                          placeholder="พิมพ์หรือวางรายชื่อสมาชิกในชั้นนี้ (บรรทัดละ 1 คน)"
                          className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2"
                        />
                        <button
                          type="button"
                          onClick={addMembersToActiveCustomClass}
                          disabled={!classMemberInput.trim()}
                          className="px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black disabled:opacity-40 cursor-pointer"
                        >
                          + เพิ่มชื่อ
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto">
                        {activeCustomClass.members.map((m) => (
                          <div
                            key={m.id}
                            className="flex items-center justify-between p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                          >
                            <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                              <input
                                type="checkbox"
                                checked={m.checked}
                                onChange={(e) =>
                                  onChangeCustomClasses(
                                    customClasses.map((c) =>
                                      c.id === activeCustomClass.id
                                        ? {
                                            ...c,
                                            members: c.members.map((x) =>
                                              x.id === m.id
                                                ? { ...x, checked: e.target.checked }
                                                : x
                                            ),
                                          }
                                        : c
                                    )
                                  )
                                }
                                className="w-4 h-4 accent-emerald-600"
                              />
                              <span className="font-bold truncate">{m.name}</span>
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                onChangeCustomClasses(
                                  customClasses.map((c) =>
                                    c.id === activeCustomClass.id
                                      ? {
                                          ...c,
                                          members: c.members.filter((x) => x.id !== m.id),
                                        }
                                      : c
                                  )
                                )
                              }
                              className="p-1 text-rose-500 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky Footer CTA */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
            {sourceTab === 'DB'
              ? `เลือกนักเรียนจากฐานข้อมูลแล้ว ${checkedDbIds.size} / ${students.length} คน`
              : sourceTab === 'CUSTOM_INDIVIDUAL'
              ? `ติ๊กเลือกรายชื่อกำหนดเองแล้ว ${customIndividuals.filter((x) => x.checked).length} คน`
              : `ติ๊กเลือกสมาชิกรวมทุกชั้นกำหนดเอง ${totalCheckedCustomClassMembers} คน`}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              data-testid="sampler-apply-selection-btn"
              disabled={
                sourceTab === 'DB'
                  ? checkedDbIds.size === 0
                  : sourceTab === 'CUSTOM_INDIVIDUAL'
                  ? customIndividuals.filter((x) => x.checked).length === 0
                  : totalCheckedCustomClassMembers === 0
              }
              onClick={() => {
                if (sourceTab === 'DB') handleApplyDbSelection();
                else if (sourceTab === 'CUSTOM_INDIVIDUAL') applyCustomIndividuals();
                else applyCustomClassesSelection();
              }}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-rose-600 hover:brightness-110 text-white font-black text-xs inline-flex items-center gap-1.5 shadow-md disabled:opacity-40 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>นำรายชื่อที่ติ๊กเข้าสู่ระบบสุ่มทันที</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
