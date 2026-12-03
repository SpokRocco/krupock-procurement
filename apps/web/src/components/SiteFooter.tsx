import React from 'react';
import {
  ExternalLink,
  Globe,
  Mail,
  MapPin,
  Phone,
  Sparkles,
} from 'lucide-react';
import { useSiteSettings } from '../context/SiteSettingsContext';
import type { SiteSettingsDto } from '../lib/apiClient';

interface SiteFooterProps {
  compact?: boolean;
  overrideSettings?: SiteSettingsDto;
}

export const SiteFooter: React.FC<SiteFooterProps> = ({ compact = false, overrideSettings }) => {
  const ctx = useSiteSettings();
  const s = overrideSettings || ctx.siteSettings;
  const f = s.footer_config;
  const credit = f.authorCredit;
  const socials = [
    { key: 'facebook', label: 'Facebook', url: f.socialLinks.facebook },
    { key: 'line', label: 'LINE', url: f.socialLinks.line },
    { key: 'youtube', label: 'YouTube', url: f.socialLinks.youtube },
    { key: 'tiktok', label: 'TikTok', url: f.socialLinks.tiktok },
  ].filter((x) => x.url && x.url.trim());

  if (compact) {
    return (
      <footer className="mt-8 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {s.logo_light_url ? (
              <img
                src={s.logo_light_url}
                alt={s.site_name_th}
                className="w-7 h-7 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
            ) : (
              <div
                className="w-7 h-7 rounded-lg text-white flex items-center justify-center font-black text-[11px] shrink-0"
                style={{ backgroundColor: s.theme_config.primaryColor || '#4F46E5' }}
              >
                KP
              </div>
            )}
            <div className="min-w-0">
              <div className="font-extrabold text-slate-800 dark:text-slate-100 truncate">
                {s.site_name_th}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {s.organization_name_th}
                {s.director_name_th ? ` · ผู้อำนวยการ: ${s.director_name_th}` : ''}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {f.externalLinks.slice(0, 2).map((lnk, idx) => (
              <a
                key={`${lnk.url}-${idx}`}
                href={lnk.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-[11px] font-semibold text-slate-600 dark:text-slate-300 transition"
              >
                <Globe className="w-3 h-3 text-amber-500" />
                <span className="truncate max-w-[180px]">{lnk.label}</span>
              </a>
            ))}
          </div>
        </div>

        {credit.showCredit && (
          <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>{credit.prefixText}</span>
              {credit.authorUrl ? (
                <a
                  href={credit.authorUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-extrabold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  {credit.authorName}
                </a>
              ) : (
                <strong className="font-extrabold text-slate-800 dark:text-slate-100">
                  {credit.authorName}
                </strong>
              )}
              {credit.authorRole && <span>({credit.authorRole})</span>}
            </div>
            <div className="flex items-center gap-2">
              <span>{credit.copyrightText}</span>
              {credit.systemVersion && (
                <span className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-mono font-bold text-[10px]">
                  {credit.systemVersion}
                </span>
              )}
            </div>
          </div>
        )}
      </footer>
    );
  }

  return (
    <footer className="mt-10 rounded-[28px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
      <div className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 text-xs">
        {/* Column 1: Brand & About */}
        <div className="md:col-span-5 space-y-3">
          <div className="flex items-center gap-3">
            {s.logo_light_url ? (
              <img
                src={s.logo_light_url}
                alt={s.site_name_th}
                className="w-11 h-11 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
            ) : (
              <div
                className="w-11 h-11 rounded-2xl text-white flex items-center justify-center font-black text-base shadow-sm shrink-0"
                style={{
                  background: `linear-gradient(135deg, ${s.theme_config.primaryColor || '#4F46E5'}, ${s.theme_config.accentColor || '#FF5200'})`,
                }}
              >
                KP
              </div>
            )}
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                {s.site_name_th}
              </h3>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {s.organization_name_th}
              </p>
            </div>
          </div>

          {f.aboutText && (
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{f.aboutText}</p>
          )}

          {s.director_name_th && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold text-[11px]">
              ผู้อำนวยการสถานศึกษา: {s.director_name_th}
            </div>
          )}

          {socials.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {socials.map((soc) => (
                <a
                  key={soc.key}
                  href={soc.url}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white font-bold text-[11px] transition"
                >
                  {soc.label}
                </a>
              ))}
            </div>
          )}
        </div>

        {/* Column 2: Contact Info */}
        <div className="md:col-span-4 space-y-2.5">
          <h4 className="font-extrabold text-slate-900 dark:text-white text-sm">ข้อมูลติดต่อสถานศึกษา</h4>
          {f.address && (
            <div className="flex items-start gap-2 text-slate-600 dark:text-slate-300">
              <MapPin className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <span>{f.address}</span>
            </div>
          )}
          {f.phone && (
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <Phone className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>{f.phone}</span>
            </div>
          )}
          {f.email && (
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <Mail className="w-4 h-4 text-indigo-500 shrink-0" />
              <span>{f.email}</span>
            </div>
          )}
          {f.googleMapsUrl && (
            <a
              href={f.googleMapsUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400 font-bold hover:underline pt-1"
            >
              <ExternalLink className="w-3.5 h-3.5" /> เปิดแผนที่ Google Maps
            </a>
          )}
        </div>

        {/* Column 3: Official External Links */}
        <div className="md:col-span-3 space-y-2.5">
          <h4 className="font-extrabold text-slate-900 dark:text-white text-sm">หน่วยงานต้นสังกัด & ลิงก์ด่วน</h4>
          <ul className="space-y-2">
            {f.externalLinks.map((lnk, idx) => (
              <li key={`${lnk.url}-${idx}`}>
                <a
                  href={lnk.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400 font-semibold transition"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 text-amber-500" />
                  <span>{lnk.label}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Author / Developer Credits Bar */}
      {credit.showCredit && (
        <div
          className="px-6 py-3.5 text-white text-xs flex flex-wrap items-center justify-between gap-2"
          style={{
            background: `linear-gradient(90deg, ${s.theme_config.primaryColor || '#4F46E5'}, ${s.theme_config.accentColor || '#FF5200'})`,
          }}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span className="text-white/90">{credit.prefixText}</span>
            {credit.authorUrl ? (
              <a
                href={credit.authorUrl}
                target="_blank"
                rel="noreferrer"
                className="font-extrabold underline decoration-white/60 hover:decoration-white"
              >
                {credit.authorName}
              </a>
            ) : (
              <strong className="font-extrabold">{credit.authorName}</strong>
            )}
            {credit.authorRole && (
              <span className="text-white/85">· {credit.authorRole}</span>
            )}
          </div>
          <div className="flex items-center gap-2 text-[11px] text-white/90">
            <span>{credit.copyrightText}</span>
            {credit.systemVersion && (
              <span className="px-2 py-0.5 rounded-full bg-white/20 font-mono font-bold">
                {credit.systemVersion}
              </span>
            )}
          </div>
        </div>
      )}
    </footer>
  );
};
