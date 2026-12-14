import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Heart,
  Plus,
  Rocket,
  Sparkles,
  ThumbsUp,
  Users,
} from 'lucide-react';
import {
  SAR_STANDARD_LABELS,
  SOAR_DIM_META,
  SOAR_STAKEHOLDER_META,
  type SarStandardKey,
  type SoarAnalysisDto,
  type SoarDimensionKey,
  type SoarLiveSnapshotDto,
  type SoarStakeholderKey,
} from '../components/innovation/soarReportHtmlBuilders';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

export const PublicSoarParticipatePage: React.FC<{ shareToken: string }> = ({ shareToken }) => {
  const qc = useQueryClient();
  const [dimension, setDimension] = useState<SoarDimensionKey>('A');
  const [stakeholder, setStakeholder] = useState<Exclude<SoarStakeholderKey, 'SYSTEM_DATA'>>('PARENT');
  const [sarStandard, setSarStandard] = useState<SarStandardKey>('STD_1');
  const [authorName, setAuthorName] = useState('');
  const [title, setTitle] = useState('');
  const [detail, setDetail] = useState('');
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['public-soar', shareToken],
    queryFn: async () => {
      const res = await fetch(`${API_BASE}/soar/public/${encodeURIComponent(shareToken)}`);
      const json = (await res.json()) as {
        ok: boolean;
        error?: string;
        item: SoarAnalysisDto;
        liveSnapshot: SoarLiveSnapshotDto;
        notebookLmSourceUrl: string;
      };
      if (!res.ok || !json.ok) throw new Error(json.error || 'ไม่พบกระดาน SOAR ที่ระบุ');
      return json;
    },
  });

  const submitMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(
        `${API_BASE}/soar/public/${encodeURIComponent(shareToken)}/participate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            dimension,
            stakeholder,
            sar_standard: sarStandard,
            author_name: authorName.trim() || SOAR_STAKEHOLDER_META[stakeholder].label,
            title: title.trim(),
            detail: detail.trim() || title.trim(),
          }),
        }
      );
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) throw new Error(json.error || 'ส่งความคิดเห็นไม่สำเร็จ');
      return json;
    },
    onSuccess: () => {
      setTitle('');
      setDetail('');
      setSubmittedMsg('ขอบคุณที่ร่วมส่งพลังเชิงบวกและวาดฝันอนาคตให้โรงเรียนของเรา! ข้อมูลถูกบันทึกลงระบบเรียบร้อยแล้ว');
      void qc.invalidateQueries({ queryKey: ['public-soar', shareToken] });
    },
  });

  const voteMutation = useMutation({
    mutationFn: async (itemId: string) => {
      const res = await fetch(
        `${API_BASE}/soar/public/${encodeURIComponent(shareToken)}/vote/${encodeURIComponent(itemId)}`,
        { method: 'POST' }
      );
      if (!res.ok) throw new Error('โหวตไม่สำเร็จ');
      return res.json();
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['public-soar', shareToken] });
    },
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-emerald-50 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-indigo-600 animate-pulse" />
          <div className="text-sm font-bold text-slate-600">กำลังโหลดกระดานวาดฝันเชิงบวก SOAR…</div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-white border border-slate-200 p-8 text-center shadow-lg space-y-3">
          <Rocket className="w-10 h-10 mx-auto text-indigo-500" />
          <h1 className="text-lg font-black text-slate-900">ไม่พบกระดาน SOAR Analysis</h1>
          <p className="text-xs text-slate-500">
            {error instanceof Error ? error.message : 'ลิงก์อาจหมดอายุหรือปิดรับความคิดเห็นชั่วคราว'}
          </p>
        </div>
      </div>
    );
  }

  const { item: soar, liveSnapshot, notebookLmSourceUrl } = data;
  const items = Array.isArray(soar.items_json) ? soar.items_json : [];

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50/70 via-white to-emerald-50/70 pb-14">
      {/* Hero Header */}
      <div className="bg-gradient-to-r from-indigo-700 via-violet-600 to-emerald-600 text-white px-4 py-8 shadow-lg">
        <div className="max-w-5xl mx-auto space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="px-3 py-1 rounded-full bg-white/20 backdrop-blur text-xs font-extrabold inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              กระดานพลังเชิงบวกแบบมีส่วนร่วม 4 ฝ่าย · ภาคเรียนที่ {soar.semester}/{soar.academic_year}
            </span>
            <a
              href={notebookLmSourceUrl}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <BookOpen className="w-3.5 h-3.5" />
              NotebookLM Source View
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <h1 className="text-2xl sm:text-3xl font-black leading-tight">{soar.school_name}</h1>
              <p className="text-sm sm:text-base font-bold text-white/95">{soar.title_th}</p>
              <p className="text-xs sm:text-sm text-white/90 max-w-2xl leading-relaxed">
                “{soar.vision_statement}”
              </p>
            </div>
            <div className="rounded-2xl bg-white/15 backdrop-blur border border-white/30 px-5 py-3 text-center shrink-0">
              <div className="text-[11px] font-bold opacity-90">ดัชนีพลังเชิงบวก</div>
              <div className="text-3xl font-black">{liveSnapshot.vitalityIndex}/100</div>
              <div className="text-[11px] font-bold">{liveSnapshot.sarReadiness.overallGradeTh}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 -mt-5 space-y-6">
        {/* Participatory Submission Form */}
        {soar.public_participation_enabled && (
          <section className="rounded-3xl bg-white border border-indigo-100 shadow-xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-600 to-pink-500 text-white flex items-center justify-center shadow">
                <Heart className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-black text-slate-900">
                  ร่วมวาดฝันและส่งพลังเชิงบวกพัฒนาโรงเรียนของเรา (4 ฝ่าย)
                </h2>
                <p className="text-xs text-slate-500">
                  ครู · ผู้ปกครอง · ชุมชน · นักเรียน ร่วมเสนอจุดแข็ง โอกาส ความมุ่งฝัน หรือผลลัพธ์ที่อยากเห็นได้ทันที
                </p>
              </div>
            </div>

            {submittedMsg && (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-bold text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>{submittedMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1">
                  1. ท่านอยู่ในบทบาทใด
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['TEACHER', 'PARENT', 'COMMUNITY', 'STUDENT'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStakeholder(st)}
                      className={`px-2.5 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                        stakeholder === st
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-indigo-50'
                      }`}
                    >
                      {SOAR_STAKEHOLDER_META[st].shortLabel}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1">
                  2. เลือกมิติ SOAR ที่ต้องการเสนอ
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['S', 'O', 'A', 'R'] as SoarDimensionKey[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDimension(d)}
                      className={`px-2.5 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                        dimension === d
                          ? 'text-white shadow-sm'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                      style={
                        dimension === d
                          ? { backgroundColor: SOAR_DIM_META[d].accent, borderColor: SOAR_DIM_META[d].accent }
                          : undefined
                      }
                    >
                      {d}: {SOAR_DIM_META[d].en}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1">
                  3. ชื่อผู้เสนอ (หรือระบุกลุ่ม) & มาตรฐาน SAR
                </label>
                <input
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  placeholder="เช่น ผู้ปกครอง ป.4 / กรรมการสถานศึกษา"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium mb-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <select
                  value={sarStandard}
                  onChange={(e) => setSarStandard(e.target.value as SarStandardKey)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700"
                >
                  {(Object.keys(SAR_STANDARD_LABELS) as SarStandardKey[]).map((k) => (
                    <option key={k} value={k}>
                      {SAR_STANDARD_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1">
                  หัวข้อพลังเชิงบวก / ภาพฝันที่อยากให้เกิด *
                </label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={`เช่น ${
                    dimension === 'A'
                      ? 'อยากเห็นลานดนตรีและชมรมหุ่นยนต์สำหรับนักเรียนทุกชั้น'
                      : dimension === 'S'
                      ? 'ครูดูแลเอาใจใส่นักเรียนเหมือนคนในครอบครัว'
                      : dimension === 'O'
                      ? 'ชุมชนมีปราชญ์ชาวบ้านพร้อมช่วยสอนทักษะอาชีพ'
                      : 'นักเรียนอ่านคล่อง คิดเลขเก่ง มีความสุขมาโรงเรียนทุกวัน'
                  }`}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1">
                  รายละเอียดเพิ่มเติม (ไม่บังคับ)
                </label>
                <input
                  value={detail}
                  onChange={(e) => setDetail(e.target.value)}
                  placeholder="อธิบายแนวคิดหรือสิ่งที่อยากให้โรงเรียนพัฒนาต่อยอด..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="text-[11px] text-slate-500 inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-indigo-500" />
                ขณะนี้มีข้อเสนอเชิงบวกร่วมกันแล้ว <strong>{items.length}</strong> ประเด็น
              </div>
              <button
                type="button"
                disabled={!title.trim() || submitMutation.isPending}
                onClick={() => submitMutation.mutate()}
                className="px-5 py-2.5 rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-emerald-600 text-white font-black text-xs inline-flex items-center gap-2 shadow-md hover:brightness-105 disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {submitMutation.isPending ? 'กำลังบันทึกพลังเชิงบวก…' : 'ส่งความมุ่งฝันเข้ากระดาน SOAR'}
              </button>
            </div>
          </section>
        )}

        {/* 4-Quadrant Live Public SOAR Board */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(['S', 'O', 'A', 'R'] as SoarDimensionKey[]).map((dim) => {
            const meta = SOAR_DIM_META[dim];
            const list = items
              .filter((i) => i.dimension === dim)
              .sort((a, b) => b.votes - a.votes);
            return (
              <div
                key={dim}
                className="rounded-3xl bg-white border-2 overflow-hidden shadow-sm"
                style={{ borderColor: meta.border }}
              >
                <div
                  className="px-4 py-3 text-white flex items-center justify-between"
                  style={{ backgroundColor: meta.accent }}
                >
                  <div>
                    <div className="text-sm font-black">
                      {meta.code} — {meta.th} ({meta.en})
                    </div>
                    <div className="text-[11px] opacity-90">{meta.tagline}</div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-xs font-black">
                    {list.length}
                  </span>
                </div>
                <div className="p-3.5 space-y-2.5 max-h-[420px] overflow-y-auto">
                  {list.map((it) => (
                    <div
                      key={it.id}
                      className="rounded-2xl p-3 border border-slate-100 space-y-1.5"
                      style={{ backgroundColor: meta.softBg }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs font-black text-slate-900 leading-snug">
                          {it.title}
                        </div>
                        <button
                          type="button"
                          onClick={() => voteMutation.mutate(it.id)}
                          className="px-2.5 py-1 rounded-full bg-white border border-slate-200 hover:border-indigo-400 text-[11px] font-black inline-flex items-center gap-1 shrink-0 cursor-pointer"
                          style={{ color: meta.accent }}
                        >
                          <ThumbsUp className="w-3 h-3" /> +{it.votes}
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-relaxed">{it.detail}</p>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                        <span
                          className="px-2 py-0.5 rounded-full"
                          style={{
                            backgroundColor: SOAR_STAKEHOLDER_META[it.stakeholder].bg,
                            color: SOAR_STAKEHOLDER_META[it.stakeholder].color,
                          }}
                        >
                          {SOAR_STAKEHOLDER_META[it.stakeholder].shortLabel} · {it.author_name}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-white text-slate-600 border border-slate-200">
                          {SAR_STANDARD_LABELS[it.sar_standard]}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
