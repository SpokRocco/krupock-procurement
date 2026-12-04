import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, Copy, Printer, RefreshCw, ShieldCheck, Trophy } from 'lucide-react';

interface PublicSavingsArchive {
  id: string;
  share_token: string;
  report_code: string;
  report_kind: string;
  title_th: string;
  term_range_label: string;
  created_by: string;
  created_at: string;
  summary_snapshot: {
    schoolName: string;
    affiliation: string;
    scopeTitle: string;
    totalStudents: number;
    activeSavers: number;
    participationPct: number;
    totalDeposit: number;
    cumulativeTotal: number;
    avgPerStudent: number;
    isBalanced: boolean;
    missingAllCount: number;
    highSpikeCount: number;
    lowFreqCount: number;
    autoStrengths: string[];
    top3: Array<{
      full_name: string;
      grade_level: string;
      month_total: number;
      cumulative_total: number;
    }>;
    levelComparison: Array<{
      labelTh: string;
      student_count: number;
      month_total: number;
      cumulative_total: number;
      avg_per_student: number;
    }>;
    spiderAxes: Array<{
      axis: string;
      highGroup: number;
      averageAll: number;
      lowRiskGroup: number;
    }>;
  };
}

export function renderInlineSpiderSvg(
  axes: Array<{ axis: string; highGroup: number; averageAll: number; lowRiskGroup: number }>,
  size = 240
): string {
  const safeAxes =
    axes && axes.length >= 3
      ? axes
      : [
          { axis: 'ความสม่ำเสมอ', highGroup: 85, averageAll: 65, lowRiskGroup: 25 },
          { axis: 'ระดับยอดฝาก', highGroup: 90, averageAll: 55, lowRiskGroup: 18 },
          { axis: 'การมีส่วนร่วม', highGroup: 100, averageAll: 82, lowRiskGroup: 40 },
          { axis: 'ความเสถียร', highGroup: 78, averageAll: 72, lowRiskGroup: 45 },
          { axis: 'แนวโน้มเติบโต', highGroup: 82, averageAll: 60, lowRiskGroup: 30 },
          { axis: 'ปลอดปัญหาออดิท', highGroup: 80, averageAll: 70, lowRiskGroup: 20 },
        ];
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.33;
  const n = safeAxes.length;

  const pt = (i: number, pct: number) => {
    const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
    const dist = (Math.max(0, Math.min(100, pct)) / 100) * r;
    return `${(cx + dist * Math.cos(angle)).toFixed(1)},${(cy + dist * Math.sin(angle)).toFixed(1)}`;
  };

  const rings = [25, 50, 75, 100]
    .map(
      (lv) =>
        `<polygon points="${safeAxes.map((_, i) => pt(i, lv)).join(' ')}" fill="none" stroke="#cbd5e1" stroke-width="0.8"/>`
    )
    .join('');

  const spokes = safeAxes
    .map((_, i) => {
      const [x, y] = pt(i, 100).split(',');
      return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="#cbd5e1" stroke-width="0.8"/>`;
    })
    .join('');

  const labels = safeAxes
    .map((a, i) => {
      const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
      const lx = cx + (r + 18) * Math.cos(angle);
      const ly = cy + (r + 14) * Math.sin(angle);
      const anchor = Math.abs(Math.cos(angle)) < 0.2 ? 'middle' : Math.cos(angle) > 0 ? 'start' : 'end';
      return `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${anchor}" font-size="9" font-weight="700" fill="#1e293b">${a.axis}</text>`;
    })
    .join('');

  const highPoly = `<polygon points="${safeAxes.map((a, i) => pt(i, a.highGroup)).join(' ')}" fill="rgba(16,185,129,0.32)" stroke="#059669" stroke-width="2"/>`;
  const avgPoly = `<polygon points="${safeAxes.map((a, i) => pt(i, a.averageAll)).join(' ')}" fill="rgba(245,158,11,0.2)" stroke="#d97706" stroke-width="1.6"/>`;
  const lowPoly = `<polygon points="${safeAxes.map((a, i) => pt(i, a.lowRiskGroup)).join(' ')}" fill="rgba(244,63,94,0.24)" stroke="#e11d48" stroke-width="1.8"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">${rings}${spokes}${highPoly}${avgPoly}${lowPoly}${labels}</svg>`;
}

export const PublicSharedSavingsInfographicPage: React.FC<{ shareToken: string }> = ({ shareToken }) => {
  const [item, setItem] = useState<PublicSavingsArchive | null>(null);
  const [qrUrl, setQrUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch(`/api/school-savings/public-infographic/${encodeURIComponent(shareToken)}`)
      .then((r) => r.json())
      .then((d) => {
        if (!d.ok) setErr(d.error || 'ไม่พบรายงานอินโฟกราฟิก');
        else setItem(d.item);
      })
      .catch(() => setErr('ไม่สามารถเชื่อมต่อระบบได้'))
      .finally(() => setLoading(false));

    QRCode.toDataURL(window.location.href, { width: 140, margin: 1 })
      .then(setQrUrl)
      .catch(() => {});
  }, [shareToken]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <RefreshCw className="w-7 h-7 animate-spin text-emerald-400" />
      </div>
    );
  }
  if (err || !item) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6 text-center">
        <div className="max-w-sm rounded-3xl bg-slate-900 border border-slate-800 p-6 space-y-2">
          <div className="text-3xl">🐷</div>
          <h1 className="text-lg font-black">ไม่พบอินโฟกราฟิกการออมเงิน</h1>
          <p className="text-xs text-slate-400">{err}</p>
        </div>
      </div>
    );
  }

  const snap = item.summary_snapshot;
  const maxLvl = Math.max(1, ...(snap.levelComparison || []).map((l) => l.month_total));
  const pageUrl = window.location.href;

  return (
    <div className="min-h-screen bg-slate-200 py-5 px-3 print:bg-white print:p-0">
      {/* Action bar (hidden when printing) */}
      <div className="max-w-[794px] mx-auto mb-3 flex flex-wrap items-center justify-between gap-2 print:hidden text-xs">
        <span className="font-black text-slate-700">
          KRUPOCK.COM · รายงานอินโฟกราฟิกสาธารณะ ({item.report_code})
        </span>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(pageUrl);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
            className="px-3 py-1.5 rounded-full bg-slate-900 text-white font-black inline-flex items-center gap-1 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" /> {copied ? 'คัดลอกแล้ว!' : 'คัดลอกลิงก์'}
          </button>
          <a
            href={`https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(pageUrl)}`}
            target="_blank"
            rel="noreferrer"
            className="px-3 py-1.5 rounded-full bg-[#06C755] text-white font-black"
          >
            แชร์ LINE
          </a>
          <a
            href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(pageUrl)}`}
            target="_blank"
            rel="noreferrer"
            className="px-3 py-1.5 rounded-full bg-[#1877F2] text-white font-black"
          >
            Facebook
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-1.5 rounded-full bg-indigo-600 text-white font-black inline-flex items-center gap-1 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> พิมพ์ A4 แนวตั้ง
          </button>
        </div>
      </div>

      {/* A4 Portrait Infographic Card */}
      <div className="max-w-[794px] mx-auto bg-white rounded-[28px] print:rounded-none shadow-2xl print:shadow-none overflow-hidden border border-slate-200">
        <div className="bg-gradient-to-br from-emerald-600 via-teal-600 to-indigo-700 text-white p-7 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold opacity-90">
            <span>🏦 โครงการธนาคารโรงเรียน · {snap.schoolName}</span>
            <span className="font-mono bg-white/20 px-2.5 py-0.5 rounded-full">{item.report_code}</span>
          </div>
          <h1 className="text-2xl font-black leading-tight">{item.title_th}</h1>
          <p className="text-xs text-emerald-50">
            {snap.affiliation} · ขอบเขต: <b>{snap.scopeTitle}</b> · {item.term_range_label}
          </p>
        </div>

        <div className="p-6 space-y-5 text-xs">
          {/* KPI Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5">
              <div className="text-[11px] font-bold text-emerald-700">ยอดออมสะสมสุทธิ</div>
              <div className="text-2xl font-black text-emerald-800 mt-0.5">
                {snap.cumulativeTotal.toLocaleString('th-TH')} ฿
              </div>
            </div>
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5">
              <div className="text-[11px] font-bold text-amber-700">ยอดฝากประจำงวด</div>
              <div className="text-2xl font-black text-amber-800 mt-0.5">
                {snap.totalDeposit.toLocaleString('th-TH')} ฿
              </div>
            </div>
            <div className="rounded-2xl bg-indigo-50 border border-indigo-200 p-3.5">
              <div className="text-[11px] font-bold text-indigo-700">การมีส่วนร่วม</div>
              <div className="text-2xl font-black text-indigo-800 mt-0.5">{snap.participationPct}%</div>
              <div className="text-[10px] text-slate-500">
                {snap.activeSavers}/{snap.totalStudents} คน
              </div>
            </div>
            <div className="rounded-2xl bg-sky-50 border border-sky-200 p-3.5">
              <div className="text-[11px] font-bold text-sky-700">ออดิทกระทบยอด</div>
              <div className="text-lg font-black text-emerald-700 mt-1 flex items-center justify-center gap-1">
                <ShieldCheck className="w-5 h-5" /> {snap.isBalanced ? 'ลงตัว 100%' : 'รอตรวจ'}
              </div>
            </div>
          </div>

          {/* Spider Web + Top 3 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div className="rounded-2xl border border-slate-200 p-4 text-center space-y-1">
              <div className="font-black text-slate-800">Spider Web พฤติกรรมการออม 6 มิติ</div>
              <div
                className="flex justify-center"
                dangerouslySetInnerHTML={{ __html: renderInlineSpiderSvg(snap.spiderAxes, 240) }}
              />
              <div className="flex justify-center gap-3 text-[10px] font-bold">
                <span className="text-emerald-700">● กลุ่มฝากเยอะ</span>
                <span className="text-amber-600">● ค่าเฉลี่ย</span>
                <span className="text-rose-600">● กลุ่มฝากน้อย/เสี่ยง</span>
              </div>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 space-y-2.5">
              <div className="font-black text-amber-900 flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-amber-500" /> 3 อันดับนักออมดีเด่นประจำงวด
              </div>
              {(snap.top3 || []).map((t, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between bg-white rounded-xl border border-amber-200 px-3 py-2.5 shadow-2xs"
                >
                  <div>
                    <div className="font-black text-slate-900">
                      {i === 0 ? '🥇' : i === 1 ? '🥈' : '🥉'} {t.full_name}
                    </div>
                    <div className="text-[10.5px] text-slate-500">ชั้น {t.grade_level}</div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="font-black text-emerald-700">{t.month_total.toLocaleString('th-TH')} ฿</div>
                    <div className="text-[10px] text-slate-400">
                      สะสม {t.cumulative_total.toLocaleString('th-TH')} ฿
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Level-Group Comparison Bars */}
          {(snap.levelComparison || []).length > 0 && (
            <div className="rounded-2xl border border-slate-200 p-4 space-y-2.5">
              <div className="font-black text-slate-800">เปรียบเทียบยอดเงินออมแยกตามระดับช่วงชั้น</div>
              {snap.levelComparison.map((l, i) => (
                <div key={i} className="space-y-1">
                  <div className="flex justify-between text-[11px] font-bold">
                    <span>
                      {l.labelTh} ({l.student_count} คน · เฉลี่ย {l.avg_per_student} ฿/คน)
                    </span>
                    <span className="font-mono text-emerald-700">
                      {l.month_total.toLocaleString('th-TH')} ฿ (สะสม {l.cumulative_total.toLocaleString('th-TH')} ฿)
                    </span>
                  </div>
                  <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-indigo-500"
                      style={{ width: `${Math.max(8, Math.round((l.month_total / maxLvl) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Auto Strengths + Footer QR */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-200">
            <div className="flex-1 min-w-[260px] space-y-1">
              <div className="font-black text-emerald-800">ข้อค้นพบและจุดเด่นจากระบบออดิท</div>
              {(snap.autoStrengths || []).map((st, i) => (
                <div key={i} className="flex items-start gap-1.5 text-[11px] text-slate-700">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{st}</span>
                </div>
              ))}
              <div className="text-[10px] text-slate-400 pt-1">
                จัดทำโดย {item.created_by} · {new Date(item.created_at).toLocaleDateString('th-TH')} · KRUPOCK.COM
              </div>
            </div>
            {qrUrl && (
              <div className="text-center shrink-0">
                <img src={qrUrl} alt="QR" className="w-24 h-24 rounded-xl border border-slate-200 p-1" />
                <div className="text-[9.5px] font-bold text-slate-500 mt-0.5">สแกนดูรายงานออนไลน์</div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
