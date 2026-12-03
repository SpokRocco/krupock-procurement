import React, { useState } from 'react';
import { BRAND_CREATOR_INFO } from '@obec/shared';
import {
  BookOpen,
  Briefcase,
  CheckSquare,
  GraduationCap,
  Lightbulb,
  Printer,
  QrCode,
  ScanLine,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';

interface FloatingInputProps {
  label: string;
  value: string;
  onChange: (val: string) => void;
  type?: string;
  placeholder?: string;
  accentClass?: string;
}

/**
 * ช่องกรอกข้อมูลสไตล์ป้ายลอยบนเส้นขอบ (Swiggy-inspired Outlined Floating Field)
 */
export const FloatingOutlinedInput: React.FC<FloatingInputProps> = ({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  accentClass = 'border-amber-500/80 dark:border-amber-400',
}) => (
  <div className="relative pt-2">
    <span className="absolute top-0 left-3 px-1.5 bg-white dark:bg-slate-900 text-[11px] font-extrabold text-amber-700 dark:text-amber-300 z-10 rounded">
      {label}
    </span>
    <div
      className={`flex items-center rounded-2xl border-2 bg-white dark:bg-slate-950 px-3.5 py-2.5 transition focus-within:ring-2 focus-within:ring-amber-400/40 ${accentClass}`}
    >
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full bg-transparent text-sm font-semibold text-slate-900 dark:text-white focus:outline-none"
      />
      {value && type !== 'password' && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="ml-2 w-5 h-5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-500 flex items-center justify-center hover:bg-slate-300 cursor-pointer shrink-0"
          aria-label={`ล้าง${label}`}
        >
          <X className="w-3 h-3" />
        </button>
      )}
    </div>
  </div>
);

interface QuickCreatePopupProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (route: string) => void;
}

/**
 * ป๊อปอัพสีสันสดใสสำหรับกดสร้างงานด่วน (+ สร้างด่วน) ของครูโรงเรียนขยายโอกาส (ป.1–ม.3)
 */
export const QuickCreatePopupModal: React.FC<QuickCreatePopupProps> = ({
  open,
  onClose,
  onNavigate,
}) => {
  if (!open) return null;

  const topTiles = [
    {
      title: 'สแกนสมุดเลข (ส่วน 1)',
      badge: 'AI OCR',
      icon: BookOpen,
      route: '/procurement/requests',
      bg: 'from-amber-500 to-orange-500',
      chipBg: 'bg-amber-100 text-amber-900',
    },
    {
      title: 'สแกนใบส่งของ (ส่วน 2)',
      badge: '2 หน้าเป๊ะ',
      icon: ScanLine,
      route: '/procurement/requests',
      bg: 'from-violet-600 to-indigo-600',
      chipBg: 'bg-violet-100 text-violet-900',
    },
    {
      title: 'ใบสั่งซื้อ สพฐ. (ส่วน 3)',
      badge: 'Doc / PDF',
      icon: Wand2,
      route: '/procurement/requests',
      bg: 'from-emerald-500 to-teal-600',
      chipBg: 'bg-emerald-100 text-emerald-900',
    },
  ];

  const classroomAndAdminTiles = [
    {
      title: 'เช็กชื่อนักเรียน ป.1–ม.3',
      desc: 'บันทึกเข้าเรียน & ประเมิน ปพ.5',
      badge: 'ธุรการชั้นเรียน',
      icon: CheckSquare,
      route: '/classroom/attendance',
      accent: 'border-indigo-200 bg-indigo-50/80 dark:border-indigo-900 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-200',
    },
    {
      title: 'นวัตกรรม "น้องลิ้นจี่" & STEM',
      desc: 'เพิ่มโครงงาน PDCA และ Showcase',
      badge: 'นวัตกรรม',
      icon: Lightbulb,
      route: '/innovation/projects',
      accent: 'border-violet-200 bg-violet-50/80 dark:border-violet-900 dark:bg-violet-950/50 text-violet-700 dark:text-violet-200',
    },
    {
      title: 'ตรวจนับครุภัณฑ์ หค. (QR)',
      desc: 'สแกนสติกเกอร์ครุภัณฑ์และยืม-คืน',
      badge: 'ครุภัณฑ์',
      icon: QrCode,
      route: '/procurement/assets',
      accent: 'border-amber-200 bg-amber-50/80 dark:border-amber-900 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200',
    },
    {
      title: 'งานอื่นๆ & โครงการ Sony TFP',
      desc: 'ติดตาม Kanban และมาตรฐาน 3 ด้าน',
      badge: 'บริหารทั่วไป',
      icon: Briefcase,
      route: '/general/projects',
      accent: 'border-emerald-200 bg-emerald-50/80 dark:border-emerald-900 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl bg-white dark:bg-slate-900 rounded-t-[30px] sm:rounded-[28px] shadow-2xl overflow-hidden animate-popup-spring border border-slate-200/80 dark:border-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Colorful Hero Ribbon */}
        <div className="bg-gradient-to-r from-[#FF5200] via-amber-500 to-violet-600 p-5 text-white relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-extrabold mb-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            เมนูลัดครูขยายโอกาส (ป.1–ป.6 · ม.1–ม.3)
          </div>
          <h3 className="text-lg sm:text-xl font-extrabold">
            เลือกงานที่ต้องการสร้างหรือสแกนด่วน
          </h3>
          <p className="text-xs text-white/90">
            เข้าถึงงานพัสดุ e-GP 3 ส่วน, ปพ.5, นวัตกรรมน้องลิ้นจี่ และเอกสาร สพฐ. A4 ได้ในคลิกเดียว
          </p>
        </div>

        {/* Sheet Body */}
        <div className="p-5 space-y-4">
          {/* 3-Square Swiggy Style Top Row */}
          <div className="grid grid-cols-3 gap-2.5">
            {topTiles.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.title}
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate(t.route);
                  }}
                  className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 p-3 text-left hover:scale-[1.02] hover:border-amber-400 transition cursor-pointer flex flex-col justify-between gap-2"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className={`w-9 h-9 rounded-xl bg-gradient-to-br ${t.bg} text-white flex items-center justify-center shadow-xs`}>
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${t.chipBg}`}>
                      {t.badge}
                    </span>
                  </div>
                  <div className="text-xs font-extrabold leading-snug">{t.title}</div>
                </button>
              );
            })}
          </div>

          {/* 4 Colorful Extended School Shortcut Pills */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {classroomAndAdminTiles.map((tile) => {
              const Icon = tile.icon;
              return (
                <button
                  key={tile.title}
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate(tile.route);
                  }}
                  className={`rounded-2xl border p-3 text-left hover:brightness-95 transition cursor-pointer flex items-center gap-3 ${tile.accent}`}
                >
                  <span className="w-9 h-9 rounded-xl bg-white/80 dark:bg-slate-900 flex items-center justify-center shrink-0 shadow-2xs">
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold truncate">{tile.title}</div>
                    <div className="text-[11px] opacity-85 truncate">{tile.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigate('/reports');
            }}
            className="w-full py-3 rounded-2xl bg-slate-900 hover:bg-indigo-600 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition"
          >
            <Printer className="w-4 h-4" /> เปิดศูนย์ออกรายงานทางราชการ สพฐ. (PDF A4 / Excel)
          </button>
        </div>
      </div>
    </div>
  );
};

interface TeacherWelcomePopupProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (route: string) => void;
}

/**
 * ป๊อปอัพแนะนำการใช้งานสดใสเหมาะกับครูระดับประถมและมัธยมศึกษาตอนต้น (โรงเรียนขยายโอกาส)
 */
export const TeacherWelcomePopupModal: React.FC<TeacherWelcomePopupProps> = ({
  open,
  onClose,
  onNavigate,
}) => {
  const [schoolBand, setSchoolBand] = useState<'ALL' | 'PRIMARY' | 'JUNIOR_HIGH'>('ALL');
  if (!open) return null;

  const bandCards =
    schoolBand === 'PRIMARY'
      ? [
          {
            title: 'เช็กชื่อ & ปพ.5 ระดับประถม (ป.1–ป.6)',
            sub: 'ติดตามเยี่ยมบ้าน, น้ำหนัก-ส่วนสูง และการอ่านเขียนนักเรียน',
            route: '/classroom/attendance',
            pill: 'ป.1–ป.6',
            color: 'bg-indigo-100 text-indigo-800 border-indigo-200',
          },
          {
            title: 'เบิกสื่อการเรียน & วัสดุห้องเรียน',
            sub: 'สแกนบิลร้านค้าลงตาราง TH Sarabun เลขไทยอัตโนมัติ',
            route: '/procurement/requests',
            pill: 'งบเรียนฟรี 15 ปี',
            color: 'bg-amber-100 text-amber-900 border-amber-200',
          },
        ]
      : schoolBand === 'JUNIOR_HIGH'
      ? [
          {
            title: 'โครงงานอาชีพ & วิทยาการคำนวณ (ม.1–ม.3)',
            sub: 'บันทึก PDCA นวัตกรรม "น้องลิ้นจี่" และ Showcase นักเรียนโต',
            route: '/innovation/projects',
            pill: 'ม.1–ม.3 ขยายโอกาส',
            color: 'bg-violet-100 text-violet-800 border-violet-200',
          },
          {
            title: 'จัดซื้อวัสดุฝึกวิชาชีพ & ระบบ e-GP',
            sub: 'ออกใบสั่งซื้อ สพฐ. คงรูปแบบเดิม 100% + รายงานเลขคุม',
            route: '/procurement/requests',
            pill: 'e-GP 2570',
            color: 'bg-emerald-100 text-emerald-800 border-emerald-200',
          },
        ]
      : [
          {
            title: 'ประถม ป.1–ป.6 · เช็กชื่อ เยี่ยมบ้าน ปพ.5',
            sub: 'ครบเครื่องครูประจำชั้นและรายงานตัวชี้วัด',
            route: '/classroom/attendance',
            pill: 'ประถมศึกษา',
            color: 'bg-indigo-100 text-indigo-800 border-indigo-200',
          },
          {
            title: 'มัธยม ม.1–ม.3 · นวัตกรรม & ศิลปหัตถกรรม',
            sub: 'คลังโครงงาน STEM/AI น้องลิ้นจี่ และงานโครงการ Sony TFP',
            route: '/innovation/projects',
            pill: 'มัธยมขยายโอกาส',
            color: 'bg-violet-100 text-violet-800 border-violet-200',
          },
          {
            title: 'งานพัสดุ e-GP ครบ 3 ส่วน (ป.1–ม.3)',
            sub: 'AI สแกนสมุดเลข / ใบส่งของแบ่ง 2 หน้า / ใบสั่งซื้อ สพฐ.',
            route: '/procurement/requests',
            pill: 'พัสดุ 2570',
            color: 'bg-amber-100 text-amber-900 border-amber-200',
          },
          {
            title: 'พิมพ์รายงาน สพฐ. A4 & ครุภัณฑ์ QR',
            sub: 'ส่งออก .DOCX ฟอนต์ TH Sarabun เลขไทย และตรวจนับ หค.',
            route: '/reports',
            pill: 'สพฐ. มาตรฐาน',
            color: 'bg-emerald-100 text-emerald-800 border-emerald-200',
          },
        ];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-[30px] overflow-hidden bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 animate-popup-spring"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Festive Royal Purple + Orange Header (Swiggy Celebration Banner Style) */}
        <div className="bg-gradient-to-br from-[#3B0764] via-indigo-700 to-[#FF5200] p-6 text-white relative overflow-hidden">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2 mb-2">
            <span className="px-2.5 py-0.5 rounded-full bg-amber-300 text-slate-950 text-[11px] font-black">
              KRUPOCK.COM · โรงเรียนขยายโอกาส
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-bold">
              ป.1–ป.6 &amp; ม.1–ม.3
            </span>
          </div>
          <h3 className="text-xl font-extrabold leading-snug">
            ยินดีต้อนรับคุณครู{BRAND_CREATOR_INFO.schoolName}
          </h3>
          <p className="text-xs text-white/90 mt-1">
            เลือกช่วงชั้นหรือกลุ่มงานที่ต้องการ เพื่อเปิดเครื่องมือช่วยสอน-งานพัสดุ สพฐ. ได้ทันทีครับ
          </p>

          {/* School Level Switcher Pills */}
          <div className="mt-4 flex flex-wrap gap-1.5">
            {[
              { id: 'ALL' as const, label: 'ทุกช่วงชั้น (ป.1–ม.3)' },
              { id: 'PRIMARY' as const, label: 'ประถมศึกษา (ป.1–ป.6)' },
              { id: 'JUNIOR_HIGH' as const, label: 'มัธยมขยายโอกาส (ม.1–ม.3)' },
            ].map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setSchoolBand(b.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-extrabold transition cursor-pointer ${
                  schoolBand === b.id
                    ? 'bg-white text-slate-950 shadow-sm'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>

        {/* Popup Content Cards */}
        <div className="p-5 space-y-2.5">
          {bandCards.map((c) => (
            <button
              key={c.title}
              type="button"
              onClick={() => {
                onClose();
                onNavigate(c.route);
              }}
              className="w-full text-left rounded-2xl border border-slate-200/80 dark:border-slate-800 hover:border-amber-400 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 flex items-center justify-between gap-3 transition cursor-pointer group"
            >
              <div className="space-y-0.5">
                <span className={`inline-block px-2 py-0.5 rounded-lg border text-[10px] font-extrabold ${c.color}`}>
                  {c.pill}
                </span>
                <div className="text-sm font-extrabold group-hover:text-amber-600 transition">{c.title}</div>
                <div className="text-xs text-slate-500">{c.sub}</div>
              </div>
              <span className="w-8 h-8 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                <GraduationCap className="w-4 h-4 text-indigo-600" />
              </span>
            </button>
          ))}

          <div className="pt-2 flex justify-between items-center text-[11px] text-slate-500">
            <span>จัดการโดย {BRAND_CREATOR_INFO.creatorName}</span>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF5200] to-amber-500 text-white font-extrabold text-xs cursor-pointer shadow-xs"
            >
              เริ่มใช้งานทันที
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
