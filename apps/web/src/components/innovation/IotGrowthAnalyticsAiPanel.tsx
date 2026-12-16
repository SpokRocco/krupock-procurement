import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Brain,
  Calendar,
  CheckCircle2,
  Database,
  Droplets,
  Loader2,
  RefreshCw,
  Save,
  Sparkles,
  Sprout,
  Sun,
  Thermometer,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../../lib/apiClient';

export interface CropPresetDto {
  key: string;
  nameTh: string;
  emoji: string;
  harvestDays: number;
  optimalMoistureMin: number;
  optimalMoistureMax: number;
  optimalTempMin: number;
  optimalTempMax: number;
  optimalLightMin: number;
  optimalLightMax: number;
  weeklyStages: Array<{ week: number; titleTh: string; careTipTh: string }>;
}

export interface CropProfileDto {
  cropPresetKey: string;
  cropName: string;
  plantedDate: string;
  harvestDays: number;
  optimalMoistureMin: number;
  optimalMoistureMax: number;
  optimalTempMin: number;
  optimalTempMax: number;
  optimalLightMin: number;
  optimalLightMax: number;
  plotAreaSqm: number;
  notes?: string;
}

export interface AiGrowthAdviceDto {
  generatedAt: string;
  engine: 'GEMINI_AI' | 'SMART_AGRONOMY_FALLBACK';
  modelUsed: string;
  healthScore: number;
  healthGrade: 'ดีเยี่ยม' | 'ดี' | 'ควรเฝ้าระวัง' | 'เร่งแก้ไข';
  summaryTh: string;
  dryingPatternTh: string;
  growthStageAdviceTh: string;
  recommendedAutoMin: number;
  recommendedAutoMax: number;
  actionChecklist: string[];
}

interface HistoryResponseDto {
  ok: boolean;
  days: number;
  supabaseRowsCount: number;
  cropStage: {
    ageDays: number;
    currentWeek: number;
    totalWeeks: number;
    progressPct: number;
    daysRemaining: number;
    expectedHarvestDate: string;
    stageTitleTh: string;
    stageCareTipTh: string;
    moistureInRange: boolean;
    tempInRange: boolean;
    lightInRange: boolean;
  };
  analytics: {
    daysWindow: number;
    totalSamples: number;
    avgMoisture7d: number;
    avgAfternoonMoisture7d: number;
    avgMorningMoisture7d: number;
    afternoonDropPct: number;
    avgTemp7d: number;
    peakTemp7d: number;
    avgLight7d: number;
    totalWaterings7d: number;
    fastDryingDetected: boolean;
    fastDryingSummaryTh: string;
    dailySeries: Array<{
      dateKey: string;
      dayLabel: string;
      avgMoisture: number;
      minMoisture: number;
      maxMoisture: number;
      afternoonMoisture: number;
      avgTemp: number;
      maxTemp: number;
      avgLight: number;
      wateringCount: number;
      dryFastFlag: boolean;
    }>;
  };
  recentDbRows: Array<{
    id: string;
    recordedAt: string;
    timeLabel: string;
    soilMoisture: number;
    temperatureC: number;
    lightLux: number;
    valveStatus: 'ON' | 'OFF';
    source?: string;
  }>;
}

interface Props {
  projectId: string;
  deviceKey: string;
  cropProfile?: CropProfileDto;
  cropPresets: CropPresetDto[];
  lastAiAdvice?: AiGrowthAdviceDto | null;
  dbLogIntervalMin: number;
  latestTelemetry: {
    soilMoisture: number;
    temperatureC: number;
    lightLux: number;
  };
  onSaveCropProfile: (profile: CropProfileDto, applyAutoRule?: boolean) => void;
  onApplyAiThresholds: (minVal: number, maxVal: number) => void;
  onToast: (msg: string) => void;
}

export const IotGrowthAnalyticsAiPanel: React.FC<Props> = ({
  projectId,
  deviceKey,
  cropProfile,
  cropPresets,
  lastAiAdvice,
  dbLogIntervalMin,
  latestTelemetry,
  onSaveCropProfile,
  onApplyAiThresholds,
  onToast,
}) => {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<CropProfileDto>(() => ({
    cropPresetKey: cropProfile?.cropPresetKey || 'morning_glory',
    cropName: cropProfile?.cropName || 'ผักบุ้งจีนอินทรีย์',
    plantedDate: cropProfile?.plantedDate || new Date(Date.now() - 10 * 86400_000).toISOString().slice(0, 10),
    harvestDays: cropProfile?.harvestDays || 25,
    optimalMoistureMin: cropProfile?.optimalMoistureMin || 55,
    optimalMoistureMax: cropProfile?.optimalMoistureMax || 78,
    optimalTempMin: cropProfile?.optimalTempMin || 25,
    optimalTempMax: cropProfile?.optimalTempMax || 33,
    optimalLightMin: cropProfile?.optimalLightMin || 550,
    optimalLightMax: cropProfile?.optimalLightMax || 950,
    plotAreaSqm: cropProfile?.plotAreaSqm || 4.5,
  }));
  const [aiResult, setAiResult] = useState<AiGrowthAdviceDto | null>(lastAiAdvice || null);

  useEffect(() => {
    if (cropProfile) setDraft(cropProfile);
  }, [projectId, cropProfile?.cropPresetKey, cropProfile?.plantedDate, cropProfile?.cropName]);

  useEffect(() => {
    setAiResult(lastAiAdvice || null);
  }, [projectId, lastAiAdvice?.generatedAt]);

  const historyQuery = useQuery({
    queryKey: ['iot-farm-history', projectId],
    queryFn: () => apiRequest<HistoryResponseDto>(`/iot-farm/projects/${projectId}/history?days=7`),
    enabled: Boolean(projectId),
    refetchInterval: 15000,
  });

  const aiMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ ok: boolean; advice: AiGrowthAdviceDto }>(`/iot-farm/projects/${projectId}/ai-analyze`, {
        method: 'POST',
      }),
    onSuccess: async (res) => {
      setAiResult(res.advice);
      await qc.invalidateQueries({ queryKey: ['iot-farm-projects'] });
      onToast(
        res.advice.engine === 'GEMINI_AI'
          ? `วิเคราะห์แปลง 7 วันด้วย Gemini AI (${res.advice.modelUsed}) สำเร็จ!`
          : 'วิเคราะห์สภาพแปลง 7 วันย้อนหลังด้วย Smart Agronomy Engine สำเร็จ!'
      );
    },
    onError: (e: unknown) => onToast(e instanceof Error ? e.message : 'วิเคราะห์ AI ไม่สำเร็จ'),
  });

  const logSnapshotMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ ok: boolean; dbRowLogged: boolean; supabaseSynced: boolean }>(
        `/iot-farm/device/${encodeURIComponent(deviceKey)}/webhook`,
        {
          method: 'POST',
          body: JSON.stringify({
            soilMoisture: latestTelemetry.soilMoisture,
            temperatureC: latestTelemetry.temperatureC,
            lightLux: latestTelemetry.lightLux,
            source: 'WEBHOOK_API',
            forceLog: true,
          }),
        }
      ),
    onSuccess: async (res) => {
      await qc.invalidateQueries({ queryKey: ['iot-farm-history', projectId] });
      await qc.invalidateQueries({ queryKey: ['iot-farm-projects'] });
      onToast(
        res.supabaseSynced
          ? 'บันทึกแถวข้อมูลเซนเซอร์ลงตาราง Supabase (iot_farm_telemetry_logs) เรียบร้อย!'
          : 'บันทึกแถวข้อมูลเซนเซอร์ลงฐานข้อมูลเรียบร้อย!'
      );
    },
  });

  const handleSelectPreset = (key: string) => {
    const found = cropPresets.find((c) => c.key === key);
    if (!found) return;
    setDraft((prev) => ({
      ...prev,
      cropPresetKey: found.key,
      cropName: found.nameTh,
      harvestDays: found.harvestDays,
      optimalMoistureMin: found.optimalMoistureMin,
      optimalMoistureMax: found.optimalMoistureMax,
      optimalTempMin: found.optimalTempMin,
      optimalTempMax: found.optimalTempMax,
      optimalLightMin: found.optimalLightMin,
      optimalLightMax: found.optimalLightMax,
    }));
  };

  const stage = historyQuery.data?.cropStage;
  const analytics = historyQuery.data?.analytics;
  const recentRows = historyQuery.data?.recentDbRows || [];

  return (
    <div className="space-y-4">
      {/* 1. CROP PROFILE & GROWTH STAGE TRACKER */}
      <div
        data-testid="iot-crop-profile-card"
        className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-gradient-to-br from-emerald-50/70 via-white to-teal-50/60 dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/20 p-5 space-y-4 shadow-xs"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 text-[10.5px] font-black">
              <Sprout className="w-3.5 h-3.5" /> ข้อมูลตั้งต้นการปลูก (Crop Profile) &amp; คำนวณอายุพืชอัตโนมัติ
            </div>
            <h3 className="text-base font-black text-slate-900 dark:text-white mt-1">
              วิเคราะห์การเจริญเติบโตของ {draft.cropName} · เซนเซอร์ KidBright (ความชื้นดิน + LM73 + LDR)
            </h3>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onSaveCropProfile(draft, false)}
              className="px-3.5 py-1.5 rounded-full bg-slate-900 dark:bg-white dark:text-slate-900 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" /> บันทึกข้อมูลพืช
            </button>
            <button
              type="button"
              onClick={() => onSaveCropProfile(draft, true)}
              className="px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Droplets className="w-3.5 h-3.5" /> ใช้เกณฑ์ความชื้นพืชนี้อัตโนมัติ ({draft.optimalMoistureMin}–{draft.optimalMoistureMax}%)
            </button>
          </div>
        </div>

        {/* Crop Preset Selector + Planted Date */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <label className="md:col-span-3 space-y-1">
            <span className="font-bold text-slate-600 dark:text-slate-300">เลือกชนิดพืชต้นแบบ</span>
            <select
              value={draft.cropPresetKey}
              onChange={(e) => handleSelectPreset(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
            >
              {cropPresets.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.emoji} {c.nameTh} ({c.harvestDays} วัน)
                </option>
              ))}
            </select>
          </label>
          <label className="md:col-span-3 space-y-1">
            <span className="font-bold text-slate-600 dark:text-slate-300">ชื่อพืชบนแปลง</span>
            <input
              value={draft.cropName}
              onChange={(e) => setDraft({ ...draft, cropName: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
            />
          </label>
          <label className="md:col-span-2 space-y-1">
            <span className="font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-emerald-600" /> วันที่เริ่มปลูก
            </span>
            <input
              type="date"
              value={draft.plantedDate}
              onChange={(e) => setDraft({ ...draft, plantedDate: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 font-mono font-bold"
            />
          </label>
          <label className="md:col-span-2 space-y-1">
            <span className="font-bold text-slate-600 dark:text-slate-300">อายุเก็บเกี่ยว (วัน)</span>
            <input
              type="number"
              min={5}
              max={150}
              value={draft.harvestDays}
              onChange={(e) => setDraft({ ...draft, harvestDays: Number(e.target.value) || 25 })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono font-bold"
            />
          </label>
          <label className="md:col-span-2 space-y-1">
            <span className="font-bold text-slate-600 dark:text-slate-300">ชื้นเหมาะ Min–Max (%)</span>
            <div className="flex items-center gap-1">
              <input
                type="number"
                value={draft.optimalMoistureMin}
                onChange={(e) => setDraft({ ...draft, optimalMoistureMin: Number(e.target.value) })}
                className="w-1/2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 font-mono font-bold text-center"
              />
              <span className="font-black text-slate-400">–</span>
              <input
                type="number"
                value={draft.optimalMoistureMax}
                onChange={(e) => setDraft({ ...draft, optimalMoistureMax: Number(e.target.value) })}
                className="w-1/2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 font-mono font-bold text-center"
              />
            </div>
          </label>
        </div>

        {/* Live Growth Stage Progress Banner */}
        {stage && (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-slate-800 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-black text-emerald-800 dark:text-emerald-300">
                  {stage.stageTitleTh} · อายุพืช {stage.ageDays} วัน (สัปดาห์ที่ {stage.currentWeek} / {stage.totalWeeks})
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                  💡 คำแนะนำระยะนี้: {stage.stageCareTipTh}
                </div>
              </div>
              <div className="text-right">
                <div className="text-sm font-black text-indigo-700 dark:text-indigo-300">
                  ความคืบหน้า {stage.progressPct}%
                </div>
                <div className="text-[10.5px] text-slate-500">
                  คาดเก็บเกี่ยว {stage.expectedHarvestDate} (อีก {stage.daysRemaining} วัน)
                </div>
              </div>
            </div>
            <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-500 to-lime-500 transition-all"
                style={{ width: `${stage.progressPct}%` }}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              <div
                className={`rounded-xl px-3 py-2 border flex items-center justify-between ${
                  stage.moistureInRange
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
                    : 'bg-amber-50 border-amber-300 text-amber-900 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-200'
                }`}
              >
                <span className="font-bold flex items-center gap-1.5">
                  <Droplets className="w-4 h-4" /> ความชื้นดิน {latestTelemetry.soilMoisture}%
                </span>
                <span className="font-black text-[10.5px]">
                  {stage.moistureInRange ? '✓ เหมาะสม' : `ควรอยู่ ${draft.optimalMoistureMin}–${draft.optimalMoistureMax}%`}
                </span>
              </div>
              <div
                className={`rounded-xl px-3 py-2 border flex items-center justify-between ${
                  stage.tempInRange
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
                    : 'bg-orange-50 border-orange-300 text-orange-900 dark:bg-orange-950/40 dark:border-orange-800 dark:text-orange-200'
                }`}
              >
                <span className="font-bold flex items-center gap-1.5">
                  <Thermometer className="w-4 h-4" /> อุณหภูมิ {latestTelemetry.temperatureC}°C
                </span>
                <span className="font-black text-[10.5px]">
                  {stage.tempInRange ? '✓ เหมาะสม' : `ควรอยู่ ${draft.optimalTempMin}–${draft.optimalTempMax}°C`}
                </span>
              </div>
              <div
                className={`rounded-xl px-3 py-2 border flex items-center justify-between ${
                  stage.lightInRange
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
                    : 'bg-sky-50 border-sky-300 text-sky-900 dark:bg-sky-950/40 dark:border-sky-800 dark:text-sky-200'
                }`}
              >
                <span className="font-bold flex items-center gap-1.5">
                  <Sun className="w-4 h-4" /> แสง {latestTelemetry.lightLux} Lux
                </span>
                <span className="font-black text-[10.5px]">
                  {stage.lightInRange ? '✓ เหมาะสม' : `ควรอยู่ ${draft.optimalLightMin}–${draft.optimalLightMax}`}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 2. GEMINI AI 7-DAY AGRONOMIST ADVISOR */}
      <div
        data-testid="iot-gemini-ai-panel"
        className="rounded-2xl border-2 border-violet-200 dark:border-violet-900 bg-gradient-to-br from-violet-50 via-white to-indigo-50 dark:from-slate-900 dark:via-slate-900 dark:to-violet-950/30 p-5 space-y-3.5 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-violet-100 dark:bg-violet-950 text-violet-800 dark:text-violet-200 text-[10.5px] font-black">
              <Brain className="w-3.5 h-3.5" /> Gemini AI Smart Farm Agronomist (วิเคราะห์ข้อมูลย้อนหลัง 7 วัน)
            </div>
            <h3 className="text-base font-black text-slate-900 dark:text-white mt-1">
              ประเมินสภาพแปลงผัก &amp; แนะนำการปรับเกณฑ์รดน้ำอัตโนมัติเป็นภาษาไทย
            </h3>
          </div>
          <button
            type="button"
            data-testid="iot-run-ai-btn"
            disabled={aiMutation.isPending}
            onClick={() => aiMutation.mutate()}
            className="px-4 py-2.5 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 hover:brightness-110 text-white font-black inline-flex items-center gap-2 shadow-md cursor-pointer disabled:opacity-60"
          >
            {aiMutation.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4 text-amber-300" />
            )}
            {aiMutation.isPending ? 'Gemini AI กำลังวิเคราะห์ 7 วัน...' : 'วิเคราะห์แปลง 7 วันด้วย Gemini AI'}
          </button>
        </div>

        {aiResult ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-violet-200/80 dark:border-slate-800 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white flex flex-col items-center justify-center shadow-sm">
                  <span className="text-lg font-black leading-none">{aiResult.healthScore}</span>
                  <span className="text-[9px] opacity-85">/ 100</span>
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-black text-slate-900 dark:text-white">
                      ระดับสุขภาพแปลง: {aiResult.healthGrade}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 font-mono text-[10px] font-bold">
                      {aiResult.engine === 'GEMINI_AI' ? `Gemini (${aiResult.modelUsed})` : aiResult.modelUsed}
                    </span>
                  </div>
                  <div className="text-[10.5px] text-slate-500">
                    วิเคราะห์ล่าสุด: {new Date(aiResult.generatedAt).toLocaleString('th-TH')}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onApplyAiThresholds(aiResult.recommendedAutoMin, aiResult.recommendedAutoMax)}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <CheckCircle2 className="w-4 h-4" />
                นำเกณฑ์ AI ({aiResult.recommendedAutoMin}%–{aiResult.recommendedAutoMax}%) ไปตั้งค่า KidBright ทันที
              </button>
            </div>

            <div className="rounded-xl bg-violet-50/70 dark:bg-violet-950/30 p-3 text-xs font-bold text-slate-800 dark:text-slate-100 leading-relaxed">
              📝 {aiResult.summaryTh}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/20 p-3 space-y-1">
                <div className="font-black text-amber-800 dark:text-amber-300 text-[11px]">
                  ☀️ การวิเคราะห์แนวโน้มดินแห้ง (Morning vs Afternoon)
                </div>
                <p className="text-[11px] text-slate-700 dark:text-slate-200 leading-relaxed">
                  {aiResult.dryingPatternTh}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 p-3 space-y-1">
                <div className="font-black text-emerald-800 dark:text-emerald-300 text-[11px]">
                  🌱 คำแนะนำการดูแลตามอายุพืช
                </div>
                <p className="text-[11px] text-slate-700 dark:text-slate-200 leading-relaxed">
                  {aiResult.growthStageAdviceTh}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="font-black text-[11px] text-slate-600 dark:text-slate-300">
                ✅ แผนปฏิบัติการสำหรับกลุ่มนักเรียน ม.3:
              </div>
              <ul className="space-y-1">
                {aiResult.actionChecklist.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-[11.5px] text-slate-700 dark:text-slate-200">
                    <span className="w-5 h-5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-black text-[10px] inline-flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl bg-white/80 dark:bg-slate-900 border border-dashed border-violet-300 dark:border-violet-800 p-4 text-center text-slate-500">
            กดปุ่ม <b>&ldquo;วิเคราะห์แปลง 7 วันด้วย Gemini AI&rdquo;</b> ด้านบน เพื่อให้ AI ประเมินข้อมูลความชื้น อุณหภูมิ แสง และจำนวนครั้งรดน้ำย้อนหลัง 7 วันพร้อมออกคำแนะนำภาษาไทยทันที
          </div>
        )}
      </div>

      {/* 3. 7-DAY MULTI-SENSOR TREND & AFTERNOON DRYING DETECTION */}
      {analytics && (
        <div
          data-testid="iot-7day-trend-charts"
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-indigo-600" />
                กราฟวิเคราะห์แนวโน้ม 7 วันย้อนหลัง (ความชื้นดิน · อุณหภูมิ · แสง · จำนวนครั้งรดน้ำ)
              </h3>
              <p className="text-[11px] text-slate-500">
                เปรียบเทียบความชื้นเฉลี่ย vs ความชื้นต่ำสุดช่วงบ่าย เพื่อค้นหาช่วงเวลาที่ดินแห้งเร็วผิดปกติ
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 text-[11px] font-black">
              <span className="px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200">
                ชื้นเฉลี่ย 7 วัน: {analytics.avgMoisture7d}%
              </span>
              <span className="px-2.5 py-1 rounded-full bg-orange-100 dark:bg-orange-950 text-orange-800 dark:text-orange-200">
                อุณหภูมิสูงสุด: {analytics.peakTemp7d}°C
              </span>
              <span className="px-2.5 py-1 rounded-full bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-200">
                รดน้ำรวม 7 วัน: {analytics.totalWaterings7d} ครั้ง
              </span>
            </div>
          </div>

          <div
            className={`rounded-xl p-3 border flex items-start gap-2.5 text-[11.5px] font-bold ${
              analytics.fastDryingDetected
                ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
            }`}
          >
            {analytics.fastDryingDetected ? (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            )}
            <span>{analytics.fastDryingSummaryTh}</span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={analytics.dailySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="dayLabel" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="left" domain={[0, 100]} tick={{ fontSize: 11 }} />
                <YAxis yAxisId="right" orientation="right" domain={[0, 10]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar
                  yAxisId="right"
                  dataKey="wateringCount"
                  name="จำนวนครั้งรดน้ำ/วัน"
                  fill="#6366f1"
                  radius={[6, 6, 0, 0]}
                  barSize={24}
                  opacity={0.75}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="avgMoisture"
                  name="ความชื้นเฉลี่ย (%)"
                  stroke="#059669"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="afternoonMoisture"
                  name="ความชื้นช่วงบ่าย (%)"
                  stroke="#e11d48"
                  strokeWidth={2}
                  strokeDasharray="5 3"
                  dot={{ r: 3.5 }}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="maxTemp"
                  name="อุณหภูมิสูงสุด (°C)"
                  stroke="#f97316"
                  strokeWidth={2}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* 4. SUPABASE / DB TELEMETRY HISTORY TABLE (STEP 3 VERIFICATION) */}
      <div
        data-testid="iot-db-telemetry-table"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
              <Database className="w-4 h-4 text-emerald-600" />
              ตารางประวัติการบันทึกเซนเซอร์ในฐานข้อมูล (Supabase `iot_farm_telemetry_logs`)
            </h3>
            <p className="text-[11px] text-slate-500">
              บันทึกอัตโนมัติทุก <b>{dbLogIntervalMin} นาที</b> แทนการบันทึกทุกวินาทีเพื่อประหยัดพื้นที่ฐานข้อมูล · พบข้อมูล {recentRows.length} แถวล่าสุด
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void historyQuery.refetch()}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${historyQuery.isFetching ? 'animate-spin' : ''}`} /> รีเฟรช
            </button>
            <button
              type="button"
              data-testid="iot-log-db-snapshot-btn"
              disabled={logSnapshotMutation.isPending}
              onClick={() => logSnapshotMutation.mutate()}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Database className="w-3.5 h-3.5" />
              {logSnapshotMutation.isPending ? 'กำลังบันทึก...' : 'บันทึกแถวข้อมูลลง DB ทันที (Verify Step 3)'}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto max-h-60 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left border-collapse text-[11px]">
            <thead className="bg-slate-50 dark:bg-slate-800 sticky top-0 font-black text-slate-600 dark:text-slate-200">
              <tr>
                <th className="px-3 py-2">Timestamp (เวลาบันทึก)</th>
                <th className="px-3 py-2">ความชื้นดิน (%)</th>
                <th className="px-3 py-2">อุณหภูมิ (°C)</th>
                <th className="px-3 py-2">แสง (Lux)</th>
                <th className="px-3 py-2">สถานะวาล์ว</th>
                <th className="px-3 py-2">ช่องทาง</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentRows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-3 py-1.5 font-mono text-slate-700 dark:text-slate-300">
                    {new Date(row.recordedAt).toLocaleString('th-TH')}
                  </td>
                  <td className="px-3 py-1.5 font-black text-emerald-700 dark:text-emerald-300">
                    {row.soilMoisture}%
                  </td>
                  <td className="px-3 py-1.5 font-bold text-orange-600">{row.temperatureC}°C</td>
                  <td className="px-3 py-1.5 font-bold text-amber-600">{row.lightLux}</td>
                  <td className="px-3 py-1.5">
                    <span
                      className={`px-2 py-0.5 rounded-full font-black text-[10px] ${
                        row.valveStatus === 'ON'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {row.valveStatus}
                    </span>
                  </td>
                  <td className="px-3 py-1.5 font-mono text-[10px] text-slate-500">
                    {row.source || 'WEBHOOK_API'}
                  </td>
                </tr>
              ))}
              {recentRows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-5 text-center text-slate-400">
                    ยังไม่มีแถวข้อมูลย้อนหลัง — กด &ldquo;บันทึกแถวข้อมูลลง DB ทันที&rdquo; เพื่อทดสอบ
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
