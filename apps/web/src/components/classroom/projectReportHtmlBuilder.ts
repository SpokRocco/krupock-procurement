import { OFFICIAL_TH_SARABUN_FONT_CSS } from '../../lib/pdfGenerator';
import {
  computeProjectReportMetrics,
  PROBLEM_OPTIONS_Q11,
  PROJECT_EVAL_CRITERIA_10,
  SATISFACTION_CRITERIA_12,
  SUMMARY_IMPACT_CRITERIA_15,
  SUPERVISION_CRITERIA_13,
  type ProjectReportPayload,
} from './projectReportTypes';

function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtMoney(n: number): string {
  const num = Number(n || 0);
  return num.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function dotFill(val: string | undefined | null, minWidthPt = 80, center = false): string {
  const clean = (val || '').trim();
  const align = center ? 'text-align:center;' : '';
  return `<span class="dot" style="min-width:${minWidthPt}pt;${align}">${clean ? esc(clean) : '&nbsp;'}</span>`;
}

function chk(checked: boolean): string {
  return `<span class="chk-box">${checked ? '&#10004;' : '&nbsp;'}</span>`;
}

// Clean authentic Thai Royal Garuda silhouette SVG for Memo Header (when user hasn't uploaded custom Garuda)
const DEFAULT_GARUDA_SVG = `<svg viewBox="0 0 120 120" width="52" height="52" xmlns="http://www.w3.org/2000/svg" aria-label="ตราครุฑ">
  <g fill="#0f172a">
    <path d="M60 8c4 8 6 14 4 21-2 2-6 2-8 0-2-7 0-13 4-21z"/>
    <path d="M60 28c10 0 16 7 16 15 0 6-3 10-7 13 14-5 27-14 39-19-3 12-10 21-22 28 8 1 15 0 21-3-6 11-16 17-29 19 6 6 10 13 11 22-9-4-16-9-21-16-3 7-5 15-8 23-3-8-5-16-8-23-5 7-12 12-21 16 1-9 5-16 11-22-13-2-23-8-29-19 6 3 13 4 21 3-12-7-19-16-22-28 12 5 25 14 39 19-4-3-7-7-7-13 0-8 6-15 16-15z"/>
    <circle cx="60" cy="40" r="4.5" fill="#ffffff"/>
    <path d="M55 47h10l-5 8z" fill="#ffffff"/>
  </g>
</svg>`;

function scoreBucket(score: number): number {
  if (score >= 4.5) return 5;
  if (score >= 3.5) return 4;
  if (score >= 2.5) return 3;
  if (score >= 1.5) return 2;
  return 1;
}

/**
 * Generates the complete 100% OBEC-faithful Official A4 Portrait Project Implementation Report Book
 * matching ALL 12 official sections (Cover, Preface ก, TOC ข, Memo 1, Report Form 13-items 2,
 * Content & Budget & Eval Pt.1 3, Satisfaction 12-items & Summary 4, Appendix Photos 5,
 * Summary 45-pt 6, Supervision 65-pt 7, Progress 8, Project Evaluation 30-pt 9).
 */
export function buildProjectReportOfficialA4Html(
  data: ProjectReportPayload,
  opts?: { forWord?: boolean; customFooterText?: string; reportDateOverrideThai?: string }
): string {
  const forWord = Boolean(opts?.forWord);
  const m = computeProjectReportMetrics(data);
  const wordNs = forWord
    ? 'xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"'
    : '';

  const schoolNameShort = (data.schoolName || 'โรงเรียนบ้านหาดเค็ด').replace(/^โรงเรียน/, '').trim();
  const schoolFull = data.schoolName?.trim() || 'โรงเรียนบ้านหาดเค็ด';
  const memoDateLine =
    opts?.reportDateOverrideThai?.trim() ||
    `${data.memoDay || '......'} เดือน ${data.memoMonth || '................'} พ.ศ. ${data.memoYear || '........'}`;

  const logoBlockHtml = data.schoolLogoUrl
    ? `<img src="${esc(data.schoolLogoUrl)}" alt="โลโก้โรงเรียน" class="school-logo-img" />`
    : `<div class="logo-placeholder">โลโก้โรงเรียน</div>`;

  const garudaBlockHtml = data.garudaImageUrl
    ? `<img src="${esc(data.garudaImageUrl)}" alt="ตราครุฑ" class="garuda-img" />`
    : DEFAULT_GARUDA_SVG;

  // =========================================================================
  // PAGE 1: COVER (หน้าปก)
  // =========================================================================
  const pageCover = `
  <div class="a4-page cover-page" data-orientation="portrait">
    <div style="text-align:center;margin-top:16mm;">
      <div class="cover-h1">รายงานผลการดำเนินโครงการ/กิจกรรม</div>
      <div class="cover-proj-line">${esc(data.projectName || ' ')}</div>
      <div class="cover-term-line">
        ภาคเรียนที่ ${dotFill(data.semester, 55, true)}&nbsp;&nbsp;ปีการศึกษา ${dotFill(data.academicYear, 75, true)}
      </div>

      <div class="cover-photo-wrap">
        ${
          data.coverImageUrl
            ? `<img src="${esc(data.coverImageUrl)}" alt="ภาพปกโครงการ" class="cover-photo-img" />`
            : `<div class="cover-photo-empty">
                <div style="font-size:28pt;color:#94a3b8;line-height:1;">&#128444;</div>
                <div style="font-size:14pt;color:#64748b;margin-top:4pt;">พื้นที่แสดงภาพปกโครงการ</div>
              </div>`
        }
      </div>

      <div class="cover-org-block">
        <div>ฝ่าย/กลุ่มสาระการเรียนรู้ ${dotFill(data.departmentGroup, 210, true)}</div>
        <div>โรงเรียน ${dotFill(schoolNameShort, 130, true)}&nbsp;&nbsp;จังหวัด ${dotFill(data.province, 100, true)}</div>
        <div>สำนักงานเขตพื้นที่การศึกษา ${dotFill(
          (data.educationArea || '').replace(/^สำนักงานเขตพื้นที่การศึกษา/, '').trim(),
          195,
          true
        )}</div>
        <div style="font-weight:700;margin-top:4pt;">สำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน</div>
      </div>
    </div>
    ${opts?.customFooterText ? `<div class="custom-foot">${esc(opts.customFooterText)}</div>` : ''}
  </div>`;

  // =========================================================================
  // PAGE 2: PREFACE (คำนำ — หน้า ก)
  // =========================================================================
  const pagePreface = `
  <div class="a4-page" data-orientation="portrait">
    <div>
      <div class="page-num-top">- ก -</div>
      <div class="sec-center-title">คำนำ</div>
      <p class="thai-para">
        โครงการ ${dotFill(data.projectName, 200)} จัดทำขึ้นเพื่อ
        ${dotFill(data.prefacePurpose, 260)} โดยดำเนินโครงการอย่างเป็นระบบ มีการศึกษาสภาพปัจจุบัน
        ปัญหาและความต้องการ การกำหนดเป้าหมายในการพัฒนา การวางแผน การปฏิบัติงานตามแผน
        การนิเทศติดตามผล และประเมินโครงการ เพื่อนำผลการประเมินโครงการไปใช้ในการพัฒนางานอย่างต่อเนื่อง
        และเป็นระบบ ผลการดำเนินงานช่วยให้โรงเรียนได้พัฒนา
        ${dotFill(data.prefaceDeveloped, 210)} ส่งผลให้
        ${dotFill(data.prefaceImpact, 260)}
      </p>
      <p class="thai-para" style="margin-top:10pt;">
        ขอขอบคุณบุคลากรที่เกี่ยวข้องกับการดำเนินโครงการทุกท่าน ที่ให้ความร่วมมือในการดำเนินงานตามโครงการและประเมินโครงการ
        ${dotFill(data.projectName, 190)} ทำให้การดำเนินงานบรรลุผลตามเป้าหมายที่กำหนด
        ซึ่งเกิดประโยชน์สูงสุดต่อโรงเรียน ${dotFill(schoolNameShort, 120)} และผู้เกี่ยวข้อง
        สำหรับใช้ในการพัฒนางาน ให้มีความก้าวหน้าต่อไป
      </p>

      <div class="sig-right" style="margin-top:36pt;">
        <div>ลงชื่อ .................................................</div>
        <div>(${dotFill(data.prefaceSignerName || data.responsibleName, 155, true)})</div>
        <div>(${esc(data.prefaceSignerPosition || 'หัวหน้ากลุ่มสาระฯ/งาน/โครงการ')})</div>
      </div>
    </div>
    ${opts?.customFooterText ? `<div class="custom-foot">${esc(opts.customFooterText)}</div>` : ''}
  </div>`;

  // =========================================================================
  // PAGE 3: TABLE OF CONTENTS (สารบัญ — หน้า ข)
  // =========================================================================
  const tocRows = [
    ['คำนำ', 'ก', false],
    ['สารบัญ', 'ข', false],
    ['บันทึกข้อความเสนอรายงานผลการปฏิบัติงาน', '1', false],
    ['แบบรายงานการดำเนินงาน/กิจกรรม/โครงการ', '2', false],
    ['หลักการและเหตุผล', '3', false],
    ['วัตถุประสงค์', '3', false],
    ['เป้าหมายตัวชี้วัดความสำเร็จ', '3', false],
    ['ขั้นตอนการดำเนินการโครงการ/กิจกรรม', '3', false],
    ['งบประมาณที่ได้รับ', '3', false],
    ['การประเมินโครงการ/กิจกรรม', '3', false],
    ['- ขอบเขตของการประเมิน', '3', true],
    ['- วิธีดำเนินการประเมิน', '3', true],
    ['- ผลการวิเคราะห์ข้อมูล', '4', true],
    ['สรุปผลการดำเนินโครงการ/กิจกรรม', '4', false],
    ['ข้อเสนอแนะ', '4', false],
    ['ภาคผนวก (ภาพประกอบการดำเนินกิจกรรม)', '5', false],
    ['แบบสรุปผลการดำเนินงานโครงการ', '6', false],
    ['แบบกำกับติดตามและนิเทศโครงการ', '7', false],
    ['แบบรายงานความก้าวหน้าในการดำเนินงาน', '8', false],
    ['แบบประเมินโครงการ', '9', false],
  ] as const;

  const pageToc = `
  <div class="a4-page" data-orientation="portrait">
    <div>
      <div class="page-num-top">- ข -</div>
      <div class="sec-center-title">สารบัญ</div>
      <table class="toc-tbl">
        <thead>
          <tr>
            <th style="text-align:left;">เรื่อง</th>
            <th style="width:15%;text-align:right;">หน้า</th>
          </tr>
        </thead>
        <tbody>
          ${tocRows
            .map(
              ([title, pg, indent]) => `<tr>
                <td style="${indent ? 'padding-left:22pt;' : ''}">${esc(title)}</td>
                <td style="text-align:right;">${esc(pg)}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>
    ${opts?.customFooterText ? `<div class="custom-foot">${esc(opts.customFooterText)}</div>` : ''}
  </div>`;

  // =========================================================================
  // PAGE 4: OFFICIAL MEMORANDUM (บันทึกข้อความ — หน้า 1)
  // =========================================================================
  const pageMemo = `
  <div class="a4-page" data-orientation="portrait">
    <div>
      <div class="page-num-top">- 1 -</div>
      <div class="memo-top">
        <div class="memo-garuda">${garudaBlockHtml}</div>
        <div class="memo-heading">บันทึกข้อความ</div>
      </div>

      <div class="memo-meta">
        <div><b>ส่วนราชการ</b> โรงเรียน ${dotFill(schoolNameShort, 140)} อำเภอ ${dotFill(data.district, 85)} จังหวัด ${dotFill(data.province, 80)}</div>
        <div>
          <b>ที่</b> ${dotFill(data.memoDocNo, 110)}
          &nbsp;&nbsp;&nbsp;&nbsp;
          <b>วันที่</b> ${
            opts?.reportDateOverrideThai
              ? dotFill(opts.reportDateOverrideThai, 190, true)
              : `${dotFill(data.memoDay, 36, true)} <b>เดือน</b> ${dotFill(data.memoMonth, 85, true)} <b>พ.ศ.</b> ${dotFill(data.memoYear, 48, true)}`
          }
        </div>
        <div class="memo-subject">
          <b>เรื่อง</b> รายงานผลการปฏิบัติงานตามโครงการ ${dotFill(data.projectName, 250)}
        </div>
      </div>

      <div class="memo-body">
        <div><b>เรียน</b> ผู้อำนวยการโรงเรียน ${dotFill(schoolNameShort, 180)}</div>
        <p class="thai-para" style="margin-top:8pt;">
          ด้วย ${dotFill(data.memoOrganizer || data.departmentGroup, 210)} จัดดำเนินโครงการ/กิจกรรม
          ${dotFill(data.projectName, 220)}
          ${data.memoDetail?.trim() ? ` ${esc(data.memoDetail.trim())}` : ''}
        </p>
        <p class="thai-para">
          บัดนี้การจัดดำเนินกิจกรรมเสร็จสิ้นเรียบร้อยแล้ว จึงเสนอรายงานผลการปฏิบัติกิจกรรมตามแบบรายงานที่แนบมาด้วยนี้
        </p>
        <p class="thai-para">จึงเรียนมาเพื่อโปรดทราบและพิจารณา</p>

        <div class="sig-right" style="margin-top:22pt;">
          <div>ลงชื่อ .................................................</div>
          <div>(${dotFill(data.responsibleName, 145, true)})</div>
          <div>ผู้รับผิดชอบกิจกรรม</div>
        </div>
      </div>

      <table class="approval-tbl">
        <thead>
          <tr>
            <th>ความเห็นหัวหน้ากลุ่มสาระฯ/งาน</th>
            <th>ความเห็นรองผู้อำนวยการ<br/>กลุ่มบริหาร ${dotFill(data.deputyGroup, 65, true)}</th>
            <th>ความเห็นผู้อำนวยการ<br/>โรงเรียน ${dotFill(schoolNameShort, 75, true)}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <div class="comment-lines">${data.headComment ? esc(data.headComment) : '.............................................<br/>.............................................'}</div>
              <div class="app-sig">
                ลงชื่อ .......................................<br/>
                (${dotFill(data.headName, 95, true)})<br/>
                ........../........../..........
              </div>
            </td>
            <td>
              <div class="comment-lines">${data.deputyComment ? esc(data.deputyComment) : '.............................................<br/>.............................................'}</div>
              <div class="app-sig">
                ลงชื่อ .......................................<br/>
                (${dotFill(data.deputyName, 95, true)})<br/>
                ........../........../..........
              </div>
            </td>
            <td>
              <div class="comment-lines">${data.directorComment ? esc(data.directorComment) : '.............................................<br/>.............................................'}</div>
              <div class="app-sig">
                ลงชื่อ .......................................<br/>
                (${dotFill(data.directorName, 95, true)})<br/>
                ........../........../..........
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    ${opts?.customFooterText ? `<div class="custom-foot">${esc(opts.customFooterText)}</div>` : ''}
  </div>`;

  // =========================================================================
  // PAGE 5: 13-ITEM IMPLEMENTATION REPORT FORM (แบบรายงาน 13 ข้อ — หน้า 2)
  // =========================================================================
  const hasTool = (name: string) => (data.q10Tools || []).includes(name);
  const hasProb = (key: string) => (data.q11Problems || []).includes(key);

  const pageForm13 = `
  <div class="a4-page compact-page" data-orientation="portrait">
    <div>
      <div class="page-num-top">- 2 -</div>
      <div class="hdr-with-logo">
        <div class="logo-slot">${logoBlockHtml}</div>
        <div class="hdr-center">
          <div class="hdr-school">โรงเรียน ${dotFill(schoolNameShort, 150, true)}</div>
          <div class="hdr-title">แบบรายงานการดำเนินงาน/กิจกรรม/โครงการ</div>
        </div>
        <div style="width:54px;"></div>
      </div>

      <div class="f13-meta">
        <div>กลุ่มบริหารงาน / กลุ่มสาระการเรียนรู้ / งาน ${dotFill(data.departmentGroup, 195)} ปีการศึกษา ${dotFill(data.academicYear, 55, true)}</div>
        <div>โครงการ ${dotFill(data.projectName, 265)} ลำดับโครงการ ${dotFill(data.projectCode, 45, true)}</div>
        <div>งาน/กิจกรรม ${dotFill(data.subActivityName || data.projectName, 360)}</div>
        <div style="padding-left:22pt;">
          ${chk(data.activityType === 'งาน/กิจกรรมตามแผน')} งาน/กิจกรรมตามแผน
          &nbsp;&nbsp;&nbsp;&nbsp;
          ${chk(data.activityType === 'งาน/กิจกรรมเพิ่มเติม')} งาน/กิจกรรมเพิ่มเติม
        </div>
        <div>ระยะเวลาในการดำเนินการ เริ่ม ${dotFill(data.startDateText, 130)} สิ้นสุด ${dotFill(data.endDateText, 130)}</div>
        <div>ผู้รับผิดชอบ ${dotFill(data.responsibleName, 160)} สรุปรายงานเมื่อ ${dotFill(data.reportSummaryDateText || memoDateLine, 135)}</div>
      </div>

      <div class="f13-intro"><b>คำชี้แจง โปรดใส่เครื่องหมาย &#10004; ลงใน &#9744; หรือเติมข้อความลงในช่องว่างที่กำหนด</b></div>

      <div class="f13-list">
        <div><b>1. การดำเนินงาน/กิจกรรม/โครงการ</b><br/>
          <span class="f13-opt">
            ${chk(data.q1Status === 'ดำเนินการเสร็จสิ้นแล้ว')} ดำเนินการเสร็จสิ้นแล้ว &nbsp;&nbsp;
            ${chk(data.q1Status === 'อยู่ในระหว่างดำเนินการ')} อยู่ในระหว่างดำเนินการ &nbsp;&nbsp;
            ${chk(data.q1Status === 'ยังไม่ได้ดำเนินการ')} ยังไม่ได้ดำเนินการ
          </span>
        </div>

        <div><b>2. ผลการดำเนินการ เปรียบเทียบกับเป้าหมายด้านปริมาณ</b><br/>
          <span class="f13-opt">
            ${chk(data.q2QuantityResult === 'สูงกว่าเป้าหมาย')} สูงกว่าเป้าหมาย (ร้อยละ ${dotFill(data.q2QuantityResult === 'สูงกว่าเป้าหมาย' ? data.q2QuantityPct : '', 36, true)}) &nbsp;
            ${chk(data.q2QuantityResult === 'เท่ากับเป้าหมาย')} เท่ากับเป้าหมาย (ร้อยละ ${dotFill(data.q2QuantityResult === 'เท่ากับเป้าหมาย' ? data.q2QuantityPct : '', 36, true)}) &nbsp;
            ${chk(data.q2QuantityResult === 'ต่ำกว่าเป้าหมาย')} ต่ำกว่าเป้าหมาย (ร้อยละ ${dotFill(data.q2QuantityResult === 'ต่ำกว่าเป้าหมาย' ? data.q2QuantityPct : '', 36, true)})
          </span>
        </div>

        <div><b>3. ผลการดำเนินการ เปรียบเทียบกับเป้าหมายด้านคุณภาพ</b><br/>
          <span class="f13-opt">
            ${chk(data.q3QualityResult === 'สูงกว่าเป้าหมาย')} สูงกว่าเป้าหมาย (ระบุเหตุผล) ${dotFill(data.q3QualityResult === 'สูงกว่าเป้าหมาย' ? data.q3QualityReason : '', 220)}<br/>
            ${chk(data.q3QualityResult === 'เท่ากับเป้าหมาย')} เท่ากับเป้าหมาย &nbsp;&nbsp;
            ${chk(data.q3QualityResult === 'ต่ำกว่าเป้าหมาย')} ต่ำกว่าเป้าหมาย (ระบุเหตุผล) ${dotFill(data.q3QualityResult === 'ต่ำกว่าเป้าหมาย' ? data.q3QualityReason : '', 160)}
          </span>
        </div>

        <div><b>4. จำนวนบุคลากรหรือผู้ดำเนินการมีความเหมาะสมเพียงใด</b> &nbsp;
          ${chk(data.q4StaffFit === 'มากเกินไป')} มากเกินไป &nbsp;
          ${chk(data.q4StaffFit === 'เหมาะสมดี')} เหมาะสมดี &nbsp;
          ${chk(data.q4StaffFit === 'ยังต้องปรับปรุง')} ยังต้องปรับปรุง
        </div>

        <div><b>5. ความร่วมมือของผู้ร่วมงานในการดำเนินการ</b> &nbsp;
          ${chk(data.q5Cooperation === 'ได้รับความร่วมมือดีมาก')} ได้รับความร่วมมือดีมาก &nbsp;
          ${chk(data.q5Cooperation === 'ได้รับความร่วมมือพอควร')} ได้รับความร่วมมือพอควร &nbsp;
          ${chk(data.q5Cooperation === 'ได้รับความร่วมมือน้อย')} ได้รับความร่วมมือน้อย
        </div>

        <div><b>6. งาน/กิจกรรมที่จัดขึ้นมีความเหมาะสม</b> &nbsp;
          ${chk(data.q6ActivityFit === 'ดี')} ดี &nbsp;
          ${chk(data.q6ActivityFit === 'พอใช้')} พอใช้ &nbsp;
          ${chk(data.q6ActivityFit === 'ต้องปรับปรุง')} ต้องปรับปรุง
          &nbsp;&nbsp;&nbsp;<b>7. สถานที่ที่ใช้</b> &nbsp;
          ${chk(data.q7VenueFit === 'มาก')} มาก &nbsp;
          ${chk(data.q7VenueFit === 'ปานกลาง')} ปานกลาง &nbsp;
          ${chk(data.q7VenueFit === 'น้อย')} น้อย
        </div>

        <div><b>8. ระยะเวลาในการดำเนินการ</b> &nbsp;
          ${chk(data.q8Timeline === 'ตามที่ระบุไว้ในแผน')} ตามที่ระบุไว้ในแผน &nbsp;
          ${chk(data.q8Timeline === 'เร็วกว่าที่ระบุไว้ในแผน')} เร็วกว่าที่ระบุไว้ในแผน &nbsp;
          ${chk(data.q8Timeline === 'ช้ากว่าที่ระบุไว้ในแผน')} ช้ากว่าที่ระบุไว้ในแผน
        </div>

        <div><b>9. ค่าใช้จ่ายที่จ่ายจริง (ระบุ)</b> &nbsp;
          ${chk(data.q9CostCompare === 'สูงกว่าเป้าหมาย')} สูงกว่าเป้าหมาย &nbsp;
          ${chk(data.q9CostCompare === 'เท่ากับเป้าหมาย')} เท่ากับเป้าหมาย &nbsp;
          ${chk(data.q9CostCompare === 'ต่ำกว่าเป้าหมาย')} ต่ำกว่าเป้าหมาย
          ${m.totalSpent > 0 ? ` (จ่ายจริง ${fmtMoney(m.totalSpent)} บาท)` : ''}
        </div>

        <div><b>10. เครื่องมือประเมินความสำเร็จของงาน (โปรดแนบมาด้วย)</b> &nbsp;
          ${chk(hasTool('แบบประเมินผล'))} แบบประเมินผล &nbsp;
          ${chk(hasTool('แบบสังเกต'))} แบบสังเกต &nbsp;
          ${chk(hasTool('ผลการประชุมสรุปงาน'))} ผลการประชุมสรุปงาน
        </div>

        <div><b>11. ปัญหาและอุปสรรค</b>
          <div class="f13-opt">
            ${PROBLEM_OPTIONS_Q11.map((p) => {
              const detail =
                'detailField' in p && p.detailField ? (data[p.detailField] as string) : '';
              return `<div>${chk(hasProb(p.key))} ${esc(p.label)} ${
                'detailField' in p ? dotFill(detail, 175) : ''
              }</div>`;
            }).join('')}
          </div>
        </div>

        <div><b>12. ข้อเสนอแนะ แนวทางการปรับปรุงแก้ไข</b> ${dotFill(data.q12Suggestions, 290)}</div>
        <div><b>13. โครงการนี้มีความเหมาะสมสอดคล้องกับสภาพโรงเรียน และควรดำเนินการในปีการศึกษาต่อไปหรือไม่ อย่างไร</b><br/>
          ${dotFill(data.q13Continuity, 440)}
        </div>
      </div>
    </div>

    <div class="sig-right" style="margin-top:8pt;">
      <div>ลงชื่อ ................................................. ผู้รายงาน/ผู้ประเมิน</div>
      <div>(${dotFill(data.responsibleName, 145, true)})</div>
    </div>
  </div>`;

  // =========================================================================
  // PAGE 6: CONTENT (หัวข้อ 1-5) + EVALUATION PART 1 (หัวข้อ 6.1-6.2 — หน้า 3)
  // =========================================================================
  const objList = data.objectives.length > 0 ? data.objectives : [{ text: '', achieved: true, resultText: '' }];
  const tgtList = data.targets.length > 0 ? data.targets : [{ text: '', achieved: true, resultText: '' }];
  const procList = data.procedures.length > 0 ? data.procedures : ['', '', ''];

  const pageContent = `
  <div class="a4-page compact-page content-p3" data-orientation="portrait">
    <div>
      <div class="page-num-top">- 3 -</div>
      <div class="hdr-with-logo">
        <div class="logo-slot">${logoBlockHtml}</div>
        <div class="hdr-center">
          <div class="hdr-title">รายงานผลการดำเนินโครงการ ${dotFill(data.projectName, 195)}</div>
          <div class="hdr-sub">กิจกรรม ${dotFill(data.subActivityName || data.projectName, 240)}</div>
          <div class="hdr-sub">ประจำปีการศึกษา ${dotFill(data.academicYear, 65, true)}</div>
        </div>
        <div style="width:54px;"></div>
      </div>

      <div class="c-sec">
        <div class="c-h">1. หลักการและเหตุผล</div>
        <div class="c-body indent-p">${data.rationale?.trim() ? esc(data.rationale.trim()) : dotFill('', 430)}</div>
      </div>

      <div class="c-sec">
        <div class="c-h">2. วัตถุประสงค์</div>
        <div class="c-list">
          ${objList.map((o, i) => `<div>${i + 1}. ${o.text.trim() ? esc(o.text.trim()) : dotFill('', 380)}</div>`).join('')}
        </div>
      </div>

      <div class="c-sec">
        <div class="c-h">3. เป้าหมายของตัวชี้วัดความสำเร็จ</div>
        <div class="c-list">
          ${tgtList.map((t, i) => `<div>${i + 1}. ${t.text.trim() ? esc(t.text.trim()) : dotFill('', 380)}</div>`).join('')}
        </div>
      </div>

      <div class="c-sec">
        <div class="c-h">4. ขั้นตอนการดำเนินการโครงการ/กิจกรรม</div>
        <div class="c-list">
          ${procList.map((p, i) => `<div>${i + 1}. ${p.trim() ? esc(p.trim()) : dotFill('', 380)}</div>`).join('')}
        </div>
      </div>

      <div class="c-sec">
        <div class="c-h">5. งบประมาณที่ได้รับ จำแนกเป็น</div>
        <table class="budget-mini-tbl">
          <tr><td style="width:55%;">5.1 เงินอุดหนุน</td><td class="r" style="width:28%;">${dotFill(fmtMoney(data.budget.subsidy.received), 90, true)}</td><td>บาท</td></tr>
          <tr><td>5.2 เงินรายได้สถานศึกษา</td><td class="r">${dotFill(fmtMoney(data.budget.revenue.received), 90, true)}</td><td>บาท</td></tr>
          <tr><td>5.3 เงินนโยบายเรียนฟรี 15 ปี</td><td class="r">${dotFill(fmtMoney(data.budget.free15.received), 90, true)}</td><td>บาท</td></tr>
          <tr><td>5.4 เงินอื่นๆ</td><td class="r">${dotFill(fmtMoney(data.budget.other.received), 90, true)}</td><td>บาท</td></tr>
          <tr><td><b>รวม</b></td><td class="r"><b>${dotFill(fmtMoney(m.totalReceived), 90, true)}</b></td><td><b>บาท</b></td></tr>
        </table>
      </div>

      <div class="c-sec">
        <div class="c-h">6. การประเมินโครงการ/กิจกรรม</div>
        <div style="padding-left:14pt;font-size:13pt;line-height:1.18;">
          <div><b>6.1 ประชากรและกลุ่มตัวอย่าง</b></div>
          <div style="padding-left:14pt;">6.1.1 ประชากร ได้แก่ ${dotFill(data.populationText, 300)}</div>
          <div style="padding-left:14pt;">6.1.2 กลุ่มตัวอย่าง ได้แก่ ${dotFill(data.sampleText, 290)}</div>
          <div><b>6.2 วิธีดำเนินการ</b> ในการติดตามและประเมินผลการดำเนินงาน ได้ดำเนินการดังนี้</div>
          <div style="padding-left:14pt;"><b>ตอนที่ 1 ข้อมูลทั่วไปของผู้ตอบแบบสอบถาม</b></div>
        </div>
        <div style="text-align:center;font-weight:700;font-size:13pt;margin-top:2pt;">ตารางที่ 1 ร้อยละของผู้ตอบแบบสอบถาม จำแนกตามสถานภาพ</div>
        <table class="gov-tbl" style="width:74%;margin:2pt auto;">
          <thead>
            <tr><th style="width:44%;">สถานภาพ</th><th style="width:28%;">จำนวน (คน)</th><th style="width:28%;">ร้อยละ</th></tr>
          </thead>
          <tbody>
            <tr><td>ครู</td><td class="c">${m.tCnt}</td><td class="c">${m.teacherPct.toFixed(2)}</td></tr>
            <tr><td>นักเรียน</td><td class="c">${m.sCnt}</td><td class="c">${m.studentPct.toFixed(2)}</td></tr>
            <tr><td class="c"><b>รวม</b></td><td class="c"><b>${m.totalResp}</b></td><td class="c"><b>${m.totalResp > 0 ? '100.00' : '0.00'}</b></td></tr>
          </tbody>
        </table>
        <div style="padding-left:14pt;margin-top:2pt;font-size:12.5pt;line-height:1.16;">
          ผู้ตอบแบบสอบถาม เป็นครู จำนวน ${dotFill(String(m.tCnt), 32, true)} คน คิดเป็นร้อยละ ${dotFill(m.teacherPct.toFixed(2), 42, true)} ·
          เป็นนักเรียน จำนวน ${dotFill(String(m.sCnt), 32, true)} คน คิดเป็นร้อยละ ${dotFill(m.studentPct.toFixed(2), 42, true)} ·
          รวมทั้งสิ้น ${dotFill(String(m.totalResp), 32, true)} คน คิดเป็นร้อยละ ${dotFill(m.totalResp > 0 ? '100.00' : '0.00', 42, true)}
        </div>
      </div>
    </div>
  </div>`;

  // =========================================================================
  // PAGE 7: EVALUATION PART 2 (12-ITEM SATISFACTION) + PART 3 + SECTION 7 & 8 (หน้า 4)
  // =========================================================================
  let lastSatGroup = '';
  const satTableRows = SATISFACTION_CRITERIA_12.map((crit, idx) => {
    const bucket = scoreBucket(m.scores[idx]);
    let groupTr = '';
    if (crit.group !== lastSatGroup) {
      lastSatGroup = crit.group;
      groupTr = `<tr class="grp-tr"><td colspan="6"><b>${esc(crit.group)}</b></td></tr>`;
    }
    return `${groupTr}<tr>
      <td style="padding-left:6pt;">${esc(crit.code)} ${esc(crit.label)}</td>
      ${[1, 2, 3, 4, 5].map((lvl) => `<td class="c">${bucket === lvl ? '<b>&#10004;</b>' : ''}</td>`).join('')}
    </tr>`;
  }).join('');

  const pageEvalPart2 = `
  <div class="a4-page compact-page" data-orientation="portrait">
    <div>
      <div class="page-num-top">- 4 -</div>
      <div style="font-weight:700;">ตอนที่ 2 แบบประเมินความพึงพอใจในการดำเนินงาน / โครงการ</div>
      <div style="text-align:center;font-weight:700;font-size:15.5pt;">แบบประเมินความพึงพอใจในการดำเนินงาน / โครงการ</div>
      <div style="font-size:13.5pt;">
        ชื่องาน / โครงการ ${dotFill(data.projectName, 210)} กลุ่มงาน/กลุ่มสาระ ${dotFill(data.departmentGroup, 130)}
      </div>
      <div style="font-size:12.5pt;margin-bottom:3pt;">
        <b>คำชี้แจง</b> โปรดใส่เครื่องหมาย (&#10004;) ตามรายการที่เป็นจริงหรือเห็นว่าเหมาะสม<br/>
        <b>เกณฑ์การประเมิน:</b> ระดับ 1 ปรับปรุง (ต่ำกว่า 40%) | ระดับ 2 พอใช้ (40-59%) | ระดับ 3 ปานกลาง (60-79%) | ระดับ 4 ดี (80-89%) | ระดับ 5 ดีเยี่ยม (90% ขึ้นไป)
      </div>

      <table class="gov-tbl tight-tbl">
        <thead>
          <tr>
            <th rowspan="2" style="width:72%;">รายการประเมิน</th>
            <th colspan="5">ระดับคะแนน</th>
          </tr>
          <tr>
            <th style="width:5.6%;">1</th>
            <th style="width:5.6%;">2</th>
            <th style="width:5.6%;">3</th>
            <th style="width:5.6%;">4</th>
            <th style="width:5.6%;">5</th>
          </tr>
        </thead>
        <tbody>
          ${satTableRows}
          <tr>
            <td class="c"><b>รวมคะแนนเฉลี่ยทุกด้าน</b></td>
            <td colspan="5" class="c"><b>${m.avgSatisfaction.toFixed(2)} (${esc(m.satisfactionLevel)})</b></td>
          </tr>
        </tbody>
      </table>

      <div style="font-size:13.5pt;margin-top:4pt;">
        <b>สรุปผลการประเมินโดยเฉลี่ย</b> (ผลรวมทุกช่องหารด้วย 12) = <b>${m.avgSatisfaction.toFixed(2)}</b>
        (* ถ้าคะแนนเฉลี่ยตั้งแต่ 4 ขึ้นไป แสดงว่าการดำเนินงานเป็นที่น่าพอใจ)<br/>
        ${chk(m.isSatisfactory)} การดำเนินงานเป็นที่น่าพอใจ &nbsp;&nbsp;&nbsp;&nbsp;
        ${chk(!m.isSatisfactory)} การดำเนินงานควรปรับปรุง
      </div>

      <div style="font-size:13.5pt;margin-top:4pt;">
        <b>ตอนที่ 3 สรุปข้อเสนอแนะจากผู้ตอบแบบสอบถาม/ผู้ที่เกี่ยวข้อง</b>
        ${data.evalSuggestions
          .map((s, i) => `<div>${i + 1}. ${s?.trim() ? esc(s.trim()) : dotFill('', 410)}</div>`)
          .join('')}
      </div>

      <div style="margin-top:6pt;">
        <div class="c-h">7. สรุปผลการประเมิน</div>
        <div style="font-size:13pt;line-height:1.25;">
          <div>1. ผลการประเมินโครงการหลังการดำเนินงานโดยรวมเฉลี่ยทุกด้านอยู่ในระดับ <b>${esc(m.satisfactionLevel)}</b> (คะแนนเฉลี่ย <b>${m.avgSatisfaction.toFixed(2)}</b>) และมีคะแนนเฉลี่ยในแต่ละด้านดังนี้คือ ด้านทรัพยากรที่ใช้ เฉลี่ย <b>${m.avgDomain1.toFixed(2)}</b> ด้านกระบวนการดำเนินงาน เฉลี่ย <b>${m.avgDomain2.toFixed(2)}</b> และด้านผลการดำเนินงาน เฉลี่ย <b>${m.avgDomain3.toFixed(2)}</b></div>
          <div>2. สรุปค่าใช้จ่าย: เงินอุดหนุน ได้รับ ${fmtMoney(data.budget.subsidy.received)} ใช้ไป ${fmtMoney(data.budget.subsidy.spent)} เหลือ ${fmtMoney(m.subRem)} บาท | เงิน บก.ศ./รายได้ ได้รับ ${fmtMoney(data.budget.revenue.received)} ใช้ไป ${fmtMoney(data.budget.revenue.spent)} เหลือ ${fmtMoney(m.revRem)} บาท | เงินเรียนฟรี 15 ปี ได้รับ ${fmtMoney(data.budget.free15.received)} ใช้ไป ${fmtMoney(data.budget.free15.spent)} เหลือ ${fmtMoney(m.f15Rem)} บาท | เงินอื่นๆ ได้รับ ${fmtMoney(data.budget.other.received)} ใช้ไป ${fmtMoney(data.budget.other.spent)} เหลือ ${fmtMoney(m.othRem)} บาท <b>รวมใช้ไปทั้งสิ้น ${fmtMoney(m.totalSpent)} บาท (คงเหลือ ${fmtMoney(m.totalRemaining)} บาท)</b></div>
        </div>
      </div>
    </div>
  </div>`;

  // =========================================================================
  // PAGE 8: SECTION 7.3 OBJECTIVES TABLE + 7.4 TARGETS TABLE + SECTION 8 (หน้า 4 ต่อ)
  // =========================================================================
  const pageEvalSummaryTables = `
  <div class="a4-page compact-page" data-orientation="portrait">
    <div>
      <div class="page-num-top">- 4 (ต่อ) -</div>
      <div class="c-h">7.3 สรุปผลการดำเนินงานตามวัตถุประสงค์</div>
      <table class="gov-tbl">
        <thead>
          <tr>
            <th rowspan="2" style="width:7%;">ที่</th>
            <th rowspan="2" style="width:49%;">วัตถุประสงค์ของโครงการ / กิจกรรม</th>
            <th colspan="2" style="width:18%;">สภาพความสำเร็จ</th>
            <th rowspan="2" style="width:26%;">ผลการดำเนินงาน</th>
          </tr>
          <tr><th>บรรลุ</th><th>ไม่บรรลุ</th></tr>
        </thead>
        <tbody>
          ${objList
            .map(
              (o, i) => `<tr>
                <td class="c">${i + 1}</td>
                <td>${esc(o.text)}</td>
                <td class="c">${o.achieved ? '<b>&#10004;</b>' : ''}</td>
                <td class="c">${!o.achieved ? '<b>&#10004;</b>' : ''}</td>
                <td>${esc(o.resultText || (o.achieved ? 'บรรลุตามวัตถุประสงค์' : 'ไม่บรรลุวัตถุประสงค์'))}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>

      <div class="c-h" style="margin-top:10pt;">7.4 สรุปผลการดำเนินงานตามเป้าหมาย / ตัวชี้วัด</div>
      <table class="gov-tbl">
        <thead>
          <tr>
            <th rowspan="2" style="width:7%;">ที่</th>
            <th rowspan="2" style="width:49%;">เป้าหมาย / ตัวชี้วัดของโครงการ / กิจกรรม</th>
            <th colspan="2" style="width:18%;">สภาพความสำเร็จ</th>
            <th rowspan="2" style="width:26%;">ผลการดำเนินงาน</th>
          </tr>
          <tr><th>บรรลุ</th><th>ไม่บรรลุ</th></tr>
        </thead>
        <tbody>
          ${tgtList
            .map(
              (t, i) => `<tr>
                <td class="c">${i + 1}</td>
                <td>${esc(t.text)}</td>
                <td class="c">${t.achieved ? '<b>&#10004;</b>' : ''}</td>
                <td class="c">${!t.achieved ? '<b>&#10004;</b>' : ''}</td>
                <td>${esc(t.resultText || (t.achieved ? 'เป็นไปตามเป้าหมายที่กำหนด' : 'ต่ำกว่าเป้าหมายที่กำหนด'))}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>

      <div class="c-h" style="margin-top:12pt;">8. ข้อเสนอแนะ</div>
      <div class="c-body indent-p" style="margin-top:4pt;">
        ${data.finalRecommendations?.trim() ? esc(data.finalRecommendations.trim()) : dotFill('', 430)}
      </div>
    </div>
  </div>`;

  // =========================================================================
  // PAGE 9+: APPENDIX ACTIVITY PHOTOS (ภาคผนวก — หน้า 5)
  // =========================================================================
  const photos = data.appendixPhotos || [];
  const photoChunks: Array<Array<{ url?: string; caption?: string; indexNo: number }>> = [];
  if (photos.length === 0) {
    photoChunks.push([
      { indexNo: 1 },
      { indexNo: 2 },
      { indexNo: 3 },
      { indexNo: 4 },
    ]);
  } else {
    for (let i = 0; i < photos.length; i += 4) {
      const slice: Array<{ url?: string; caption?: string; indexNo: number }> = photos
        .slice(i, i + 4)
        .map((p, k) => ({
          url: p.url,
          caption: p.caption,
          indexNo: i + k + 1,
        }));
      while (slice.length < 4) {
        slice.push({ url: undefined, caption: undefined, indexNo: i + slice.length + 1 });
      }
      photoChunks.push(slice);
    }
  }

  const pageAppendixAll = photoChunks
    .map(
      (chunk, cIdx) => `
    <div class="a4-page" data-orientation="portrait">
      <div>
        <div class="page-num-top">- 5${photoChunks.length > 1 ? ` (${cIdx + 1}/${photoChunks.length})` : ''} -</div>
        <div class="sec-center-title" style="margin-bottom:2pt;">ภาคผนวก</div>
        <div style="text-align:center;font-size:16pt;margin-bottom:10pt;">ลำดับภาพก่อนหลังการดำเนินกิจกรรม</div>

        <div class="photo-grid-2x2">
          ${chunk
            .map(
              (slot) => `<div class="photo-card">
                <div class="photo-frame">
                  ${
                    slot.url
                      ? `<img src="${esc(slot.url)}" alt="ภาพกิจกรรม ${slot.indexNo}" />`
                      : `<span class="photo-empty-lbl">พื้นที่ติดภาพกิจกรรมที่ ${slot.indexNo}</span>`
                  }
                </div>
                <div class="photo-cap">
                  <div>คำบรรยายใต้ภาพ</div>
                  <div class="photo-cap-val">${slot.caption?.trim() ? esc(slot.caption.trim()) : '........................................................'}</div>
                </div>
              </div>`
            )
            .join('')}
        </div>

        <div style="text-align:center;margin-top:14pt;font-size:15.5pt;">
          คำบรรยายภาพ สถานที่ ${dotFill(data.appendixVenue, 195)} วัน/เดือน/พ.ศ. ${dotFill(data.appendixDateText, 130)}
        </div>

        <div class="appendix-note-box">
          <b>หมายเหตุ:</b><br/>
          &nbsp;&nbsp;&nbsp;&nbsp;สรุปโครงการทำ 2 ชุด<br/>
          &nbsp;&nbsp;&nbsp;&nbsp;ชุดที่ 1 ให้เก็บไว้ที่ กลุ่มบริหาร / กลุ่มสาระฯ / งาน<br/>
          &nbsp;&nbsp;&nbsp;&nbsp;ชุดที่ 2 เก็บที่งานแผนงาน
        </div>
      </div>
    </div>`
    )
    .join('');

  // =========================================================================
  // PAGE 10: SUMMARY IMPACT FORM 45 PTS (แบบสรุปผลการดำเนินงานโครงการ — หน้า 6)
  // =========================================================================
  const summaryMap = new Map(data.summaryImpactItems.map((it) => [it.code, it]));
  let lastSumGroup = '';
  const summaryRowsHtml = SUMMARY_IMPACT_CRITERIA_15.map((crit) => {
    const val = summaryMap.get(crit.code) || { code: crit.code, score: 3 as const, note: '' };
    let groupTr = '';
    if (crit.group !== lastSumGroup) {
      lastSumGroup = crit.group;
      groupTr = `<tr class="grp-tr"><td class="c"><b>${esc(crit.groupNo)}</b></td><td colspan="5"><b>${esc(crit.group.replace(/^\d+\.\s*/, ''))}</b></td></tr>`;
    }
    return `${groupTr}<tr>
      <td></td>
      <td>${esc(crit.code)} ${esc(crit.label)}</td>
      <td class="c">${val.score === 3 ? '<b>&#10004;</b>' : ''}</td>
      <td class="c">${val.score === 2 ? '<b>&#10004;</b>' : ''}</td>
      <td class="c">${val.score === 1 ? '<b>&#10004;</b>' : ''}</td>
      <td>${esc(val.note)}</td>
    </tr>`;
  }).join('');

  const pageSummary45 = `
  <div class="a4-page compact-page" data-orientation="portrait">
    <div>
      <div class="page-num-top">- 6 -</div>
      <div class="sec-center-title" style="margin-bottom:4pt;">แบบสรุปผลการดำเนินงานโครงการ</div>
      <div style="font-size:14.5pt;margin-bottom:5pt;">
        โรงเรียน ${dotFill(schoolNameShort, 260)}<br/>
        โครงการ ${dotFill(data.projectName, 225)} ผู้รับผิดชอบ ${dotFill(data.responsibleName, 130)}
      </div>

      <table class="gov-tbl tight-tbl">
        <thead>
          <tr>
            <th rowspan="2" style="width:6%;">ที่</th>
            <th rowspan="2" style="width:54%;">ผลที่เกิดจากการดำเนินการ</th>
            <th colspan="3" style="width:18%;">เกณฑ์ความพึงพอใจ</th>
            <th rowspan="2" style="width:22%;">หมายเหตุ</th>
          </tr>
          <tr><th>3</th><th>2</th><th>1</th></tr>
        </thead>
        <tbody>
          ${summaryRowsHtml}
          <tr>
            <td colspan="2" class="r" style="padding-right:8pt;"><b>รวมคะแนนทั้งสิ้น</b></td>
            <td colspan="3" class="c"><b>${m.summaryScore45} / 45 คะแนน</b></td>
            <td></td>
          </tr>
        </tbody>
      </table>

      <div class="sig-right" style="margin-top:16pt;">
        <div>ลงชื่อ .................................................</div>
        <div>(${dotFill(data.responsibleName, 145, true)})</div>
        <div>ผู้รับผิดชอบโครงการ</div>
      </div>
    </div>
  </div>`;

  // =========================================================================
  // PAGE 11: SUPERVISION & MONITORING FORM 65 PTS (แบบกำกับติดตามและนิเทศโครงการ — หน้า 7)
  // =========================================================================
  const supMap = new Map(data.supervisionItems.map((it) => [it.code, it]));
  let lastSupGroup = '';
  const supRowsHtml = SUPERVISION_CRITERIA_13.map((crit) => {
    const val = supMap.get(crit.code) || { code: crit.code, score: 5 as const, note: '' };
    let groupTr = '';
    if (crit.group !== lastSupGroup) {
      lastSupGroup = crit.group;
      groupTr = `<tr class="grp-tr"><td colspan="7"><b>${esc(crit.group)}</b></td></tr>`;
    }
    return `${groupTr}<tr>
      <td style="padding-left:6pt;">${esc(crit.label)}</td>
      ${[5, 4, 3, 2, 1].map((lv) => `<td class="c">${val.score === lv ? '<b>&#10004;</b>' : ''}</td>`).join('')}
      <td>${esc(val.note)}</td>
    </tr>`;
  }).join('');

  const pageSupervision65 = `
  <div class="a4-page compact-page" data-orientation="portrait">
    <div>
      <div class="page-num-top">- 7 -</div>
      <div class="sec-center-title" style="margin-bottom:4pt;">แบบกำกับติดตามและนิเทศโครงการ</div>
      <div style="font-size:14.5pt;margin-bottom:5pt;">
        โครงการ ${dotFill(data.projectName, 310)}<br/>
        แผนงาน ${dotFill(data.planName, 315)}<br/>
        ผู้รับผิดชอบโครงการ ${dotFill(data.responsibleName, 195)} ปีการศึกษา ${dotFill(data.academicYear, 60, true)}<br/>
        นิเทศติดตามครั้งที่ ${dotFill(data.supervisionRound || '1', 35, true)} เมื่อวันที่ ${dotFill(data.supervisionDateText, 165)}
      </div>

      <table class="gov-tbl tight-tbl">
        <thead>
          <tr>
            <th rowspan="2" style="width:52%;">รายการ</th>
            <th colspan="5" style="width:27%;">ระดับการประเมิน</th>
            <th rowspan="2" style="width:21%;">หมายเหตุ</th>
          </tr>
          <tr><th>5</th><th>4</th><th>3</th><th>2</th><th>1</th></tr>
        </thead>
        <tbody>
          ${supRowsHtml}
          <tr>
            <td class="r" style="padding-right:8pt;"><b>รวมคะแนน</b></td>
            <td colspan="5" class="c"><b>${m.supervisionScore65} / 65 คะแนน</b></td>
            <td></td>
          </tr>
        </tbody>
      </table>

      <div style="font-size:14.5pt;margin-top:8pt;">
        <b>สรุปผลการประเมิน</b><br/>
        &nbsp;&nbsp;&nbsp;&nbsp;จากการประเมินโครงการ ${dotFill(data.projectName, 185)} ได้คะแนนรวม ${dotFill(String(m.supervisionScore65), 45, true)} คะแนน<br/>
        มีผลการดำเนินงานอยู่ในเกณฑ์ ${dotFill(m.supervisionLevel, 110, true)}<br/>
        ผลการประเมิน &nbsp; ${chk(m.supervisionPass)} ผ่าน &nbsp;&nbsp;&nbsp; ${chk(!m.supervisionPass)} ไม่ผ่าน ควรปรับปรุง
      </div>

      <div class="sig-right" style="margin-top:14pt;">
        <div>ลงชื่อ .................................................</div>
        <div>(${dotFill(data.supervisorName, 145, true)})</div>
        <div>ผู้นิเทศ/ติดตามประเมินผล</div>
      </div>
    </div>
  </div>`;

  // =========================================================================
  // PAGE 12: PROGRESS REPORT (แบบรายงานความก้าวหน้าในการดำเนินงาน — หน้า 8)
  // =========================================================================
  const progRows = [...(data.progressItems || [])];
  while (progRows.length < 6) {
    progRows.push({ id: `empty-${progRows.length}`, title: '', status: 'เสร็จแล้ว', comparison: 'เท่ากับเป้าหมาย', cost: '' });
  }

  const pageProgress = `
  <div class="a4-page" data-orientation="portrait">
    <div>
      <div class="page-num-top">- 8 -</div>
      <div class="sec-center-title" style="margin-bottom:6pt;">แบบรายงานความก้าวหน้าในการดำเนินงาน</div>
      <div style="font-size:15pt;margin-bottom:8pt;">
        ชื่อโครงการ ${dotFill(data.projectName, 310)}<br/>
        แผนงาน ${dotFill(data.planName, 325)}<br/>
        ระยะเวลาดำเนินการ เริ่ม ${dotFill(data.startDateText, 130)} สิ้นสุด ${dotFill(data.endDateText, 130)}<br/>
        รายงานครั้งที่ ${dotFill(data.progressRound || '1', 35, true)} วันที่ ${dotFill(data.progressDateText, 165)}
      </div>

      <div style="font-weight:700;margin-bottom:4pt;">การดำเนินงานและค่าใช้จ่าย</div>
      <table class="gov-tbl">
        <thead>
          <tr>
            <th rowspan="2" style="width:36%;">รายการกิจกรรมของงาน/โครงการ</th>
            <th colspan="3" style="width:27%;">การดำเนินการ</th>
            <th colspan="3" style="width:24%;">ผลการเปรียบเทียบ</th>
            <th rowspan="2" style="width:13%;">ค่าใช้จ่าย</th>
          </tr>
          <tr>
            <th>เสร็จแล้ว</th><th>กำลังดำเนินการ</th><th>ยังไม่ได้ดำเนินการ</th>
            <th>สูงกว่าเป้าหมาย</th><th>เท่ากับเป้าหมาย</th><th>ต่ำกว่าเป้าหมาย</th>
          </tr>
        </thead>
        <tbody>
          ${progRows
            .map((p) => {
              const hasTitle = Boolean(p.title?.trim());
              return `<tr style="height:26pt;">
                <td>${esc(p.title)}</td>
                <td class="c">${hasTitle && p.status === 'เสร็จแล้ว' ? '<b>&#10004;</b>' : ''}</td>
                <td class="c">${hasTitle && p.status === 'กำลังดำเนินการ' ? '<b>&#10004;</b>' : ''}</td>
                <td class="c">${hasTitle && p.status === 'ยังไม่ได้ดำเนินการ' ? '<b>&#10004;</b>' : ''}</td>
                <td class="c">${hasTitle && p.comparison === 'สูงกว่าเป้าหมาย' ? '<b>&#10004;</b>' : ''}</td>
                <td class="c">${hasTitle && p.comparison === 'เท่ากับเป้าหมาย' ? '<b>&#10004;</b>' : ''}</td>
                <td class="c">${hasTitle && p.comparison === 'ต่ำกว่าเป้าหมาย' ? '<b>&#10004;</b>' : ''}</td>
                <td class="r">${esc(p.cost)}</td>
              </tr>`;
            })
            .join('')}
        </tbody>
      </table>

      <div class="two-col-sign" style="margin-top:24pt;">
        <div>
          <div style="font-weight:700;margin-bottom:8pt;">ความเห็นของหัวหน้าแผนงาน/ผู้ประเมิน</div>
          <div class="comment-lines">${data.progressHeadComment ? esc(data.progressHeadComment) : '........................................................................<br/>........................................................................<br/>........................................................................'}</div>
          <div style="margin-top:16pt;">
            ลงชื่อ .................................................<br/>
            (${dotFill(data.progressHeadName || data.headName, 130, true)})<br/>
            รายงาน/ประเมินโครงการ<br/>
            ........./............../.........
          </div>
        </div>
        <div>
          <div style="font-weight:700;margin-bottom:8pt;">ความเห็นของผู้บริหารโรงเรียน</div>
          <div class="comment-lines">${data.progressDirectorComment ? esc(data.progressDirectorComment) : '........................................................................<br/>........................................................................<br/>........................................................................'}</div>
          <div style="margin-top:16pt;">
            ลงชื่อ .................................................<br/>
            (${dotFill(data.directorName, 130, true)})<br/>
            ผู้อำนวยการโรงเรียน ${dotFill(schoolNameShort, 85)}<br/>
            ........./............../.........
          </div>
        </div>
      </div>
    </div>
  </div>`;

  // =========================================================================
  // PAGE 13: PROJECT EVALUATION 30 PTS (แบบประเมินโครงการ 10 ข้อ — หน้า 9)
  // =========================================================================
  const evalMap = new Map(data.projectEvalItems.map((it) => [it.no, it]));
  const evalRowsHtml = PROJECT_EVAL_CRITERIA_10.map((crit) => {
    const val = evalMap.get(crit.no) || { no: crit.no, hasItem: 'มี' as const, quality: 3 as const, note: '' };
    return `<tr>
      <td class="c">${crit.no}</td>
      <td>${esc(crit.label)}</td>
      <td class="c">${val.hasItem === 'มี' ? '<b>&#10004;</b>' : ''}</td>
      <td class="c">${val.hasItem === 'ไม่มี' ? '<b>&#10004;</b>' : ''}</td>
      <td class="c">${val.quality === 3 ? '<b>&#10004;</b>' : ''}</td>
      <td class="c">${val.quality === 2 ? '<b>&#10004;</b>' : ''}</td>
      <td class="c">${val.quality === 1 ? '<b>&#10004;</b>' : ''}</td>
      <td>${esc(val.note)}</td>
    </tr>`;
  }).join('');

  const pageEval30 = `
  <div class="a4-page compact-page" data-orientation="portrait">
    <div>
      <div class="page-num-top">- 9 -</div>
      <div class="sec-center-title" style="margin-bottom:4pt;">แบบประเมินโครงการ</div>
      <div style="font-size:14.5pt;margin-bottom:6pt;">
        โครงการ ${dotFill(data.projectName, 310)}<br/>
        แผนงาน ${dotFill(data.planName, 315)}<br/>
        ผู้รับผิดชอบโครงการ ${dotFill(data.responsibleName, 195)} ปีการศึกษา ${dotFill(data.academicYear, 60, true)}<br/>
        ประเมินครั้งที่ ${dotFill(data.projectEvalRound || '1', 35, true)} เมื่อวันที่ ${dotFill(data.projectEvalDateText, 165)}
      </div>

      <table class="gov-tbl tight-tbl">
        <thead>
          <tr>
            <th rowspan="2" style="width:6%;">ที่</th>
            <th rowspan="2" style="width:39%;">รายการประเมิน</th>
            <th rowspan="2" style="width:6%;">มี</th>
            <th rowspan="2" style="width:7%;">ไม่มี</th>
            <th colspan="3" style="width:24%;">ระดับคุณภาพ</th>
            <th rowspan="2" style="width:18%;">หมายเหตุ</th>
          </tr>
          <tr><th>ดี (3)</th><th>พอใช้ (2)</th><th>ปรับปรุง (1)</th></tr>
        </thead>
        <tbody>
          ${evalRowsHtml}
          <tr>
            <td colspan="4" class="r" style="padding-right:8pt;"><b>รวมคะแนนที่ได้</b></td>
            <td colspan="3" class="c"><b>${m.evalScore30} / 30 คะแนน</b></td>
            <td class="c"><b>ร้อยละ ${m.evalPct.toFixed(2)}</b></td>
          </tr>
        </tbody>
      </table>

      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-top:14pt;font-size:14.5pt;">
        <div style="line-height:1.5;">
          <b>สรุปผลการประเมิน:</b><br/>
          ${chk(m.evalVerdict === 'GOOD')} การดำเนินโครงการอยู่ในเกณฑ์ดี (22 - 30 คะแนน)<br/>
          ${chk(m.evalVerdict === 'IMPROVE')} ควรปรับปรุงโครงการ (15 - 21 คะแนน)<br/>
          ${chk(m.evalVerdict === 'STOP')} ควรยุติโครงการ (14 คะแนนลงมา)
        </div>
        <div style="text-align:center;min-width:190pt;margin-top:12pt;">
          ลงชื่อ ....................................... ผู้ประเมิน<br/>
          (${dotFill(data.projectEvaluatorName, 145, true)})
        </div>
      </div>
    </div>
    ${opts?.customFooterText ? `<div class="custom-foot">${esc(opts.customFooterText)}</div>` : ''}
  </div>`;

  return `<!DOCTYPE html>
<html lang="th" ${wordNs}>
<head>
  <meta charset="utf-8" />
  <title>รายงานผลการดำเนินโครงการ - ${esc(data.projectName || schoolFull)}</title>
  <style>
    ${forWord ? '' : OFFICIAL_TH_SARABUN_FONT_CSS}
    @page { size: A4 portrait; margin: 0; }
    @page WordSection1 { size: 595.3pt 841.9pt; margin: 1.4cm 1.5cm; }
    div.WordSection1 { page: WordSection1; }
    * { box-sizing: border-box; }
    body {
      font-family: "TH Sarabun New", "TH SarabunPSK", sans-serif;
      font-size: 16pt;
      line-height: 1.32;
      color: #000000;
      margin: 0;
      padding: ${forWord ? '0' : '14px'};
      background: ${forWord ? '#ffffff' : '#cbd5e1'};
    }
    .a4-page {
      width: ${forWord ? '100%' : '210mm'};
      min-height: ${forWord ? 'auto' : '297mm'};
      height: ${forWord ? 'auto' : '297mm'};
      margin: 0 auto 16px;
      padding: 13mm 16mm 12mm 18mm;
      background: #ffffff;
      box-shadow: ${forWord ? 'none' : '0 10px 30px rgba(15,23,42,0.22)'};
      page-break-after: always;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .a4-page:last-child { page-break-after: auto; }
    .compact-page { padding: 10mm 14mm 10mm 16mm; font-size: 14.5pt; line-height: 1.24; }
    .page-num-top { text-align: right; font-size: 14pt; color: #1e293b; margin-bottom: 2pt; }
    .sec-center-title { text-align: center; font-size: 20pt; font-weight: 700; margin-bottom: 8pt; }
    .dot {
      display: inline-block;
      border-bottom: 0.9pt dotted #000000;
      padding: 0 5pt;
      line-height: 1.05;
      font-weight: 600;
    }
    .chk-box {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 11.5pt;
      height: 11.5pt;
      border: 0.9pt solid #000;
      font-size: 9.5pt;
      line-height: 1;
      vertical-align: middle;
      margin-right: 2pt;
    }
    /* Cover */
    .cover-h1 { font-size: 24pt; font-weight: 700; margin-bottom: 10pt; }
    .cover-proj-line {
      font-size: 20pt; font-weight: 700; min-height: 28pt;
      border-bottom: 1.1pt dotted #000; width: 88%; margin: 0 auto 8pt; padding-bottom: 2pt;
    }
    .cover-term-line { font-size: 17.5pt; margin-bottom: 16pt; }
    .cover-photo-wrap {
      width: 105mm; height: 76mm; margin: 12pt auto 20pt;
      display: flex; align-items: center; justify-content: center;
    }
    .cover-photo-img { max-width: 100%; max-height: 100%; object-fit: contain; border-radius: 6pt; border: 1pt solid #cbd5e1; }
    .cover-photo-empty {
      width: 100%; height: 100%; border: 1.2pt dashed #94a3b8; border-radius: 8pt;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
    }
    .cover-org-block { font-size: 17.5pt; line-height: 1.65; margin-top: 12pt; }
    /* Preface & TOC */
    .thai-para { text-indent: 32pt; text-align: justify; margin: 0; line-height: 1.48; }
    .toc-tbl { width: 100%; border-collapse: collapse; margin-top: 6pt; font-size: 16pt; }
    .toc-tbl th { border-bottom: 1.1pt solid #000; padding-bottom: 4pt; font-weight: 700; }
    .toc-tbl td { padding: 3.5pt 2pt; }
    .sig-right { text-align: center; width: 220pt; margin-left: auto; line-height: 1.42; }
    /* Memo */
    .memo-top { display: flex; align-items: center; justify-content: center; position: relative; margin-bottom: 8pt; }
    .memo-garuda { position: absolute; left: 0; top: -4pt; }
    .garuda-img { width: 52px; height: 52px; object-fit: contain; }
    .memo-heading { font-size: 24pt; font-weight: 700; }
    .memo-meta { font-size: 16pt; line-height: 1.45; margin-top: 6pt; }
    .memo-subject { border-bottom: 1pt solid #000; padding-bottom: 4pt; margin-bottom: 8pt; }
    .memo-body { font-size: 16pt; line-height: 1.42; }
    .approval-tbl { width: 100%; border-collapse: collapse; margin-top: 18pt; table-layout: fixed; }
    .approval-tbl th, .approval-tbl td { border: 0.9pt solid #000; padding: 6pt 5pt; font-size: 13.5pt; vertical-align: top; text-align: center; }
    .approval-tbl th { font-weight: 700; background: #fff; }
    .comment-lines { min-height: 36pt; line-height: 1.35; text-align: center; }
    .app-sig { margin-top: 10pt; line-height: 1.35; }
    /* Header with school logo */
    .hdr-with-logo { display: flex; align-items: center; justify-content: space-between; margin-bottom: 5pt; }
    .logo-slot { width: 54px; height: 54px; display: flex; align-items: center; justify-content: center; }
    .school-logo-img { max-width: 52px; max-height: 52px; object-fit: contain; }
    .logo-placeholder {
      width: 50px; height: 50px; border: 0.9pt dashed #64748b; border-radius: 999px;
      font-size: 9pt; color: #64748b; display: flex; align-items: center; justify-content: center; text-align: center;
    }
    .hdr-center { flex: 1; text-align: center; line-height: 1.25; }
    .hdr-school { font-size: 16pt; font-weight: 700; }
    .hdr-title { font-size: 17pt; font-weight: 700; }
    .hdr-sub { font-size: 15pt; font-weight: 700; }
    /* Form 13 */
    .f13-meta { font-size: 13.5pt; line-height: 1.32; margin-bottom: 4pt; }
    .f13-intro { font-size: 13.5pt; border-top: 0.8pt solid #000; padding-top: 3pt; margin-bottom: 3pt; }
    .f13-list { font-size: 13.2pt; line-height: 1.26; }
    .f13-list > div { margin-bottom: 2.5pt; }
    .f13-opt { padding-left: 14pt; display: block; }
    /* Content Page 3 */
    .content-p3 { padding: 8mm 14mm 8mm 15mm; font-size: 13pt; line-height: 1.18; }
    .content-p3 .hdr-with-logo { margin-bottom: 2pt; }
    .content-p3 .logo-slot { width: 44px; height: 44px; }
    .content-p3 .logo-placeholder { width: 42px; height: 42px; font-size: 8pt; }
    .content-p3 .school-logo-img { max-width: 42px; max-height: 42px; }
    .content-p3 .hdr-title { font-size: 15.5pt; line-height: 1.18; }
    .content-p3 .hdr-sub { font-size: 13.8pt; line-height: 1.18; }
    .content-p3 .c-sec { margin-bottom: 2.5pt; }
    .content-p3 .c-h { font-size: 14pt; line-height: 1.18; }
    .content-p3 .c-body { font-size: 13pt; line-height: 1.17; }
    .content-p3 .c-list { padding-left: 14pt; font-size: 13pt; line-height: 1.16; }
    .content-p3 .budget-mini-tbl { width: 76%; margin: 1pt 0 1pt 16pt; font-size: 13pt; }
    .content-p3 .budget-mini-tbl td { padding: 0.5pt 4pt; line-height: 1.15; }
    .content-p3 table.gov-tbl { font-size: 12.8pt; }
    .content-p3 table.gov-tbl th, .content-p3 table.gov-tbl td { padding: 1.5pt 4pt; line-height: 1.15; }
    .c-sec { margin-bottom: 5pt; }
    .c-h { font-size: 15pt; font-weight: 700; }
    .c-body { font-size: 14pt; line-height: 1.3; }
    .indent-p { text-indent: 24pt; text-align: justify; }
    .c-list { padding-left: 16pt; font-size: 14pt; line-height: 1.28; }
    .budget-mini-tbl { width: 78%; margin: 2pt 0 2pt 18pt; border-collapse: collapse; font-size: 14pt; }
    .budget-mini-tbl td { padding: 1pt 4pt; }
    /* Standard Government Tables */
    table.gov-tbl { width: 100%; border-collapse: collapse; margin-top: 3pt; font-size: 13.5pt; }
    table.gov-tbl th, table.gov-tbl td { border: 0.8pt solid #000; padding: 2.5pt 4pt; vertical-align: middle; }
    table.gov-tbl thead th { font-weight: 700; text-align: center; background: #f8fafc; }
    table.tight-tbl th, table.tight-tbl td { padding: 1.8pt 3.5pt; font-size: 12.8pt; line-height: 1.18; }
    .grp-tr td { background: #f8fafc; }
    .c { text-align: center; } .l { text-align: left; } .r { text-align: right; }
    /* Appendix 2x2 Photos */
    .photo-grid-2x2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10pt; margin-top: 6pt; }
    .photo-card { border: 0.9pt solid #000; padding: 7pt; text-align: center; }
    .photo-frame {
      height: 58mm; border: 0.8pt dashed #94a3b8; display: flex; align-items: center; justify-content: center;
      overflow: hidden; background: #fafafa;
    }
    .photo-frame img { width: 100%; height: 100%; object-fit: cover; }
    .photo-empty-lbl { font-size: 13pt; color: #64748b; }
    .photo-cap { margin-top: 5pt; font-size: 13.5pt; line-height: 1.25; }
    .photo-cap-val { font-weight: 600; color: #0f172a; }
    .appendix-note-box {
      border: 0.9pt solid #000; padding: 8pt 12pt; margin-top: 14pt; font-size: 14pt; line-height: 1.38;
    }
    /* Two-column signatures */
    .two-col-sign { display: grid; grid-template-columns: 1fr 1fr; gap: 18pt; text-align: center; font-size: 14.5pt; line-height: 1.4; }
    .custom-foot { font-size: 10.5pt; color: #64748b; border-top: 0.5pt solid #cbd5e1; padding-top: 2pt; text-align: right; }
    @media print {
      body { background: #ffffff !important; padding: 0 !important; }
      .a4-page { margin: 0 !important; box-shadow: none !important; }
    }
  </style>
</head>
<body data-orientation="portrait">
  <div class="${forWord ? 'WordSection1' : ''}">
    ${pageCover}
    ${pagePreface}
    ${pageToc}
    ${pageMemo}
    ${pageForm13}
    ${pageContent}
    ${pageEvalPart2}
    ${pageEvalSummaryTables}
    ${pageAppendixAll}
    ${pageSummary45}
    ${pageSupervision65}
    ${pageProgress}
    ${pageEval30}
  </div>
</body>
</html>`;
}
