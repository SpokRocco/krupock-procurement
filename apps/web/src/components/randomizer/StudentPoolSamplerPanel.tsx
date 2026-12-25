import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  CheckSquare,
  Database,
  Dices,
  Edit3,
  FolderPlus,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Square,
  Tag,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  ACTIVITY_TAG_PRESETS,
  type CustomClassGroup,
  type PublicRandomizerStudentsResponse,
  type RandomizerParticipant,
  type SampleGroupPreset,
} from './randomizerTypes';

export interface SaveSampleGroupInput {
  id?: string;
  name: string;
  activityTag: string;
  description?: string;
  sourceKind: 'DB_SUBSET' | 'CUSTOM' | 'MIXED';
  studentIds: string[];
  customItems: Array<{ id: string; name: string; gradeLevel?: string }>;
  appendGrade: boolean;
}

interface StudentPoolSamplerPanelProps {
  open: boolean;
  onClose: () => void;
  rosterData?: PublicRandomizerStudentsResponse;
  isLoadingRoster: boolean;
  sampleGroups: SampleGroupPreset[];
  editingGroup?: SampleGroupPreset | null;
  isSavingGroup?: boolean;
  onSaveSampleGroup: (input: SaveSampleGroupInput) => Promise<SampleGroupPreset | null>;
  onDeleteSampleGroup: (id: string) => Promise<void> | void;
  onLoadSampleGroup: (group: SampleGroupPreset) => void;
  customClasses: CustomClassGroup[];
  onChangeCustomClasses: (next: CustomClassGroup[]) => void;
  onApplyParticipants: (
    nextParticipants: RandomizerParticipant[],
    activeGroupLabel?: string,
    activeGroupId?: string | null
  ) => void;
}

export const StudentPoolSamplerPanel: React.FC<StudentPoolSamplerPanelProps> = ({
  open,
  onClose,
  rosterData,
  isLoadingRoster,
  sampleGroups,
  editingGroup,
  isSavingGroup = false,
  onSaveSampleGroup,
  onDeleteSampleGroup,
  onLoadSampleGroup,
  customClasses,
  onChangeCustomClasses,
  onApplyParticipants,
}) => {
  const [sourceTab, setSourceTab] = useState<'DB' | 'CUSTOM_INDIVIDUAL' | 'CUSTOM_CLASS'>('DB');

  // --- Sample Group Metadata (for Creating or Editing an Activity Sample Group) ---
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [groupName, setGroupName] = useState('');
  const [activityTag, setActivityTag] = useState<string>(ACTIVITY_TAG_PRESETS[0]);
  const [groupDescription, setGroupDescription] = useState('');
  const [saveNotice, setSaveNotice] = useState('');

  // --- DB Roster Checkbox Sampling State ---
  const [selectedGradeFilter, setSelectedGradeFilter] = useState<string>('ALL');
  const [selectedLevelGroup, setSelectedLevelGroup] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [appendGrade, setAppendGrade] = useState(true);
  const [checkedDbIds, setCheckedDbIds] = useState<Set<string>>(() => new Set());
  const dbInitDoneRef = useRef(false);
  const [randomSampleCount, setRandomSampleCount] = useState(10);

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

  const students = rosterData?.students || [];

  // Initialize checked DB students on first roster load
  useEffect(() => {
    if (!dbInitDoneRef.current && students.length > 0 && !editingGroup) {
      setCheckedDbIds(new Set(students.map((s) => s.id)));
      dbInitDoneRef.current = true;
    }
  }, [students, editingGroup]);

  // Sync editing group state whenever modal opens or editingGroup changes
  useEffect(() => {
    if (!open) return;
    setSaveNotice('');
    if (editingGroup) {
      setEditingId(editingGroup.id);
      setGroupName(editingGroup.name);
      setActivityTag(editingGroup.activityTag || ACTIVITY_TAG_PRESETS[0]);
      setGroupDescription(editingGroup.description || '');
      setAppendGrade(editingGroup.appendGrade ?? true);
      setCheckedDbIds(new Set(editingGroup.studentIds || []));
      if (editingGroup.customItems && editingGroup.customItems.length > 0) {
        setCustomIndividuals(
          editingGroup.customItems.map((c) => ({
            id: c.id,
            name: c.name,
            gradeLevel: c.gradeLevel || '',
            checked: true,
          }))
        );
      } else {
        setCustomIndividuals([]);
      }
      setSourceTab(editingGroup.sourceKind === 'CUSTOM' ? 'CUSTOM_INDIVIDUAL' : 'DB');
    } else {
      setEditingId(undefined);
      setGroupName('');
      setActivityTag(ACTIVITY_TAG_PRESETS[0]);
      setGroupDescription('');
    }
  }, [open, editingGroup]);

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

  // Collect selected items for the current active tab (or combined when saving)
  const buildCurrentSelection = (): {
    participants: RandomizerParticipant[];
    studentIds: string[];
    customItems: Array<{ id: string; name: string; gradeLevel?: string }>;
    sourceKind: 'DB_SUBSET' | 'CUSTOM' | 'MIXED';
    defaultLabel: string;
  } => {
    if (sourceTab === 'CUSTOM_INDIVIDUAL') {
      const chosen = customIndividuals.filter((c) => c.checked);
      return {
        participants: chosen.map((c, idx) => ({
          id: c.id,
          name: c.name,
          displayLabel: c.gradeLevel ? `${c.name} (${c.gradeLevel})` : c.name,
          gradeLevel: c.gradeLevel || undefined,
          studentNumber: idx + 1,
          source: 'CUSTOM',
        })),
        studentIds: [],
        customItems: chosen.map((c) => ({
          id: c.id,
          name: c.name,
          ...(c.gradeLevel ? { gradeLevel: c.gradeLevel } : {}),
        })),
        sourceKind: 'CUSTOM',
        defaultLabel: `รายชื่อกำหนดเอง (${chosen.length} คน)`,
      };
    }

    if (sourceTab === 'CUSTOM_CLASS') {
      const selected: RandomizerParticipant[] = [];
      const customItems: Array<{ id: string; name: string; gradeLevel?: string }> = [];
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
            customItems.push({
              id: m.id,
              name: m.name,
              gradeLevel: cls.className,
            });
          });
      });
      return {
        participants: selected,
        studentIds: [],
        customItems,
        sourceKind: 'CUSTOM',
        defaultLabel: `รายชั้นกำหนดเอง (${selected.length} คน)`,
      };
    }

    // DB Tab (optionally also includes any checked customIndividuals when editing a mixed group)
    const chosenDb = students.filter((s) => checkedDbIds.has(s.id));
    const distinctGrades = new Set(chosenDb.map((s) => s.grade_level));
    const useGradeSuffix = appendGrade && distinctGrades.size > 1;
    const dbParticipants: RandomizerParticipant[] = chosenDb.map((s) => ({
      id: s.id,
      name: s.full_name,
      displayLabel: useGradeSuffix ? `${s.full_name} (${s.grade_level})` : s.full_name,
      gradeLevel: s.grade_level,
      studentNumber: s.student_number,
      gender: s.gender,
      photoUrl: s.photo_url || '',
      source: 'DB',
    }));

    const checkedExtras = customIndividuals.filter((c) => c.checked);
    const extraParticipants: RandomizerParticipant[] = checkedExtras.map((c) => ({
      id: c.id,
      name: c.name,
      displayLabel: c.gradeLevel ? `${c.name} (${c.gradeLevel})` : c.name,
      gradeLevel: c.gradeLevel || undefined,
      source: 'CUSTOM',
    }));

    const merged = [...dbParticipants, ...extraParticipants];
    const label =
      chosenDb.length === students.length && extraParticipants.length === 0
        ? `ทั้งโรงเรียน (${chosenDb.length} คน)`
        : distinctGrades.size === 1 && extraParticipants.length === 0
        ? `ชั้น ${Array.from(distinctGrades)[0]} (${chosenDb.length} คน)`
        : `กลุ่มตัวอย่างที่ติ๊กเลือก (${merged.length} คน)`;

    return {
      participants: merged,
      studentIds: chosenDb.map((s) => s.id),
      customItems: checkedExtras.map((c) => ({
        id: c.id,
        name: c.name,
        ...(c.gradeLevel ? { gradeLevel: c.gradeLevel } : {}),
      })),
      sourceKind:
        chosenDb.length > 0 && checkedExtras.length > 0
          ? 'MIXED'
          : checkedExtras.length > 0
          ? 'CUSTOM'
          : 'DB_SUBSET',
      defaultLabel: label,
    };
  };

  const currentSelection = buildCurrentSelection();
  const currentSelectedCount = currentSelection.participants.length;

  const handleSaveGroup = async (andApply: boolean) => {
    const cleanName = groupName.trim();
    if (!cleanName || currentSelectedCount === 0) return;

    const saved = await onSaveSampleGroup({
      id: editingId,
      name: cleanName,
      activityTag: activityTag.trim() || ACTIVITY_TAG_PRESETS[0],
      description: groupDescription.trim(),
      sourceKind: currentSelection.sourceKind,
      studentIds: currentSelection.studentIds,
      customItems: currentSelection.customItems,
      appendGrade,
    });

    if (saved) {
      setSaveNotice(`บันทึกกลุ่มตัวอย่าง "${saved.name}" เรียบร้อยแล้ว!`);
      if (andApply) {
        onApplyParticipants(
          currentSelection.participants,
          `${saved.name} (${saved.activityTag})`,
          saved.id
        );
        onClose();
      } else {
        setEditingId(undefined);
        setGroupName('');
        setGroupDescription('');
      }
    }
  };

  const handleStartEditExisting = (sg: SampleGroupPreset) => {
    setEditingId(sg.id);
    setGroupName(sg.name);
    setActivityTag(sg.activityTag || ACTIVITY_TAG_PRESETS[0]);
    setGroupDescription(sg.description || '');
    setAppendGrade(sg.appendGrade ?? true);
    setCheckedDbIds(new Set(sg.studentIds || []));
    setCustomIndividuals(
      (sg.customItems || []).map((c) => ({
        id: c.id,
        name: c.name,
        gradeLevel: c.gradeLevel || '',
        checked: true,
      }))
    );
    setSourceTab(sg.sourceKind === 'CUSTOM' ? 'CUSTOM_INDIVIDUAL' : 'DB');
    setSaveNotice(`กำลังแก้ไขกลุ่มตัวอย่าง "${sg.name}"`);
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

  return (
    <div
      data-testid="student-pool-sampler-modal"
      className="fixed inset-0 z-[170] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 text-slate-900 dark:text-slate-100"
    >
      <div className="w-full max-w-5xl max-h-[92vh] rounded-[28px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-red-700 via-rose-700 to-indigo-800 text-white flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-black flex items-center gap-2">
              <Users className="w-5 h-5 text-amber-300" />
              <span>
                {editingId
                  ? `แก้ไขกลุ่มตัวอย่าง: ${groupName}`
                  : 'สร้าง & จัดการกลุ่มตัวอย่างนักเรียนเฉพาะกิจกรรม'}
              </span>
            </h2>
            <p className="text-[11px] text-rose-100 mt-0.5">
              เลือกติ๊กรายชื่อนักเรียนจากฐานข้อมูล{rosterData?.school_name || 'โรงเรียนบ้านหาดเค็ด'} หรือกำหนดรายชื่อเอง แล้วบันทึกลงฐานข้อมูลเพื่อใช้ซ้ำได้ทุกกิจกรรม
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

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
          {/* SAVED ACTIVITY SAMPLE GROUPS SHELF (ALWAYS VISIBLE AT TOP) */}
          {sampleGroups.length > 0 && (
            <div className="rounded-2xl border border-amber-300/80 dark:border-amber-800/70 bg-amber-50/75 dark:bg-amber-950/30 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="font-black text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-600" />
                  <span>
                    กลุ่มตัวอย่างกิจกรรมที่บันทึกไว้ในระบบ ({sampleGroups.length} กลุ่ม · ใช้ซ้ำได้ทุกกิจกรรม)
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {sampleGroups.map((sg) => {
                  const totalMembers =
                    (sg.studentIds?.length || 0) + (sg.customItems?.length || 0);
                  return (
                    <div
                      key={sg.id}
                      className="rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 p-2.5 flex items-center justify-between gap-2 shadow-2xs"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onLoadSampleGroup(sg);
                          onClose();
                        }}
                        className="text-left min-w-0 flex-1 cursor-pointer group"
                      >
                        <div className="text-[10px] font-black text-rose-600 dark:text-rose-300 truncate">
                          {sg.activityTag || '✨ กิจกรรมโรงเรียน'}
                        </div>
                        <div className="font-black text-slate-900 dark:text-white group-hover:text-indigo-600 truncate">
                          ⭐ {sg.name}
                        </div>
                        <div className="text-[10.5px] text-slate-500 font-semibold">
                          สมาชิก {totalMembers} คน
                        </div>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEditExisting(sg)}
                          className="p-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-100 cursor-pointer"
                          title="แก้ไขกลุ่มตัวอย่างนี้"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteSampleGroup(sg.id)}
                          className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950 text-rose-600 hover:bg-rose-100 cursor-pointer"
                          title="ลบกลุ่มตัวอย่างนี้"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB CONTENT: DB / CUSTOM INDIVIDUAL / CUSTOM CLASS */}
          {sourceTab === 'DB' && (
            <>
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
                <div className="py-10 text-center text-slate-500 font-bold">
                  กำลังดึงรายชื่อนักเรียนจากฐานข้อมูลโรงเรียนบ้านหาดเค็ด...
                </div>
              ) : visibleDbStudents.length === 0 ? (
                <div className="py-8 text-center text-slate-400">
                  ไม่พบรายชื่อนักเรียนที่ตรงกับเงื่อนไขการค้นหา
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[250px] overflow-y-auto pr-1">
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
            </>
          )}

          {sourceTab === 'CUSTOM_INDIVIDUAL' && (
            <div className="space-y-4">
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
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto">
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

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto">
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

          {/* SAVE AS REUSABLE ACTIVITY SAMPLE GROUP BOX (WORKS FOR ALL 3 TABS + SAVES TO SUPABASE!) */}
          <div className="rounded-2xl border-2 border-indigo-300 dark:border-indigo-700 bg-gradient-to-br from-indigo-50/90 via-white to-rose-50/70 dark:from-indigo-950/40 dark:to-slate-900 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-black text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5 text-sm">
                <BookmarkPlus className="w-4 h-4 text-indigo-600" />
                <span>
                  {editingId
                    ? 'อัปเดตกลุ่มตัวอย่างกิจกรรมนี้ลงฐานข้อมูล'
                    : 'บันทึกเป็น “กลุ่มตัวอย่างนักเรียนเฉพาะกิจกรรม” เพื่อใช้ซ้ำในครั้งต่อไป'}
                </span>
              </div>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(undefined);
                    setGroupName('');
                    setGroupDescription('');
                  }}
                  className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                >
                  ยกเลิกการแก้ไข (สร้างกลุ่มใหม่แทน)
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <label className="sm:col-span-6 space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300">
                  ชื่อกลุ่มตัวอย่าง * (เช่น ตัวแทนตอบปัญหา ป.4–ป.6 / จับรางวัลคริสต์มาส)
                </span>
                <input
                  data-testid="sampler-group-name-input"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="ระบุชื่อกลุ่มตัวอย่าง..."
                  className="w-full rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                />
              </label>

              <label className="sm:col-span-6 space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1">
                  <Tag className="w-3 h-3 text-rose-500" /> กิจกรรมที่จะใช้สุ่ม (Activity Tag)
                </span>
                <input
                  data-testid="sampler-activity-tag-input"
                  value={activityTag}
                  onChange={(e) => setActivityTag(e.target.value)}
                  placeholder="เช่น 🎄 กิจกรรมวันคริสต์มาส"
                  className="w-full rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                />
              </label>
            </div>

            {/* Activity Tag Quick Preset Pills */}
            <div className="flex flex-wrap gap-1.5">
              {ACTIVITY_TAG_PRESETS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setActivityTag(tag)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer border transition ${
                    activityTag === tag
                      ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-rose-400'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>

            {saveNotice && (
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 px-3 py-1.5 text-emerald-800 dark:text-emerald-200 font-black">
                ✅ {saveNotice}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                data-testid="sampler-save-and-apply-group-btn"
                disabled={!groupName.trim() || currentSelectedCount === 0 || isSavingGroup}
                onClick={() => void handleSaveGroup(true)}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-rose-600 hover:brightness-110 text-white font-black text-xs inline-flex items-center gap-1.5 shadow disabled:opacity-40 cursor-pointer"
              >
                {isSavingGroup ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <BookmarkPlus className="w-3.5 h-3.5" />
                )}
                <span>
                  {editingId
                    ? `บันทึกการแก้ไข & ใช้สุ่มทันที (${currentSelectedCount} คน)`
                    : `บันทึกกลุ่มตัวอย่าง & ใช้สุ่มทันที (${currentSelectedCount} คน)`}
                </span>
              </button>

              <button
                type="button"
                data-testid="sampler-save-group-btn"
                disabled={!groupName.trim() || currentSelectedCount === 0 || isSavingGroup}
                onClick={() => void handleSaveGroup(false)}
                className="px-3.5 py-2 rounded-xl bg-indigo-100 hover:bg-indigo-200 dark:bg-indigo-950 dark:hover:bg-indigo-900 text-indigo-800 dark:text-indigo-200 font-black text-xs disabled:opacity-40 cursor-pointer"
              >
                บันทึกเก็บไว้ก่อน
              </button>
            </div>
          </div>
        </div>

        {/* Sticky Footer CTA */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
            เลือกรายชื่อพร้อมสุ่มในแท็บนี้ทั้งหมด{' '}
            <strong className="text-indigo-600 dark:text-amber-300">{currentSelectedCount} คน</strong>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs cursor-pointer"
            >
              ปิด
            </button>
            <button
              type="button"
              data-testid="sampler-apply-selection-btn"
              disabled={currentSelectedCount === 0}
              onClick={() => {
                onApplyParticipants(
                  currentSelection.participants,
                  currentSelection.defaultLabel,
                  null
                );
                onClose();
              }}
              className="px-5 py-2 rounded-xl bg-slate-900 dark:bg-emerald-600 hover:brightness-110 text-white font-black text-xs inline-flex items-center gap-1.5 shadow-md disabled:opacity-40 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>นำรายชื่อที่ติ๊กไปสุ่มทันที (ไม่บันทึกกลุ่ม)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
