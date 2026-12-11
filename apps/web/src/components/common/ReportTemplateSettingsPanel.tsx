import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Save,
  SlidersHorizontal,
} from 'lucide-react';

export interface ReportTemplateConfig {
  schoolName: string;
  affiliation: string;
  teacherName: string;
  teacherPosition: string;
  directorName: string;
  directorPosition: string;
  reportDateMode: 'auto' | 'custom';
  customDateIso: string; // YYYY-MM-DD (AD)
  customDateText: string; // Editable Thai date text
  coverTitle: string;
  coverSubtitle: string;
  coverNote: string;
  headerText: string;
  footerText: string;
  showReportDate: boolean;
  showDirectorSign: boolean;
}

const THAI_MONTH_FULL = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

const THAI_WEEKDAYS_SHORT = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

export function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatIsoToThaiOfficialDate(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || '').trim());
  if (!m) {
    const now = new Date();
    return `${now.getDate()} ${THAI_MONTH_FULL[now.getMonth()]} พ.ศ. ${now.getFullYear() + 543}`;
  }
  const adYear = Number(m[1]);
  const monthIdx = Math.max(0, Math.min(11, Number(m[2]) - 1));
  const day = Number(m[3]);
  const beYear = adYear > 2400 ? adYear : adYear + 543;
  return `${day} ${THAI_MONTH_FULL[monthIdx]} พ.ศ. ${beYear}`;
}

export function resolveEffectiveReportDateThai(cfg: ReportTemplateConfig): string {
  if (cfg.reportDateMode === 'auto') {
    return formatIsoToThaiOfficialDate(getTodayIsoLocal());
  }
  if (cfg.customDateText.trim()) return cfg.customDateText.trim();
  return formatIsoToThaiOfficialDate(cfg.customDateIso || getTodayIsoLocal());
}

export function createDefaultReportTemplateConfig(
  partial: Partial<ReportTemplateConfig>
): ReportTemplateConfig {
  const todayIso = getTodayIsoLocal();
  return {
    schoolName: partial.schoolName || 'โรงเรียนบ้านหาดเค็ด',
    affiliation: partial.affiliation || 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
    teacherName: partial.teacherName || '',
    teacherPosition: partial.teacherPosition || 'ครูประจำชั้น',
    directorName: partial.directorName || '',
    directorPosition: partial.directorPosition || 'ผู้อำนวยการสถานศึกษา',
    reportDateMode: partial.reportDateMode || 'auto',
    customDateIso: partial.customDateIso || todayIso,
    customDateText: partial.customDateText || formatIsoToThaiOfficialDate(todayIso),
    coverTitle: partial.coverTitle || '',
    coverSubtitle: partial.coverSubtitle || '',
    coverNote: partial.coverNote || '',
    headerText: partial.headerText || '',
    footerText: partial.footerText || '',
    showReportDate: partial.showReportDate ?? true,
    showDirectorSign: partial.showDirectorSign ?? true,
  };
}

export function loadSavedReportTemplateConfig(
  storageKey: string,
  defaults: Partial<ReportTemplateConfig>
): ReportTemplateConfig {
  const base = createDefaultReportTemplateConfig(defaults);
  if (typeof window === 'undefined') return base;
  try {
    const raw = window.localStorage.getItem(`krupock_rpt_tpl_${storageKey}`);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<ReportTemplateConfig>;
    return {
      ...base,
      ...parsed,
      // Keep teacher/school defaults if saved value was empty
      schoolName: parsed.schoolName?.trim() ? parsed.schoolName : base.schoolName,
      affiliation: parsed.affiliation?.trim() ? parsed.affiliation : base.affiliation,
      teacherName: parsed.teacherName?.trim() ? parsed.teacherName : base.teacherName,
      directorName: parsed.directorName?.trim() ? parsed.directorName : base.directorName,
      // Auto date mode always stays fresh to real print date unless user explicitly saved custom
      reportDateMode: parsed.reportDateMode === 'custom' ? 'custom' : 'auto',
    };
  } catch {
    return base;
  }
}

export function saveReportTemplateConfig(storageKey: string, cfg: ReportTemplateConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`krupock_rpt_tpl_${storageKey}`, JSON.stringify(cfg));
  } catch {
    // ignore storage quota
  }
}

interface ReportTemplateSettingsPanelProps {
  value: ReportTemplateConfig;
  onChange: (next: ReportTemplateConfig) => void;
  storageKey: string;
  teacherSuggestions?: string[];
  showCoverFields?: boolean;
  extraRightSlot?: React.ReactNode;
  onSavedToast?: (msg: string) => void;
}

/**
 * Universal Pre-Print Report Template Settings Bar & Interactive Thai Calendar Date Picker.
 * Lets teachers customize Homeroom Teacher, School Director, Report Print Date
 * (defaulting to today's actual print date, with Calendar Dropdown Picker & manual text edit),
 * plus Cover Title/Subtitle and Page Header/Footer before printing or downloading PDF/Word.
 */
export const ReportTemplateSettingsPanel: React.FC<ReportTemplateSettingsPanelProps> = ({
  value,
  onChange,
  storageKey,
  teacherSuggestions = [],
  showCoverFields = true,
  extraRightSlot,
  onSavedToast,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const calWrapRef = useRef<HTMLDivElement | null>(null);

  const todayIso = getTodayIsoLocal();
  const activeIso = value.reportDateMode === 'auto' ? todayIso : value.customDateIso || todayIso;

  // Viewing month/year in interactive Thai calendar popup
  const [viewYear, setViewYear] = useState<number>(() => {
    const m = /^(\d{4})-(\d{2})/.exec(activeIso);
    return m ? Number(m[1]) : new Date().getFullYear();
  });
  const [viewMonthIdx, setViewMonthIdx] = useState<number>(() => {
    const m = /^(\d{4})-(\d{2})/.exec(activeIso);
    return m ? Math.max(0, Math.min(11, Number(m[2]) - 1)) : new Date().getMonth();
  });

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (calWrapRef.current && !calWrapRef.current.contains(e.target as Node)) {
        setCalendarOpen(false);
      }
    };
    if (calendarOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [calendarOpen]);

  const calendarCells = useMemo(() => {
    const firstDow = new Date(viewYear, viewMonthIdx, 1).getDay();
    const totalDays = new Date(viewYear, viewMonthIdx + 1, 0).getDate();
    const cells: Array<{ day: number | null; iso: string }> = [];
    for (let i = 0; i < firstDow; i += 1) cells.push({ day: null, iso: '' });
    for (let d = 1; d <= totalDays; d += 1) {
      const iso = `${viewYear}-${String(viewMonthIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, iso });
    }
    return cells;
  }, [viewYear, viewMonthIdx]);

  const effectiveDateDisplay = resolveEffectiveReportDateThai(value);

  const handleSelectCalendarDay = (iso: string) => {
    onChange({
      ...value,
      reportDateMode: 'custom',
      customDateIso: iso,
      customDateText: formatIsoToThaiOfficialDate(iso),
    });
    setCalendarOpen(false);
  };

  const handleUseAutoToday = () => {
    const tIso = getTodayIsoLocal();
    const [y, mo] = tIso.split('-').map(Number);
    setViewYear(y);
    setViewMonthIdx(mo - 1);
    onChange({
      ...value,
      reportDateMode: 'auto',
      customDateIso: tIso,
      customDateText: formatIsoToThaiOfficialDate(tIso),
    });
    setCalendarOpen(false);
  };

  const handleShiftMonth = (delta: number) => {
    let m = viewMonthIdx + delta;
    let y = viewYear;
    if (m < 0) {
      m = 11;
      y -= 1;
    } else if (m > 11) {
      m = 0;
      y += 1;
    }
    setViewMonthIdx(m);
    setViewYear(y);
  };

  const handleSaveDefault = () => {
    saveReportTemplateConfig(storageKey, value);
    setSavedFlash(true);
    onSavedToast?.('บันทึกข้อมูลหน้าปก ผู้ลงนาม และหัว-ท้ายเป็นค่าเริ่มต้นเรียบร้อย!');
    window.setTimeout(() => setSavedFlash(false), 2000);
  };

  const datalistId = `krupock-teachers-${storageKey}`;

  return (
    <div className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-[11px]">
      {/* Compact Always-Visible Top Control Bar */}
      <div className="px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {/* Homeroom Teacher Quick Input */}
          <label className="inline-flex items-center gap-1 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-full px-2.5 py-1">
            <span className="font-black text-slate-500">ครูประจำชั้น:</span>
            <input
              list={teacherSuggestions.length > 0 ? datalistId : undefined}
              value={value.teacherName}
              onChange={(e) => onChange({ ...value, teacherName: e.target.value })}
              placeholder="ระบุชื่อครูประจำชั้น..."
              className="w-36 bg-transparent font-bold text-slate-800 dark:text-slate-100 outline-none"
            />
          </label>
          {teacherSuggestions.length > 0 && (
            <datalist id={datalistId}>
              {teacherSuggestions.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          )}

          {/* Director Quick Input */}
          <label className="inline-flex items-center gap-1 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-full px-2.5 py-1">
            <span className="font-black text-slate-500">ผอ.:</span>
            <input
              value={value.directorName}
              onChange={(e) => onChange({ ...value, directorName: e.target.value })}
              placeholder="ชื่อผู้อำนวยการ..."
              className="w-36 bg-transparent font-bold text-slate-800 dark:text-slate-100 outline-none"
            />
          </label>

          {/* Interactive Report Date Picker with Calendar Icon Dropdown */}
          <div ref={calWrapRef} className="relative inline-flex items-center">
            <button
              type="button"
              data-testid="report-date-calendar-btn"
              onClick={() => setCalendarOpen((v) => !v)}
              className={`px-3 py-1 rounded-full border font-black inline-flex items-center gap-1.5 cursor-pointer transition shadow-2xs ${
                calendarOpen
                  ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200'
                  : 'border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 hover:border-indigo-400'
              }`}
              title="คลิกเปิดปฏิทินเลือกวันที่ออกรายงาน หรือเลือกอัตโนมัติตามวันพิมพ์จริง"
            >
              <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span className="text-slate-500 font-bold">วันที่ออกรายงาน:</span>
              <span className="text-indigo-800 dark:text-indigo-200">{effectiveDateDisplay}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[9.5px] font-black ${
                  value.reportDateMode === 'auto'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {value.reportDateMode === 'auto' ? 'อัตโนมัติ' : 'กำหนดเอง'}
              </span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {calendarOpen && (
              <div
                data-testid="report-date-calendar-popover"
                className="absolute left-0 top-full mt-1.5 z-50 w-72 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-3 space-y-2.5"
              >
                {/* Auto Print Today Quick Action */}
                <button
                  type="button"
                  onClick={handleUseAutoToday}
                  className={`w-full px-3 py-1.5 rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                    value.reportDateMode === 'auto'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 border border-emerald-200'
                  }`}
                >
                  <CalendarCheck className="w-3.5 h-3.5" />
                  ใช้วันที่สั่งพิมพ์จริงวันนี้ (อัตโนมัติ)
                </button>

                {/* Thai Calendar Month Navigation */}
                <div className="flex items-center justify-between px-1">
                  <button
                    type="button"
                    onClick={() => handleShiftMonth(-1)}
                    className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <div className="font-black text-xs text-slate-900 dark:text-white">
                    {THAI_MONTH_FULL[viewMonthIdx]} พ.ศ. {viewYear + 543}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleShiftMonth(1)}
                    className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Day Grid */}
                <div className="grid grid-cols-7 gap-0.5 text-center">
                  {THAI_WEEKDAYS_SHORT.map((wd) => (
                    <div key={wd} className="text-[10px] font-black text-slate-400 py-1">
                      {wd}
                    </div>
                  ))}
                  {calendarCells.map((cell, idx) => {
                    if (!cell.day) return <div key={`e-${idx}`} />;
                    const isSelected = cell.iso === activeIso;
                    const isToday = cell.iso === todayIso;
                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        onClick={() => handleSelectCalendarDay(cell.iso)}
                        className={`h-7 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                          isSelected
                            ? 'bg-indigo-600 text-white font-black shadow-xs'
                            : isToday
                            ? 'bg-emerald-100 text-emerald-900 font-black ring-1 ring-emerald-400'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {cell.day}
                      </button>
                    );
                  })}
                </div>

                {/* Editable Thai Date Text Input */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 block">
                    แก้ไขข้อความวันที่แสดงบนรายงานเองได้:
                  </label>
                  <input
                    value={
                      value.reportDateMode === 'auto'
                        ? formatIsoToThaiOfficialDate(todayIso)
                        : value.customDateText
                    }
                    onChange={(e) =>
                      onChange({
                        ...value,
                        reportDateMode: 'custom',
                        customDateText: e.target.value,
                      })
                    }
                    placeholder="เช่น 11 ธันวาคม พ.ศ. 2569"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-[11px] font-bold"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {extraRightSlot}
          <button
            type="button"
            data-testid="toggle-report-template-settings-btn"
            onClick={() => setExpanded((v) => !v)}
            className={`px-3 py-1 rounded-full font-black inline-flex items-center gap-1.5 cursor-pointer transition border ${
              expanded
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                : 'bg-white dark:bg-slate-950 text-indigo-800 dark:text-indigo-200 border-indigo-200 dark:border-indigo-800 hover:bg-indigo-50'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{expanded ? 'ซ่อนตั้งค่าหน้าปก/หัว-ท้าย' : 'ตั้งค่าหน้าปก / หัว-ท้าย / ผู้ลงนาม'}</span>
          </button>
        </div>
      </div>

      {/* Expanded Full Editor for Cover, Header, Footer & Signatories */}
      {expanded && (
        <div
          data-testid="report-template-settings-drawer"
          className="px-4 pb-3 pt-2 border-t border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-950/70 space-y-2.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <label className="space-y-0.5">
              <span className="font-black text-slate-600 dark:text-slate-300">ชื่อโรงเรียน</span>
              <input
                value={value.schoolName}
                onChange={(e) => onChange({ ...value, schoolName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-bold"
              />
            </label>
            <label className="space-y-0.5">
              <span className="font-black text-slate-600 dark:text-slate-300">สังกัด / สพป.</span>
              <input
                value={value.affiliation}
                onChange={(e) => onChange({ ...value, affiliation: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-bold"
              />
            </label>
            <label className="space-y-0.5">
              <span className="font-black text-slate-600 dark:text-slate-300">ตำแหน่งครูประจำชั้น/ผู้รายงาน</span>
              <input
                value={value.teacherPosition}
                onChange={(e) => onChange({ ...value, teacherPosition: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-bold"
              />
            </label>
            <label className="space-y-0.5">
              <span className="font-black text-slate-600 dark:text-slate-300">ตำแหน่งผู้บริหาร/ผู้อำนวยการ</span>
              <input
                value={value.directorPosition}
                onChange={(e) => onChange({ ...value, directorPosition: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-bold"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {showCoverFields && (
              <>
                <label className="space-y-0.5">
                  <span className="font-black text-indigo-700 dark:text-indigo-300">
                    ชื่อหัวข้อหน้าปก (Cover Title)
                  </span>
                  <input
                    value={value.coverTitle}
                    onChange={(e) => onChange({ ...value, coverTitle: e.target.value })}
                    placeholder="เช่น สมุดบันทึกการดื่มนมโรงเรียน"
                    className="w-full rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-bold"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="font-black text-indigo-700 dark:text-indigo-300">
                    คำอธิบายหน้าปก (Cover Subtitle)
                  </span>
                  <input
                    value={value.coverSubtitle}
                    onChange={(e) => onChange({ ...value, coverSubtitle: e.target.value })}
                    placeholder="เช่น โครงการอาหารเสริม (นม) โรงเรียน สพฐ."
                    className="w-full rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-bold"
                  />
                </label>
              </>
            )}
            <label className="space-y-0.5">
              <span className="font-black text-emerald-700 dark:text-emerald-300">
                ข้อความหัวกระดาษ (Page Header)
              </span>
              <input
                value={value.headerText}
                onChange={(e) => onChange({ ...value, headerText: e.target.value })}
                placeholder="ปล่อยว่างเพื่อใช้ชื่อมาตรฐานเอกสาร"
                className="w-full rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-bold"
              />
            </label>
            <label className="space-y-0.5">
              <span className="font-black text-emerald-700 dark:text-emerald-300">
                ข้อความท้ายกระดาษ (Page Footer)
              </span>
              <input
                value={value.footerText}
                onChange={(e) => onChange({ ...value, footerText: e.target.value })}
                placeholder="เช่น ระบบงานธุรการชั้นเรียน KRUPOCK.COM"
                className="w-full rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-bold"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={value.showReportDate}
                  onChange={(e) => onChange({ ...value, showReportDate: e.target.checked })}
                />
                แสดงวันที่ออกรายงานบนเอกสาร
              </label>
              <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={value.showDirectorSign}
                  onChange={(e) => onChange({ ...value, showDirectorSign: e.target.checked })}
                />
                แสดงช่องลงนามผู้อำนวยการ
              </label>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleUseAutoToday}
                className="px-2.5 py-1 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> รีเซ็ตวันที่เป็นวันนี้
              </button>
              <button
                type="button"
                onClick={handleSaveDefault}
                className="px-3 py-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center gap-1 cursor-pointer shadow-xs"
              >
                {savedFlash ? <Check className="w-3 h-3" /> : <Save className="w-3 h-3" />}
                <span>{savedFlash ? 'บันทึกแล้ว!' : 'บันทึกเป็นค่าเริ่มต้น'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
