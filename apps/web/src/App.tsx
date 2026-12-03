import { PILLAR_METADATA, PillarCode } from '@obec/shared';

const PILLARS: PillarCode[] = [
  'CLASSROOM_ADMIN',
  'INNOVATION',
  'PROCUREMENT',
  'GENERAL_DUTIES',
];

export function App() {
  return (
    <div className="min-h-screen p-6 max-w-5xl mx-auto space-y-6">
      <div className="rounded-3xl bg-white border border-[#ECE8F2] p-6 shadow-sm">
        <span className="inline-block px-3 py-1 rounded-full bg-[#FFA8CD] text-[#0B051D] text-xs font-extrabold">
          Phase 1 Foundation Ready
        </span>
        <h1 className="text-2xl font-extrabold mt-3">
          Smart Teacher &amp; School Innovation Platform — โรงเรียนบ้านหาดเค็ด
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          รวม 4 เสาหลักงานที่รับผิดชอบ (ไม่รวมเว็บไซต์โรงเรียนและระบบหอพัก)
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {PILLARS.map((code) => {
          const meta = PILLAR_METADATA[code];
          return (
            <div key={code} className="rounded-3xl bg-white border border-[#ECE8F2] p-5 shadow-xs">
              <div className="text-xs font-bold text-slate-500">{meta.code}</div>
              <div className="text-lg font-extrabold mt-1">{meta.titleTh}</div>
              <div className="text-xs text-slate-600 mt-1">{meta.subtitleTh}</div>
              <div className="mt-3 text-[11px] font-semibold px-3 py-1 rounded-full bg-[#F5F3F8] inline-block">
                {meta.integratedLegacyNote}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
