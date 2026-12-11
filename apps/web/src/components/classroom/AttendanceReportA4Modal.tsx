import React, { useMemo, useRef, useState } from 'react';
import {
  Brain,
  FileDown,
  FileText,
  Loader2,
  Printer,
  Users,
  X,
} from 'lucide-react';
import { downloadGenuineDocxFromHtml } from '../../lib/apiClient';
import { generateA4PdfFromIframe, OFFICIAL_TH_SARABUN_FONT_CSS, triggerBlobDownload } from '../../lib/pdfGenerator';
import {
  buildMiRadarSvgMarkup,
  type StudentMiAnalysisDto,
} from './MultipleIntelligencesModal';
import {
  loadSavedReportTemplateConfig,
  ReportTemplateSettingsPanel,
  resolveEffectiveReportDateThai,
  type ReportTemplateConfig,
} from '../common/ReportTemplateSettingsPanel';

export interface AttendanceHubSubjectCardDto {
  canonical_key: string;
  subject_code: string;
  subject_name: string;
  grade_level: string;
  room_number: string;
  learning_area: string;
  color_key: string;
  icon_category: string;
  teacher_user_id: string;
  teacher_name: string;
  slot_count: number;
  hours_per_week: number;
  schedule_labels: string[];
  schedule_days: number[];
  slot_ids: string[];
  primary_slot_id: string;
  linked_academic_doc_id: string | null;
  linked_doc_title: string | null;
  student_count: number;
  sessions_count: number;
  present_count: number;
  late_count: number;
  sick_count: number;
  personal_count: number;
  absent_count: number;
  attendance_rate_pct: number;
  alert_students_count: number;
  warning_students_count: number;
  latest_session_date: string | null;
  recent_sessions: Array<{
    date: string;
    hours: number;
    present: number;
    late: number;
    sick: number;
    personal: number;
    absent: number;
  }>;
}

export interface AttendanceHubPayloadDto {
  ok: boolean;
  school: {
    schoolName: string;
    schoolCode: string;
    affiliation: string;
    directorName: string;
    academicHeadName: string;
  };
  activeTerm: { academic_year: string; semester: string };
  availableTerms: Array<{
    academic_year: string;
    semester: string;
    slot_count: number;
    doc_count: number;
  }>;
  selectedTeacherId: string;
  selectedTeacherName: string;
  isAdmin: boolean;
  teachers: Array<{
    id: string;
    fullName: string;
    position: string;
    role: string;
    slotCount: number;
  }>;
  threshold: number;
  subjects: AttendanceHubSubjectCardDto[];
  dashboard: {
    kpis: {
      totalSubjects: number;
      totalStudentsTracked: number;
      totalSessionsRecorded: number;
      overallAttendancePct: number;
      presentCount: number;
      lateCount: number;
      sickCount: number;
      personalCount: number;
      absentCount: number;
      criticalAbsentCount: number;
      warningAbsentCount: number;
      msRiskCount: number;
    };
    bySubject: Array<{
      canonical_key: string;
      subject_code: string;
      subject_name: string;
      grade_level: string;
      color_key: string;
      sessions_count: number;
      attendance_rate_pct: number;
      absent_count: number;
      alert_students_count: number;
    }>;
    byGrade: Array<{
      grade_level: string;
      subject_count: number;
      student_count: number;
      sessions_count: number;
      absent_count: number;
      alert_count: number;
      warning_count: number;
      attendance_rate_pct: number;
    }>;
    dailyTrend: Array<{
      date: string;
      presentPct: number;
      absentPct: number;
      present: number;
      late: number;
      sick: number;
      personal: number;
      absent: number;
      total: number;
    }>;
  };
  alerts: StudentMiAnalysisDto[];
  watchlist: StudentMiAnalysisDto[];
  allStudentStats: StudentMiAnalysisDto[];
}

export type AttendanceReportMode = 'SUMMARY_AND_ALERTS' | 'SUBJECT_LEDGER' | 'INDIVIDUAL_MI';

function esc(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toThaiNum(val: string | number): string {
  const map = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙'];
  return String(val).replace(/[0-9]/g, (d) => map[Number(d)] ?? d);
}

function formatThaiDateNow(): string {
  const d = new Date();
  const months = [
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
  return `${toThaiNum(d.getDate())} ${months[d.getMonth()]} พ.ศ. ${toThaiNum(d.getFullYear() + 543)}`;
}

function buildSubjectBarSvg(
  subjects: AttendanceHubPayloadDto['dashboard']['bySubject']
): string {
  const top = subjects.slice(0, 8);
  if (top.length === 0) return '';
  const w = 640;
  const barH = 22;
  const gap = 8;
  const h = top.length * (barH + gap) + 18;
  const rows = top
    .map((s, idx) => {
      const y = 8 + idx * (barH + gap);
      const pct = Math.max(0, Math.min(100, s.attendance_rate_pct));
      const fillW = Math.round((pct / 100) * 340);
      const barColor = pct >= 90 ? '#059669' : pct >= 80 ? '#d97706' : '#dc2626';
      const label = `${s.subject_name.slice(0, 22)} (${s.grade_level})`;
      return (
        `<text x="4" y="${y + 15}" font-size="11.5" font-weight="700" fill="#1e293b">${esc(label)}</text>` +
        `<rect x="215" y="${y + 3}" width="340" height="16" rx="4" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="0.6" />` +
        `<rect x="215" y="${y + 3}" width="${fillW}" height="16" rx="4" fill="${barColor}" />` +
        `<text x="564" y="${y + 15}" font-size="11.5" font-weight="700" fill="${barColor}">${toThaiNum(pct)}% (ขาด ${toThaiNum(s.absent_count)})</text>`
      );
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" style="display:block;max-height:240px;">${rows}</svg>`;
}

export function buildAttendanceReportA4Html(params: {
  hub: AttendanceHubPayloadDto;
  mode: AttendanceReportMode;
  selectedSubjectKey: string;
  selectedStudentKey: string;
  forWord?: boolean;
}): string {
  const { hub, mode, selectedSubjectKey, selectedStudentKey, forWord = false } = params;
  const { school, activeTerm, dashboard, subjects, alerts, allStudentStats, threshold } = hub;
  const termText = `ภาคเรียนที่ ${toThaiNum(activeTerm.semester)} ปีการศึกษา ${toThaiNum(activeTerm.academic_year)}`;
  const todayTh = formatThaiDateNow();
  const dirLine = school.directorName
    ? `(${esc(school.directorName)})`
    : '(...........................................)';
  const headLine = school.academicHeadName
    ? `(${esc(school.academicHeadName)})`
    : '(...........................................)';

  const sigBlock = `
    <table class="sig-table">
      <tr>
        <td>
          ลงชื่อ ...........................................<br/>
          (${esc(hub.selectedTeacherName === 'ทุกครูผู้สอนในโรงเรียน' ? 'ครูประจำวิชา / ครูประจำชั้น' : hub.selectedTeacherName)})<br/>
          ผู้รายงานข้อมูล
        </td>
        <td>
          ลงชื่อ ...........................................<br/>
          ${headLine}<br/>
          หัวหน้าฝ่ายวิชาการ
        </td>
        <td>
          ลงชื่อ ...........................................<br/>
          ${dirLine}<br/>
          ผู้อำนวยการ${esc(school.schoolName)}
        </td>
      </tr>
    </table>`;

  const pagesHtml: string[] = [];

  if (mode === 'SUMMARY_AND_ALERTS') {
    const subjRows =
      subjects.length > 0
        ? subjects
            .map(
              (s, idx) => `
            <tr>
              <td class="c">${toThaiNum(idx + 1)}</td>
              <td><b>${esc(s.subject_name)}</b><br/><span class="muted">${esc(s.subject_code || '-')} · ${esc(s.schedule_labels.join(', ') || '-')}</span></td>
              <td class="c">${esc(s.grade_level)}</td>
              <td class="c">${toThaiNum(s.sessions_count)}</td>
              <td class="c">${toThaiNum(s.present_count + s.late_count)}</td>
              <td class="c">${toThaiNum(s.sick_count + s.personal_count)}</td>
              <td class="c ${s.absent_count > 0 ? 'danger-txt' : ''}">${toThaiNum(s.absent_count)}</td>
              <td class="c"><b>${toThaiNum(s.attendance_rate_pct)}%</b></td>
            </tr>`
            )
            .join('')
        : `<tr><td colspan="8" class="c muted">ยังไม่มีรายวิชาในตารางสอนภาคเรียนนี้</td></tr>`;

    pagesHtml.push(`
      <div class="a4-page" data-orientation="portrait">
        <div>
          <div class="doc-header">
            <div class="doc-title">รายงานสรุปสถิติการมาเรียน เวลาเรียน และระบบเฝ้าระวังนักเรียน</div>
            <div class="doc-sub">${esc(school.schoolName)} (รหัส สพฐ. ${toThaiNum(school.schoolCode)}) · ${esc(school.affiliation)}</div>
            <div class="doc-meta-line">${termText} · ผู้สอน/ขอบเขต: ${esc(hub.selectedTeacherName)} · ข้อมูล ณ วันที่ ${todayTh}</div>
          </div>

          <table class="kpi-grid">
            <tr>
              <td><div class="kpi-lbl">รายวิชาในตารางสอน</div><div class="kpi-val">${toThaiNum(dashboard.kpis.totalSubjects)} วิชา</div></td>
              <td><div class="kpi-lbl">คาบที่เช็คชื่อแล้ว</div><div class="kpi-val">${toThaiNum(dashboard.kpis.totalSessionsRecorded)} คาบ</div></td>
              <td><div class="kpi-lbl">อัตราการมาเรียนรวม</div><div class="kpi-val ok-txt">${toThaiNum(dashboard.kpis.overallAttendancePct)}%</div></td>
              <td><div class="kpi-lbl">ขาดเรียนรวมทั้งหมด</div><div class="kpi-val danger-txt">${toThaiNum(dashboard.kpis.absentCount)} ครั้ง</div></td>
              <td><div class="kpi-lbl">แจ้งเตือนขาดเกิน ${toThaiNum(threshold)} ครั้ง</div><div class="kpi-val danger-txt">${toThaiNum(dashboard.kpis.criticalAbsentCount)} คน</div></td>
            </tr>
          </table>

          <h2 class="sec-h">๑. ตารางสรุปเวลาเรียนแยกรายวิชาตามตารางสอน (${toThaiNum(subjects.length)} รายวิชา)</h2>
          <table class="std-table">
            <thead>
              <tr>
                <th style="width:6%;">ที่</th>
                <th style="width:36%;">รายวิชา / คาบตามตารางสอน</th>
                <th style="width:9%;">ชั้น</th>
                <th style="width:9%;">เช็คชื่อ(คาบ)</th>
                <th style="width:10%;">มา/สาย</th>
                <th style="width:10%;">ป่วย/ลากิจ</th>
                <th style="width:9%;">ขาด</th>
                <th style="width:11%;">ร้อยละ</th>
              </tr>
            </thead>
            <tbody>${subjRows}</tbody>
          </table>

          ${
            !forWord && dashboard.bySubject.length > 0
              ? `<h2 class="sec-h">๒. แผนภูมิเปรียบเทียบอัตราการมาเรียนรายวิชา</h2>
                 <div class="chart-box">${buildSubjectBarSvg(dashboard.bySubject)}</div>`
              : ''
          }
        </div>
        <div class="page-foot">หน้า ๑ · ระบบสารสนเทศ KRUPOCK.COM (${esc(school.schoolName)})</div>
      </div>
    `);

    const alertList = alerts.length > 0 ? alerts : hub.watchlist.slice(0, 8);
    const alertHeading =
      alerts.length > 0
        ? `๓. รายชื่อนักเรียนแจ้งเตือนอัตโนมัติ (ขาดเรียนเกิน ${toThaiNum(threshold)} ครั้ง · จำนวน ${toThaiNum(alerts.length)} คน) พร้อมผลวิเคราะห์พหุปัญญา ๘ ด้าน`
        : `๓. รายชื่อนักเรียนกลุ่มเฝ้าระวังเวลาเรียน (ไม่พบนักเรียนขาดเรียนเกิน ${toThaiNum(threshold)} ครั้ง)`;

    const alertRows =
      alertList.length > 0
        ? alertList
            .map(
              (st, idx) => `
            <tr>
              <td class="c">${toThaiNum(idx + 1)}</td>
              <td><b>${esc(st.fullName)}</b><br/><span class="muted">ชั้น ${esc(st.gradeLevel)} · รหัส ${esc(st.studentCode)}</span></td>
              <td class="c danger-txt"><b>${toThaiNum(st.attendance.absentCount)}</b></td>
              <td class="c">${toThaiNum(st.attendance.attendancePct)}%${st.attendance.msRisk ? '<br/><span class="danger-txt">เสี่ยง มส</span>' : ''}</td>
              <td>${st.topIntelligences.map((m, i) => `${toThaiNum(i + 1)}. ${esc(m.shortTh)} (${toThaiNum(m.score)}%)`).join('<br/>')}</td>
              <td>${esc(st.miActionPlan[0]?.concreteActivity || '-')}</td>
            </tr>`
            )
            .join('')
        : `<tr><td colspan="6" class="c ok-txt">นักเรียนทุกคนในขอบเขตนี้มีเวลาเรียนอยู่ในเกณฑ์ปกติ (ไม่มีผู้ขาดเรียนเกิน ${toThaiNum(threshold)} ครั้ง)</td></tr>`;

    pagesHtml.push(`
      <div class="a4-page" data-orientation="portrait">
        <div>
          <h2 class="sec-h" style="margin-top:0;">${alertHeading}</h2>
          <table class="std-table">
            <thead>
              <tr>
                <th style="width:6%;">ที่</th>
                <th style="width:22%;">ชื่อ - สกุล / ชั้น</th>
                <th style="width:8%;">ขาด(ครั้ง)</th>
                <th style="width:11%;">เวลาเรียน</th>
                <th style="width:24%;">จุดแข็งพหุปัญญาเด่น ๓ ด้าน</th>
                <th style="width:29%;">แนวทางจัดกิจกรรมดึงดูดการมาเรียน</th>
              </tr>
            </thead>
            <tbody>${alertRows}</tbody>
          </table>

          <h2 class="sec-h">๔. สรุปสถิติการมาเรียนจำแนกตามระดับชั้น</h2>
          <table class="std-table">
            <thead>
              <tr>
                <th>ระดับชั้น</th>
                <th>จำนวนวิชา</th>
                <th>นักเรียน (คน)</th>
                <th>คาบที่เช็คชื่อ</th>
                <th>ขาดรวม (ครั้ง)</th>
                <th>แจ้งเตือน (&gt;${toThaiNum(threshold)} ครั้ง)</th>
                <th>อัตราการมาเรียน</th>
              </tr>
            </thead>
            <tbody>
              ${dashboard.byGrade
                .map(
                  (g) => `
                <tr>
                  <td class="c"><b>${esc(g.grade_level)}</b></td>
                  <td class="c">${toThaiNum(g.subject_count)}</td>
                  <td class="c">${toThaiNum(g.student_count)}</td>
                  <td class="c">${toThaiNum(g.sessions_count)}</td>
                  <td class="c ${g.absent_count > 0 ? 'danger-txt' : ''}">${toThaiNum(g.absent_count)}</td>
                  <td class="c ${g.alert_count > 0 ? 'danger-txt' : ''}"><b>${toThaiNum(g.alert_count)} คน</b></td>
                  <td class="c"><b>${toThaiNum(g.attendance_rate_pct)}%</b></td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
          ${sigBlock}
        </div>
        <div class="page-foot">หน้า ๒ · ระบบสารสนเทศ KRUPOCK.COM (${esc(school.schoolName)})</div>
      </div>
    `);
  } else if (mode === 'SUBJECT_LEDGER') {
    const subj =
      subjects.find((s) => s.canonical_key === selectedSubjectKey) || subjects[0] || null;
    const stuRows = subj
      ? allStudentStats
          .filter(
            (st) =>
              st.gradeLevel === subj.grade_level ||
              st.attendance.bySubject.some((b) => b.docId === subj.linked_academic_doc_id)
          )
          .sort((a, b) => a.studentNumber - b.studentNumber)
      : [];

    const rowsHtml =
      stuRows.length > 0
        ? stuRows
            .map((st, idx) => {
              const subStat = subj?.linked_academic_doc_id
                ? st.attendance.bySubject.find((b) => b.docId === subj.linked_academic_doc_id)
                : null;
              const present = subStat?.present ?? 0;
              const late = subStat?.late ?? 0;
              const sick = subStat?.sick ?? 0;
              const personal = subStat?.personal ?? 0;
              const absent = subStat?.absent ?? 0;
              const pct = subStat?.attendancePct ?? 100;
              const note =
                absent > threshold
                  ? `แจ้งเตือนขาด > ${threshold} ครั้ง (${st.topIntelligences[0]?.shortTh || ''})`
                  : pct < 80
                  ? 'เสี่ยง มส'
                  : 'ปกติ';
              return `
              <tr>
                <td class="c">${toThaiNum(st.studentNumber || idx + 1)}</td>
                <td class="c">${esc(st.studentCode)}</td>
                <td>${esc(st.fullName)}</td>
                <td class="c">${toThaiNum(present)}</td>
                <td class="c">${toThaiNum(late)}</td>
                <td class="c">${toThaiNum(sick)}</td>
                <td class="c">${toThaiNum(personal)}</td>
                <td class="c ${absent > threshold ? 'danger-txt' : ''}"><b>${toThaiNum(absent)}</b></td>
                <td class="c"><b>${toThaiNum(pct)}%</b></td>
                <td>${esc(note)}</td>
              </tr>`;
            })
            .join('')
        : `<tr><td colspan="10" class="c muted">ยังไม่มีข้อมูลรายชื่อนักเรียนในรายวิชานี้</td></tr>`;

    pagesHtml.push(`
      <div class="a4-page" data-orientation="portrait">
        <div>
          <div class="doc-header">
            <div class="doc-title">ทะเบียนสรุปเวลาเรียนและการเช็คชื่อรายวิชา</div>
            <div class="doc-sub">${esc(school.schoolName)} · ${esc(school.affiliation)}</div>
            <div class="doc-meta-line">
              รายวิชา: <b>${esc(subj?.subject_name || '-')} (${esc(subj?.subject_code || '-')})</b> · ชั้น ${esc(subj?.grade_level || '-')} · ${termText} · เช็คชื่อแล้ว ${toThaiNum(subj?.sessions_count ?? 0)} คาบ
            </div>
          </div>

          <table class="std-table">
            <thead>
              <tr>
                <th style="width:6%;">เลขที่</th>
                <th style="width:11%;">รหัสประจำตัว</th>
                <th style="width:27%;">ชื่อ - สกุล</th>
                <th style="width:7%;">มา</th>
                <th style="width:7%;">สาย</th>
                <th style="width:7%;">ป่วย</th>
                <th style="width:7%;">ลากิจ</th>
                <th style="width:7%;">ขาด</th>
                <th style="width:9%;">ร้อยละ</th>
                <th style="width:12%;">สถานะ</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
          ${sigBlock}
        </div>
        <div class="page-foot">พิมพ์ ณ วันที่ ${todayTh} · ระบบสารสนเทศ KRUPOCK.COM</div>
      </div>
    `);
  } else {
    // INDIVIDUAL_MI: Individual Student Multiple Intelligences Analysis A4 Report
    const stu =
      allStudentStats.find((s) => s.studentKey === selectedStudentKey) ||
      alerts[0] ||
      allStudentStats[0] ||
      null;

    if (stu) {
      const radarSvg = buildMiRadarSvgMarkup(stu.multipleIntelligences, 240);
      pagesHtml.push(`
        <div class="a4-page" data-orientation="portrait">
          <div>
            <div class="doc-header">
              <div class="doc-title">แบบรายงานการวิเคราะห์ผู้เรียนรายบุคคลตามแนวคิดพหุปัญญา ๘ ด้าน</div>
              <div class="doc-sub">${esc(school.schoolName)} (รหัส สพฐ. ${toThaiNum(school.schoolCode)}) · ${esc(school.affiliation)}</div>
              <div class="doc-meta-line">${termText} · จัดทำเพื่อดูแลช่วยเหลือนักเรียนและส่งเสริมการมาเรียน · ณ วันที่ ${todayTh}</div>
            </div>

            <div class="info-banner">
              <div><b>ชื่อ-สกุล:</b> ${esc(stu.fullName)} &nbsp;&nbsp; <b>ชั้น:</b> ${esc(stu.gradeLevel)} (เลขที่ ${toThaiNum(stu.studentNumber)}) &nbsp;&nbsp; <b>รหัสประจำตัว:</b> ${esc(stu.studentCode)}</div>
              <div><b>สถิติเวลาเรียน:</b> มา ${toThaiNum(stu.attendance.presentCount)} · สาย ${toThaiNum(stu.attendance.lateCount)} · ป่วย/ลา ${toThaiNum(stu.attendance.sickCount + stu.attendance.personalCount)} · <span class="danger-txt"><b>ขาด ${toThaiNum(stu.attendance.absentCount)} ครั้ง</b></span> · ร้อยละเวลาเรียน <b>${toThaiNum(stu.attendance.attendancePct)}%</b></div>
              <div><b>บริบทครอบครัว (GIS/SDQ):</b> หมู่บ้าน ${esc(stu.signals.homeVisit.villageName)} · พักกับ ${esc(stu.signals.homeVisit.livingWith)} · SDQ: <b>${esc(stu.signals.homeVisit.sdqRiskLevel)}</b> · ผู้ปกครอง: ${esc(stu.guardianName || '-')} ${esc(stu.guardianPhone ? `(${stu.guardianPhone})` : '')}</div>
            </div>

            <table class="split-tbl">
              <tr>
                <td style="width:44%;vertical-align:middle;text-align:center;">
                  <div style="font-weight:700;font-size:15pt;margin-bottom:4pt;">แผนภูมิพหุปัญญา ๘ ด้าน (Howard Gardner)</div>
                  ${forWord ? '<div class="muted">(ดูคะแนนรายด้านในตารางด้านขวา)</div>' : radarSvg}
                </td>
                <td style="width:56%;vertical-align:top;">
                  <table class="std-table" style="margin-top:0;">
                    <thead>
                      <tr>
                        <th style="width:48%;">ด้านพหุปัญญา</th>
                        <th style="width:20%;">คะแนน</th>
                        <th style="width:32%;">ระดับศักยภาพ</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${stu.multipleIntelligences
                        .map(
                          (m) => `
                        <tr>
                          <td><b>${esc(m.labelTh)}</b></td>
                          <td class="c"><b>${toThaiNum(m.score)}%</b></td>
                          <td class="c">${esc(m.levelTh)}</td>
                        </tr>`
                        )
                        .join('')}
                    </tbody>
                  </table>
                </td>
              </tr>
            </table>

            <h2 class="sec-h">๑. บทสรุปผลการวิเคราะห์และปัจจัยเสี่ยงจากการเชื่อมโยงข้อมูลในระบบ</h2>
            <p class="body-p">${esc(stu.executiveSummaryTh)}</p>
            <ul class="bullet-list">
              ${stu.riskFactors.map((r) => `<li>${esc(r)}</li>`).join('')}
            </ul>

            <h2 class="sec-h">๒. แผนจัดกิจกรรมส่งเสริมพัฒนาการและดึงดูดการมาเรียนตามจุดแข็งพหุปัญญา</h2>
            <table class="std-table">
              <thead>
                <tr>
                  <th style="width:26%;">จุดแข็งพหุปัญญา</th>
                  <th style="width:44%;">กิจกรรมและบทบาทแนะนำในห้องเรียน</th>
                  <th style="width:30%;">ผลที่คาดว่าจะได้รับ</th>
                </tr>
              </thead>
              <tbody>
                ${stu.miActionPlan
                  .map(
                    (p) => `
                  <tr>
                    <td><b>${esc(p.intelligenceLabel)}</b></td>
                    <td>${esc(p.concreteActivity)}</td>
                    <td>${esc(p.expectedOutcome)}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>

            <h2 class="sec-h">๓. แนวทางติดตามดูแลร่วมกับผู้ปกครองและครูประจำชั้น</h2>
            <ol class="bullet-list">
              ${stu.homeroomChecklist.map((c) => `<li>${esc(c)}</li>`).join('')}
            </ol>

            ${sigBlock}
          </div>
          <div class="page-foot">แบบวิเคราะห์ผู้เรียนพหุปัญญา ๘ ด้าน · โรงเรียนบ้านหาดเค็ด (KRUPOCK.COM)</div>
        </div>
      `);
    }
  }

  const wordNs = forWord
    ? 'xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"'
    : '';

  return `<!DOCTYPE html>
<html lang="th" ${wordNs}>
<head>
  <meta charset="utf-8" />
  <title>รายงานสถิติการมาเรียนและพหุปัญญา — ${esc(school.schoolName)}</title>
  <style>
    ${forWord ? '' : OFFICIAL_TH_SARABUN_FONT_CSS}
    @page { size: A4 portrait; margin: 12mm 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "TH Sarabun New", "TH SarabunPSK", sans-serif;
      font-size: 16pt;
      line-height: 1.32;
      color: #111827;
      margin: 0;
      padding: ${forWord ? '0' : '14px'};
      background: ${forWord ? '#ffffff' : '#e2e8f0'};
    }
    .a4-page {
      background: #ffffff;
      ${
        forWord
          ? 'width: 100%; page-break-after: always;'
          : 'width: 210mm; min-height: 297mm; margin: 0 auto 16px; padding: 12mm 14mm; box-shadow: 0 8px 26px rgba(15,23,42,0.16);'
      }
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .doc-header { text-align: center; border-bottom: 1.5pt solid #1e293b; padding-bottom: 6pt; margin-bottom: 8pt; }
    .doc-title { font-size: 18pt; font-weight: 700; color: #0f172a; line-height: 1.2; }
    .doc-sub { font-size: 16pt; font-weight: 700; color: #1e293b; }
    .doc-meta-line { font-size: 14.5pt; color: #334155; margin-top: 2pt; }
    h2.sec-h { font-size: 16.5pt; font-weight: 700; color: #0f172a; margin: 9pt 0 4pt; border-left: 3.5pt solid #4f46e5; padding-left: 6pt; }
    table.kpi-grid { width: 100%; border-collapse: separate; border-spacing: 4pt; margin: 4pt 0 6pt; }
    table.kpi-grid td { border: 0.8pt solid #cbd5e1; background: #f8fafc; border-radius: 4pt; text-align: center; padding: 4pt 3pt; width: 20%; }
    .kpi-lbl { font-size: 12.5pt; color: #475569; }
    .kpi-val { font-size: 16.5pt; font-weight: 700; color: #0f172a; }
    table.std-table { width: 100%; border-collapse: collapse; margin-top: 4pt; font-size: 14.5pt; }
    table.std-table th, table.std-table td { border: 0.75pt solid #475569; padding: 3pt 5pt; vertical-align: top; }
    table.std-table thead th { background: #e2e8f0; font-weight: 700; text-align: center; color: #0f172a; }
    table.split-tbl { width: 100%; border-collapse: collapse; margin-top: 6pt; }
    table.split-tbl > tbody > tr > td { border: 0.75pt solid #cbd5e1; padding: 6pt; }
    .info-banner { background: #f8fafc; border: 0.9pt solid #94a3b8; border-radius: 5pt; padding: 6pt 9pt; font-size: 14.5pt; line-height: 1.35; }
    .chart-box { border: 0.8pt solid #cbd5e1; border-radius: 5pt; padding: 6pt 8pt; background: #ffffff; }
    .body-p { margin: 2pt 0 4pt; text-indent: 18pt; font-size: 15pt; }
    .bullet-list { margin: 2pt 0 4pt; padding-left: 18pt; font-size: 14.5pt; }
    .bullet-list li { margin-bottom: 2pt; }
    .c { text-align: center; }
    .muted { font-size: 12.5pt; color: #475569; }
    .danger-txt { color: #b91c1c; }
    .ok-txt { color: #047857; }
    table.sig-table { width: 100%; border-collapse: collapse; margin-top: 16pt; }
    table.sig-table td { width: 33.33%; text-align: center; vertical-align: top; font-size: 14.5pt; line-height: 1.35; padding: 4pt; border: none; }
    .page-foot { text-align: right; font-size: 12pt; color: #64748b; border-top: 0.5pt solid #cbd5e1; padding-top: 3pt; margin-top: 8pt; }
    @media print {
      body { background: #fff !important; padding: 0 !important; }
      .a4-page { box-shadow: none !important; margin: 0 !important; page-break-after: always; }
    }
  </style>
</head>
<body data-orientation="portrait">
  ${pagesHtml.join('\n')}
</body>
</html>`;
}

interface AttendanceReportA4ModalProps {
  open: boolean;
  hub: AttendanceHubPayloadDto | null;
  initialMode?: AttendanceReportMode;
  initialSubjectKey?: string;
  initialStudentKey?: string;
  onClose: () => void;
  onToast?: (msg: string) => void;
}

export const AttendanceReportA4Modal: React.FC<AttendanceReportA4ModalProps> = ({
  open,
  hub,
  initialMode = 'SUMMARY_AND_ALERTS',
  initialSubjectKey = '',
  initialStudentKey = '',
  onClose,
  onToast,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [mode, setMode] = useState<AttendanceReportMode>(initialMode);
  const [subjectKey, setSubjectKey] = useState(initialSubjectKey);
  const [studentKey, setStudentKey] = useState(initialStudentKey);
  const [pdfBusy, setPdfBusy] = useState(false);

  const [tpl, setTpl] = useState<ReportTemplateConfig>(() =>
    loadSavedReportTemplateConfig('attendance_report', {
      schoolName: hub?.school.schoolName || 'โรงเรียนบ้านหาดเค็ด',
      affiliation: hub?.school.affiliation || 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
      teacherName: hub?.selectedTeacherName || '',
      teacherPosition: 'ครูผู้สอน / ครูประจำชั้น',
      directorName: hub?.school.directorName || '',
      directorPosition: 'ผู้อำนวยการสถานศึกษา',
      showDirectorSign: true,
      showReportDate: true,
    })
  );

  React.useEffect(() => {
    if (!open || !hub) return;
    setMode(initialMode);
    setSubjectKey(initialSubjectKey || hub.subjects[0]?.canonical_key || '');
    setStudentKey(
      initialStudentKey ||
        hub.alerts[0]?.studentKey ||
        hub.allStudentStats[0]?.studentKey ||
        ''
    );
    setTpl((prev) => ({
      ...prev,
      schoolName: prev.schoolName || hub.school.schoolName,
      affiliation: prev.affiliation || hub.school.affiliation,
      teacherName: prev.teacherName || hub.selectedTeacherName,
      directorName: prev.directorName || hub.school.directorName,
    }));
  }, [open, hub, initialMode, initialSubjectKey, initialStudentKey]);

  const effectiveHub = useMemo<AttendanceHubPayloadDto | null>(() => {
    if (!hub) return null;
    return {
      ...hub,
      selectedTeacherName: tpl.teacherName.trim() || hub.selectedTeacherName,
      school: {
        ...hub.school,
        schoolName: tpl.schoolName.trim() || hub.school.schoolName,
        affiliation: tpl.affiliation.trim() || hub.school.affiliation,
        directorName: tpl.directorName.trim() || hub.school.directorName,
      },
    };
  }, [hub, tpl]);

  const applyHeaderFooterDateToHtml = (rawHtml: string): string => {
    const effDate = resolveEffectiveReportDateThai(tpl);
    let out = rawHtml;
    if (tpl.headerText.trim()) {
      out = out.replace(
        /<div class="doc-title">[^<]*<\/div>/,
        `<div class="doc-title">${tpl.headerText.trim().replace(/</g, '&lt;')}</div>`
      );
    }
    const footerParts: string[] = [];
    if (tpl.footerText.trim()) footerParts.push(tpl.footerText.trim().replace(/</g, '&lt;'));
    if (tpl.showReportDate && effDate) footerParts.push(`วันที่ออกรายงาน: ${effDate}`);
    if (footerParts.length > 0) {
      out = out.replace(
        /<div class="page-foot">/g,
        `<div class="page-foot">${footerParts.join(' · ')} · `
      );
    }
    return out;
  };

  const previewHtml = useMemo(() => {
    if (!effectiveHub) return '';
    return applyHeaderFooterDateToHtml(
      buildAttendanceReportA4Html({
        hub: effectiveHub,
        mode,
        selectedSubjectKey: subjectKey,
        selectedStudentKey: studentKey,
        forWord: false,
      })
    );
  }, [effectiveHub, mode, subjectKey, studentKey, tpl]);

  if (!open || !hub) return null;

  const baseName = `รายงานสถิติการมาเรียน_${hub.activeTerm.semester}_${hub.activeTerm.academic_year}`;

  const handleDownloadPdf = async () => {
    if (!iframeRef.current) return;
    setPdfBusy(true);
    try {
      const res = await generateA4PdfFromIframe(iframeRef.current, `${baseName}.pdf`);
      triggerBlobDownload(res.blob, `${baseName}.pdf`);
      onToast?.(`ดาวน์โหลดรายงานเวลาเรียนและพหุปัญญา PDF (${res.pageCount} หน้า A4) เรียบร้อย!`);
    } catch (e) {
      onToast?.(e instanceof Error ? e.message : 'สร้างไฟล์ PDF ไม่สำเร็จ');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleDownloadWord = async () => {
    if (!effectiveHub) return;
    const html = applyHeaderFooterDateToHtml(
      buildAttendanceReportA4Html({
        hub: effectiveHub,
        mode,
        selectedSubjectKey: subjectKey,
        selectedStudentKey: studentKey,
        forWord: true,
      })
    );
    try {
      await downloadGenuineDocxFromHtml(html, baseName, 'portrait');
      onToast?.('ดาวน์โหลดรายงาน Word (.docx · TH Sarabun A4) เรียบร้อย!');
    } catch (e) {
      onToast?.(e instanceof Error ? e.message : 'สร้างไฟล์ Word ไม่สำเร็จ');
    }
  };

  const handlePrint = () => {
    const win = iframeRef.current?.contentWindow;
    if (win) {
      win.focus();
      win.print();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-6xl h-[93vh] rounded-[28px] bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col animate-popup-spring text-xs"
      >
        {/* Top Header */}
        <div className="px-5 py-3.5 bg-gradient-to-r from-indigo-800 via-blue-700 to-teal-700 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div>
            <div className="text-[11px] font-black text-amber-200">
              รายงานมาตรฐานราชการ สพฐ. · กระดาษ A4 แนวตั้ง · ฟอนต์ TH Sarabun 16/18pt
            </div>
            <h3 className="text-sm sm:text-base font-black">
              ออกรายงานสถิติการมาเรียน เวลาเรียน และวิเคราะห์พหุปัญญา 8 ด้าน
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={pdfBusy}
              onClick={() => void handleDownloadPdf()}
              className="px-4 py-2 rounded-full bg-rose-500 hover:bg-rose-400 text-white font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60"
            >
              {pdfBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
              <span>{pdfBusy ? 'กำลังสร้าง PDF...' : 'ดาวน์โหลด PDF (.pdf)'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadWord()}
              className="px-4 py-2 rounded-full bg-sky-500 hover:bg-sky-400 text-white font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" /> Word (.docx)
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> สั่งพิมพ์ A4
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mode & Filter Bar */}
        <div className="px-5 py-2.5 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMode('SUMMARY_AND_ALERTS')}
              className={`px-3.5 py-1.5 rounded-full font-black cursor-pointer transition inline-flex items-center gap-1.5 ${
                mode === 'SUMMARY_AND_ALERTS'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Users className="w-3.5 h-3.5" /> 1. สรุปรวมทุกรายวิชา &amp; เด็กขาดเกิน {hub.threshold} ครั้ง
            </button>
            <button
              type="button"
              onClick={() => setMode('SUBJECT_LEDGER')}
              className={`px-3.5 py-1.5 rounded-full font-black cursor-pointer transition ${
                mode === 'SUBJECT_LEDGER'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              2. ทะเบียนเวลาเรียนรายวิชา
            </button>
            <button
              type="button"
              onClick={() => setMode('INDIVIDUAL_MI')}
              className={`px-3.5 py-1.5 rounded-full font-black cursor-pointer transition inline-flex items-center gap-1.5 ${
                mode === 'INDIVIDUAL_MI'
                  ? 'bg-violet-600 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Brain className="w-3.5 h-3.5" /> 3. วิเคราะห์พหุปัญญารายบุคคล
            </button>
          </div>

          {mode === 'SUBJECT_LEDGER' && hub.subjects.length > 0 && (
            <select
              value={subjectKey}
              onChange={(e) => setSubjectKey(e.target.value)}
              className="rounded-xl border border-emerald-300 bg-white dark:bg-slate-900 px-3 py-1.5 font-bold"
            >
              {hub.subjects.map((s) => (
                <option key={s.canonical_key} value={s.canonical_key}>
                  {s.subject_name} ({s.grade_level}) · เช็คแล้ว {s.sessions_count} คาบ
                </option>
              ))}
            </select>
          )}

          {mode === 'INDIVIDUAL_MI' && hub.allStudentStats.length > 0 && (
            <select
              value={studentKey}
              onChange={(e) => setStudentKey(e.target.value)}
              className="rounded-xl border border-violet-300 bg-white dark:bg-slate-900 px-3 py-1.5 font-bold max-w-xs"
            >
              {hub.allStudentStats.map((st) => (
                <option key={st.studentKey} value={st.studentKey}>
                  {st.attendance.isCriticalAlert ? '⚠️ ' : ''}
                  {st.fullName} ({st.gradeLevel}) — ขาด {st.attendance.absentCount} ครั้ง
                </option>
              ))}
            </select>
          )}
        </div>

        <ReportTemplateSettingsPanel
          value={tpl}
          onChange={setTpl}
          storageKey="attendance_report"
          teacherSuggestions={(hub.teachers || []).map((t) => t.fullName).filter(Boolean)}
          showCoverFields={false}
          onSavedToast={onToast}
        />

        {/* Live A4 Portrait Preview */}
        <div className="flex-1 bg-slate-200/80 dark:bg-slate-950 p-3 overflow-hidden">
          <iframe
            ref={iframeRef}
            title="ตัวอย่างรายงานสถิติการมาเรียน A4"
            srcDoc={previewHtml}
            className="w-full h-full rounded-xl bg-white border border-slate-300 shadow-inner"
          />
        </div>
      </div>
    </div>
  );
};
