import React from 'react';
import type { ObecTalentDomainKey } from '@obec/shared';

export interface TalentSpiderAxisInput {
  domainKey: ObecTalentDomainKey;
  shortTh: string;
  colorHex: string;
  pct: number; // 0..100
  comparePct?: number; // optional secondary polygon (e.g. school average)
  passed?: boolean;
}

export interface TalentSpiderOverlaySeries {
  id: string;
  label: string;
  strokeColor: string;
  fillColor: string;
  dashed?: boolean;
  values: Partial<Record<ObecTalentDomainKey, number>>;
}

function polarToCartesian(cx: number, cy: number, r: number, angleRad: number) {
  return {
    x: cx + r * Math.cos(angleRad),
    y: cy + r * Math.sin(angleRad),
  };
}

function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Pure SVG string builder for crisp vector embedding inside A4 OBEC PDF & Word reports.
 * Supports both single-series (+ optional school average) AND multi-color series overlays
 * (e.g. Multi-Year Longitudinal comparison or 4-Level-Group color comparison) with
 * guaranteed top/bottom clearance so zero Thai labels overlap the legend.
 */
export function renderTalentSpiderSvg(
  axes: TalentSpiderAxisInput[],
  options?: {
    width?: number;
    height?: number;
    primaryLabel?: string;
    compareLabel?: string;
    primaryStroke?: string;
    primaryFill?: string;
    series?: TalentSpiderOverlaySeries[];
  }
): string {
  const width = options?.width ?? 520;
  const multiSeries = (options?.series || []).filter((s) => s && s.values);
  const useMulti = multiSeries.length >= 2;
  const legendRows = useMulti && multiSeries.length > 3 ? 2 : 1;
  const height = options?.height ?? (legendRows === 2 ? 320 : 298);
  const topPad = 38;
  const bottomPad = legendRows === 2 ? 86 : 70;
  const cx = width / 2;
  const maxR = Math.min(width * 0.24, Math.max(56, (height - topPad - bottomPad) / 2));
  const cy = topPad + maxR;
  const count = Math.max(3, axes.length);
  const primaryStroke = options?.primaryStroke || '#4f46e5';
  const primaryFill = options?.primaryFill || 'rgba(79,70,229,0.24)';

  const angleFor = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / count;

  // Concentric Grid Rings (25%, 50% OBEC threshold, 75%, 100%)
  const rings = [25, 50, 75, 100]
    .map((pct) => {
      const r = (pct / 100) * maxR;
      const pts = Array.from({ length: count }, (_, i) => {
        const p = polarToCartesian(cx, cy, r, angleFor(i));
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      }).join(' ');
      const isThreshold = pct === 50;
      return `<polygon points="${pts}" fill="${
        isThreshold ? 'rgba(245,158,11,0.06)' : 'none'
      }" stroke="${isThreshold ? '#d97706' : '#cbd5e1'}" stroke-width="${
        isThreshold ? '1.6' : '0.9'
      }" ${isThreshold ? 'stroke-dasharray="5,3"' : ''} />`;
    })
    .join('');

  // Radial Spokes
  const spokes = axes
    .map((_, i) => {
      const p = polarToCartesian(cx, cy, maxR, angleFor(i));
      return `<line x1="${cx.toFixed(1)}" y1="${cy.toFixed(1)}" x2="${p.x.toFixed(
        1
      )}" y2="${p.y.toFixed(1)}" stroke="#cbd5e1" stroke-width="0.9" />`;
    })
    .join('');

  // Polygons + Vertices
  let polygonsHtml = '';
  const hasCompare = !useMulti && axes.some((a) => typeof a.comparePct === 'number' && a.comparePct > 0);

  if (useMulti) {
    // Draw later series first so primary (index 0) sits cleanly on top
    const ordered = [...multiSeries].reverse();
    polygonsHtml = ordered
      .map((s, revIdx) => {
        const isFirst = revIdx === ordered.length - 1;
        const pts = axes
          .map((a, i) => {
            const val = Number(s.values[a.domainKey] ?? 0);
            const r = (Math.max(0, Math.min(100, val)) / 100) * maxR;
            const p = polarToCartesian(cx, cy, r, angleFor(i));
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          })
          .join(' ');
        const dots = axes
          .map((a, i) => {
            const val = Number(s.values[a.domainKey] ?? 0);
            const r = (Math.max(0, Math.min(100, val)) / 100) * maxR;
            const p = polarToCartesian(cx, cy, r, angleFor(i));
            return `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${
              isFirst ? '4.0' : '3.2'
            }" fill="${s.strokeColor}" stroke="#ffffff" stroke-width="1.3" />`;
          })
          .join('');
        return `<polygon points="${pts}" fill="${s.fillColor}" stroke="${s.strokeColor}" stroke-width="${
          isFirst ? '2.3' : '1.9'
        }" ${s.dashed ? 'stroke-dasharray="5,3"' : ''} />${dots}`;
      })
      .join('');
  } else {
    const comparePoly = hasCompare
      ? `<polygon points="${axes
          .map((a, i) => {
            const r = (Math.max(0, Math.min(100, a.comparePct || 0)) / 100) * maxR;
            const p = polarToCartesian(cx, cy, r, angleFor(i));
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          })
          .join(' ')}" fill="rgba(16,185,129,0.12)" stroke="#059669" stroke-width="1.6" stroke-dasharray="4,3" />`
      : '';

    const primaryPts = axes
      .map((a, i) => {
        const r = (Math.max(0, Math.min(100, a.pct || 0)) / 100) * maxR;
        const p = polarToCartesian(cx, cy, r, angleFor(i));
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(' ');

    const vertices = axes
      .map((a, i) => {
        const r = (Math.max(0, Math.min(100, a.pct || 0)) / 100) * maxR;
        const p = polarToCartesian(cx, cy, r, angleFor(i));
        return `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.2" fill="${
          a.colorHex || primaryStroke
        }" stroke="#ffffff" stroke-width="1.5" />`;
      })
      .join('');

    polygonsHtml = `${comparePoly}<polygon points="${primaryPts}" fill="${primaryFill}" stroke="${primaryStroke}" stroke-width="2.4" />${vertices}`;
  }

  // Ring percentage labels along top axis
  const ringLabels = [50, 100]
    .map((pct) => {
      const y = cy - (pct / 100) * maxR + 3;
      return `<text x="${(cx + 5).toFixed(1)}" y="${y.toFixed(1)}" font-size="10.5" font-weight="700" fill="${
        pct === 50 ? '#b45309' : '#64748b'
      }">${pct}%</text>`;
    })
    .join('');

  // Axis labels around outer perimeter with guaranteed top/bottom clearance from legend
  const labels = axes
    .map((a, i) => {
      const ang = angleFor(i);
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      const isTop = sin < -0.9;
      const isBottom = sin > 0.9;
      const labelR = isTop ? maxR + 18 : isBottom ? maxR + 14 : maxR + 22;
      const lx = cx + labelR * cos;
      const ly = cy + labelR * sin;
      const anchor = Math.abs(cos) < 0.2 ? 'middle' : cos > 0 ? 'start' : 'end';
      const yLine1 = isTop
        ? cy - maxR - 22
        : isBottom
        ? cy + maxR + 16
        : ly + (sin < -0.5 ? -5 : sin > 0.5 ? 6 : -2);
      const yLine2 = yLine1 + 14;
      const safeLabel = escapeXml(a.shortTh);
      const pctStr = `${Math.round(a.pct)}%${a.passed ? ' ★' : ''}`;
      return `<text x="${lx.toFixed(1)}" y="${yLine1.toFixed(
        1
      )}" text-anchor="${anchor}" font-size="13" font-weight="700" fill="#0f172a">${safeLabel}</text>
      <text x="${lx.toFixed(1)}" y="${yLine2.toFixed(
        1
      )}" text-anchor="${anchor}" font-size="12" font-weight="700" fill="${
        a.passed ? '#059669' : '#475569'
      }">${pctStr}</text>`;
    })
    .join('');

  // Legend Bar (single-row or 2-row for multi-year / multi-level-group series)
  let legendHtml = '';
  if (useMulti) {
    const dividerY = height - (legendRows === 2 ? 36 : 22);
    const itemsToShow = multiSeries.slice(0, 6);
    const cols = Math.min(3, itemsToShow.length);
    const colW = (width - 28) / cols;
    const itemEls = itemsToShow
      .map((s, idx) => {
        const row = Math.floor(idx / 3);
        const col = idx % 3;
        const x = 16 + col * colW;
        const y = dividerY + 14 + row * 16;
        const shortName = s.label.length > 20 ? `${s.label.slice(0, 19)}…` : s.label;
        return `<rect x="${x.toFixed(1)}" y="${(y - 8).toFixed(
          1
        )}" width="11" height="8" rx="2" fill="${s.fillColor}" stroke="${s.strokeColor}" stroke-width="1.6" />
        <text x="${(x + 15).toFixed(1)}" y="${y.toFixed(1)}" fill="#0f172a">${escapeXml(
          shortName
        )}</text>`;
      })
      .join('');
    legendHtml = `
      <g font-size="11" font-weight="700">
        <line x1="12" y1="${dividerY}" x2="${width - 12}" y2="${dividerY}" stroke="#e2e8f0" stroke-width="0.8" />
        ${itemEls}
      </g>
    `;
  } else {
    const rawPrimaryLabel = options?.primaryLabel || 'ผลประเมิน (%)';
    const primaryLegendText = escapeXml(
      rawPrimaryLabel.length > 26 ? `${rawPrimaryLabel.slice(0, 25)}…` : rawPrimaryLabel
    );
    const compareLegendText = escapeXml(options?.compareLabel || 'เฉลี่ยโรงเรียน');
    const legendY = height - 8;
    legendHtml = `
      <g font-size="11.5" font-weight="700">
        <line x1="12" y1="${legendY - 16}" x2="${width - 12}" y2="${legendY - 16}" stroke="#e2e8f0" stroke-width="0.8" />
        <rect x="16" y="${legendY - 9}" width="12" height="8" rx="2" fill="${primaryFill}" stroke="${primaryStroke}" stroke-width="1.5" />
        <text x="33" y="${legendY - 1}" fill="#1e293b">${primaryLegendText}</text>
        <line x1="${Math.round(width * 0.45)}" y1="${legendY - 5}" x2="${
      Math.round(width * 0.45) + 18
    }" y2="${legendY - 5}" stroke="#d97706" stroke-width="1.8" stroke-dasharray="4,2" />
        <text x="${Math.round(width * 0.45) + 23}" y="${legendY - 1}" fill="#92400e">เกณฑ์ผ่าน สพฐ. 50%</text>
        ${
          hasCompare
            ? `<line x1="${Math.round(width * 0.74)}" y1="${legendY - 5}" x2="${
                Math.round(width * 0.74) + 18
              }" y2="${legendY - 5}" stroke="#059669" stroke-width="1.8" stroke-dasharray="4,2" />
               <text x="${Math.round(width * 0.74) + 23}" y="${legendY - 1}" fill="#065f46">${compareLegendText}</text>`
            : ''
        }
      </g>
    `;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="max-width:100%;height:auto;font-family:'TH Sarabun New','TH SarabunPSK','Sarabun',sans-serif;">
    ${rings}
    ${spokes}
    ${polygonsHtml}
    ${ringLabels}
    ${labels}
    ${legendHtml}
  </svg>`;
}

interface TalentSpiderWebChartProps {
  axes: TalentSpiderAxisInput[];
  /** Optional multi-color series (e.g. comparing multiple academic years or comparing level groups) */
  series?: TalentSpiderOverlaySeries[];
  primaryLabel?: string;
  compareLabel?: string;
  className?: string;
  height?: number;
}

export const TalentSpiderWebChart: React.FC<TalentSpiderWebChartProps> = ({
  axes,
  series,
  primaryLabel = 'คะแนนร้อยละ',
  compareLabel = 'เฉลี่ยโรงเรียน',
  className = '',
  height = 340,
}) => {
  const width = 540;
  const topPad = 38;
  const bottomPad = 46;
  const cx = width / 2;
  const maxR = Math.min(width * 0.25, Math.max(64, (height - topPad - bottomPad) / 2));
  const cy = topPad + maxR;
  const count = Math.max(3, axes.length);
  const angleFor = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / count;

  const multiSeries = (series || []).filter((s) => s && s.values);
  const useMulti = multiSeries.length >= 2;
  const hasCompare = !useMulti && axes.some((a) => typeof a.comparePct === 'number' && a.comparePct > 0);

  const primaryPoints = axes
    .map((a, i) => {
      const r = (Math.max(0, Math.min(100, a.pct || 0)) / 100) * maxR;
      const p = polarToCartesian(cx, cy, r, angleFor(i));
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  const comparePoints = hasCompare
    ? axes
        .map((a, i) => {
          const r = (Math.max(0, Math.min(100, a.comparePct || 0)) / 100) * maxR;
          const p = polarToCartesian(cx, cy, r, angleFor(i));
          return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
        })
        .join(' ')
    : '';

  return (
    <div className={`w-full flex flex-col items-center ${className}`}>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full max-w-[540px] h-auto select-none">
        {/* Concentric Web Rings */}
        {[25, 50, 75, 100].map((pct) => {
          const r = (pct / 100) * maxR;
          const pts = Array.from({ length: count }, (_, i) => {
            const p = polarToCartesian(cx, cy, r, angleFor(i));
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          }).join(' ');
          const isThreshold = pct === 50;
          return (
            <polygon
              key={pct}
              points={pts}
              fill={isThreshold ? 'rgba(245,158,11,0.06)' : 'none'}
              stroke={isThreshold ? '#d97706' : '#cbd5e1'}
              strokeWidth={isThreshold ? 1.8 : 1}
              strokeDasharray={isThreshold ? '5 3' : undefined}
            />
          );
        })}

        {/* Radial Axes */}
        {axes.map((a, i) => {
          const p = polarToCartesian(cx, cy, maxR, angleFor(i));
          return (
            <line
              key={a.domainKey}
              x1={cx}
              y1={cy}
              x2={p.x}
              y2={p.y}
              stroke="#cbd5e1"
              strokeWidth={1}
            />
          );
        })}

        {useMulti ? (
          // Multi-Color Overlay Polygons (Years or Level Groups — reverse so Series 0 renders on top)
          [...multiSeries].reverse().map((s, revIdx) => {
            const isTop = revIdx === multiSeries.length - 1;
            const pts = axes
              .map((a, i) => {
                const val = Number(s.values[a.domainKey] ?? 0);
                const r = (Math.max(0, Math.min(100, val)) / 100) * maxR;
                const p = polarToCartesian(cx, cy, r, angleFor(i));
                return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
              })
              .join(' ');
            return (
              <g key={s.id}>
                <polygon
                  points={pts}
                  fill={s.fillColor}
                  stroke={s.strokeColor}
                  strokeWidth={isTop ? 2.6 : 2}
                  strokeDasharray={s.dashed ? '5 3' : undefined}
                  strokeLinejoin="round"
                />
                {axes.map((a, i) => {
                  const val = Number(s.values[a.domainKey] ?? 0);
                  const r = (Math.max(0, Math.min(100, val)) / 100) * maxR;
                  const p = polarToCartesian(cx, cy, r, angleFor(i));
                  return (
                    <circle
                      key={`${s.id}-${a.domainKey}`}
                      cx={p.x}
                      cy={p.y}
                      r={isTop ? 4.4 : 3.4}
                      fill={s.strokeColor}
                      stroke="#ffffff"
                      strokeWidth={1.5}
                    >
                      <title>{`${s.label} · ${a.shortTh}: ${val}%`}</title>
                    </circle>
                  );
                })}
              </g>
            );
          })
        ) : (
          <>
            {/* Optional School Comparison Polygon */}
            {hasCompare && (
              <polygon
                points={comparePoints}
                fill="rgba(16,185,129,0.12)"
                stroke="#059669"
                strokeWidth={1.8}
                strokeDasharray="4 3"
              />
            )}

            {/* Primary Talent Polygon */}
            <polygon
              points={primaryPoints}
              fill="rgba(79,70,229,0.22)"
              stroke="#4f46e5"
              strokeWidth={2.6}
              strokeLinejoin="round"
            />

            {/* Colored Data Points */}
            {axes.map((a, i) => {
              const r = (Math.max(0, Math.min(100, a.pct || 0)) / 100) * maxR;
              const p = polarToCartesian(cx, cy, r, angleFor(i));
              return (
                <circle
                  key={`pt-${a.domainKey}`}
                  cx={p.x}
                  cy={p.y}
                  r={4.8}
                  fill={a.colorHex}
                  stroke="#ffffff"
                  strokeWidth={1.8}
                >
                  <title>{`${a.shortTh}: ${a.pct}%`}</title>
                </circle>
              );
            })}
          </>
        )}

        {/* Threshold Labels */}
        <text x={cx + 5} y={cy - 0.5 * maxR + 3} fontSize="10" fontWeight="800" fill="#b45309">
          50%
        </text>
        <text x={cx + 5} y={cy - maxR + 3} fontSize="10" fontWeight="700" fill="#64748b">
          100%
        </text>

        {/* Axis Domain Labels */}
        {axes.map((a, i) => {
          const ang = angleFor(i);
          const cos = Math.cos(ang);
          const sin = Math.sin(ang);
          const isTop = sin < -0.9;
          const isBottom = sin > 0.9;
          const labelR = isTop ? maxR + 18 : isBottom ? maxR + 14 : maxR + 24;
          const lx = cx + labelR * cos;
          const ly = cy + labelR * sin;
          const anchor = Math.abs(cos) < 0.2 ? 'middle' : cos > 0 ? 'start' : 'end';
          const yLine1 = isTop
            ? cy - maxR - 22
            : isBottom
            ? cy + maxR + 17
            : ly + (sin < -0.5 ? -5 : sin > 0.5 ? 6 : -2);
          return (
            <g key={`lbl-${a.domainKey}`}>
              <text
                x={lx}
                y={yLine1}
                textAnchor={anchor}
                fontSize="11.5"
                fontWeight="800"
                className="fill-slate-800 dark:fill-slate-100"
              >
                {a.shortTh}
              </text>
              <text
                x={lx}
                y={yLine1 + 14}
                textAnchor={anchor}
                fontSize="11"
                fontWeight="800"
                fill={a.passed ? '#059669' : '#64748b'}
              >
                {Math.round(a.pct)}%{a.passed ? ' ★' : ''}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Clean Legend */}
      <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] font-bold text-slate-600 dark:text-slate-300 mt-1">
        {useMulti ? (
          <>
            {multiSeries.map((s) => (
              <span key={s.id} className="inline-flex items-center gap-1.5">
                <span
                  className="w-3.5 h-3 rounded-sm inline-block border-2"
                  style={{ backgroundColor: s.fillColor, borderColor: s.strokeColor }}
                />
                <span>{s.label}</span>
              </span>
            ))}
            <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
              <span className="w-4 border-t-2 border-dashed border-amber-500 inline-block" />
              เกณฑ์ผ่าน สพฐ. 50%
            </span>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-indigo-500/30 border-2 border-indigo-600 inline-block" />
              {primaryLabel}
            </span>
            <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
              <span className="w-4 border-t-2 border-dashed border-amber-500 inline-block" />
              เกณฑ์ผ่าน สพฐ. 50% (★)
            </span>
            {hasCompare && (
              <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                <span className="w-4 border-t-2 border-dashed border-emerald-600 inline-block" />
                {compareLabel}
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
};
