import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

export interface GeneratedPdfResult {
  blob: Blob;
  file: File;
  pageCount: number;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const safeName = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Converts every `.a4-page` section inside a rendered preview iframe into a crisp,
 * exact-dimension A4 PDF (`application/pdf`) preserving Thai Sarabun typography and
 * zero page-shift alignment across Portrait & Landscape modes.
 */
export async function generateA4PdfFromIframe(
  iframe: HTMLIFrameElement,
  filename: string,
  onProgress?: (current: number, total: number) => void
): Promise<GeneratedPdfResult> {
  const doc = iframe.contentDocument;
  if (!doc || !doc.body) {
    throw new Error('ยังไม่พร้อมสร้างไฟล์ PDF กรุณารอเอกสารโหลดสักครู่');
  }

  // Wait for Thai Sarabun webfont to finish loading inside the iframe
  try {
    if (doc.fonts && doc.fonts.ready) {
      await Promise.race([
        doc.fonts.ready,
        new Promise((resolve) => window.setTimeout(resolve, 2500)),
      ]);
    }
  } catch {
    // Fallback gracefully to system Thai sans-serif
  }

  const pageEls = Array.from(doc.querySelectorAll<HTMLElement>('.a4-page'));
  const targets = pageEls.length > 0 ? pageEls : [doc.body];

  const rawOrientation =
    targets[0]?.getAttribute('data-orientation') ||
    doc.body.getAttribute('data-orientation') ||
    'portrait';
  const orientation: 'landscape' | 'portrait' =
    rawOrientation === 'landscape' ? 'landscape' : 'portrait';

  const pageWidthMm = orientation === 'landscape' ? 297 : 210;
  const pageHeightMm = orientation === 'landscape' ? 210 : 297;

  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  for (let i = 0; i < targets.length; i += 1) {
    onProgress?.(i + 1, targets.length);
    const el = targets[i];

    const canvas = await html2canvas(el, {
      scale: 2,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#ffffff',
      logging: false,
      width: el.scrollWidth,
      height: el.scrollHeight,
      windowWidth: el.scrollWidth,
      windowHeight: el.scrollHeight,
      onclone: (clonedDoc) => {
        // Use clean system Thai sans with kerning/ligatures disabled in html2canvas so Canvas2D never overlaps Thai word boundaries
        const isSchoolCard = Boolean(clonedDoc.querySelector('.school-report-a4'));
        const isTimetableLandscape = Boolean(clonedDoc.querySelector('.timetable-a4-landscape'));
        const isSavingsLandscape = Boolean(clonedDoc.querySelector('.savings-a4-landscape'));
        const fixStyle = clonedDoc.createElement('style');
        fixStyle.textContent = isSchoolCard
          ? `
          html, body, .a4-page, table, th, td, div, span, p {
            font-family: "Sukhumvit Set", "Thonburi", "Noto Sans Thai", -apple-system, sans-serif !important;
            font-kerning: none !important;
            font-variant-ligatures: none !important;
          }
          .a4-page {
            padding: 6mm 10mm 9mm 10mm !important;
            font-size: 13pt !important;
          }
          .doc-title {
            font-size: 16pt !important;
          }
          .small {
            font-size: 11.5pt !important;
          }
          .tiny {
            font-size: 10pt !important;
          }
          th, td {
            font-size: 10.5pt !important;
            padding-top: 2px !important;
            padding-bottom: 3px !important;
            line-height: 1.22 !important;
            vertical-align: middle !important;
          }
          .sig-table td {
            font-size: 11pt !important;
            padding-top: 2px !important;
            padding-bottom: 3px !important;
            line-height: 1.28 !important;
          }
        `
          : isTimetableLandscape
          ? `
          html, body, .a4-page, table, th, td, div, span, p {
            font-family: "Sukhumvit Set", "Thonburi", "Noto Sans Thai", -apple-system, sans-serif !important;
            font-kerning: none !important;
            font-variant-ligatures: none !important;
          }
          .a4-page {
            padding: 6mm 8mm 8mm 8mm !important;
          }
          .doc-title { font-size: 16pt !important; }
          .doc-school { font-size: 13pt !important; }
          .doc-meta { font-size: 11.5pt !important; }
          table.tt-grid thead th { font-size: 11pt !important; }
          .time-sub { font-size: 9pt !important; }
          .day-col { font-size: 11pt !important; }
          .lunch-col { font-size: 10pt !important; }
          .subj-name { font-size: 10.5pt !important; }
          .subj-meta { font-size: 9.5pt !important; }
          .subj-room { font-size: 9pt !important; }
          .span-tag { font-size: 8.5pt !important; }
          table.sig-table td { font-size: 11pt !important; }
        `
          : isSavingsLandscape
          ? `
          html, body, .a4-page, table, th, td, div, span, p {
            font-family: "Sukhumvit Set", "Thonburi", "Noto Sans Thai", -apple-system, sans-serif !important;
            font-kerning: none !important;
            font-variant-ligatures: none !important;
          }
          .a4-page { padding: 5mm 6mm 7mm 6mm !important; }
          .hdr-title { font-size: 14pt !important; }
          .hdr-sub { font-size: 11.5pt !important; }
          .hdr-meta { font-size: 10.5pt !important; }
          table.sav-grid th, table.sav-grid td { font-size: 8.5pt !important; padding: 2pt 1.5pt 4pt 1.5pt !important; line-height: 1.35 !important; vertical-align: middle !important; }
          .day-th { font-size: 7.5pt !important; }
          .day-td { font-size: 7.5pt !important; }
          table.sig-table td { font-size: 10pt !important; }
        `
          : `
          html, body, .a4-page, table, th, td, div, span, p {
            font-family: "Sukhumvit Set", "Thonburi", "Noto Sans Thai", -apple-system, sans-serif !important;
            font-kerning: none !important;
            font-variant-ligatures: none !important;
          }
          th, td {
            padding-top: 2px !important;
            padding-bottom: 6px !important;
            line-height: 1.3 !important;
            vertical-align: middle !important;
          }
          .c5s th, .c5s td {
            padding-top: 2px !important;
            padding-bottom: 5px !important;
          }
          .c5t th, .c5t td {
            padding-top: 1.5px !important;
            padding-bottom: 4px !important;
          }
        `;
        clonedDoc.head.appendChild(fixStyle);
      },
    });

    if (i > 0) {
      pdf.addPage('a4', orientation);
    }

    const imgData = canvas.toDataURL('image/jpeg', 0.94);
    const ratio = canvas.width / Math.max(1, canvas.height);

    // Fit cleanly inside exact A4 frame with zero clipping or stretching
    let drawW = pageWidthMm;
    let drawH = drawW / ratio;
    if (drawH > pageHeightMm) {
      drawH = pageHeightMm;
      drawW = drawH * ratio;
    }
    const offsetX = Math.max(0, (pageWidthMm - drawW) / 2);
    const offsetY = 0;

    pdf.addImage(imgData, 'JPEG', offsetX, offsetY, drawW, drawH, undefined, 'FAST');
  }

  const safeName = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  const blob = pdf.output('blob');
  const file = new File([blob], safeName, { type: 'application/pdf' });
  return { blob, file, pageCount: targets.length };
}

/**
 * Generates an A4 PDF directly from raw HTML string (via a temporary offscreen iframe)
 * so teachers can 1-click download `.pdf` straight from the Hub or Download Card.
 */
export async function generateA4PdfFromHtmlString(
  html: string,
  filename: string,
  onProgress?: (current: number, total: number) => void
): Promise<GeneratedPdfResult> {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = '1280px';
  iframe.style.height = '900px';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => resolve(), 3500);
      iframe.onload = () => {
        window.clearTimeout(timeout);
        window.setTimeout(resolve, 180);
      };
      iframe.onerror = () => {
        window.clearTimeout(timeout);
        reject(new Error('โหลดหน้ากระดาษสำหรับสร้าง PDF ไม่สำเร็จ'));
      };
      iframe.srcdoc = html;
    });

    return await generateA4PdfFromIframe(iframe, filename, onProgress);
  } finally {
    iframe.remove();
  }
}

export function buildSocialShareUrls(shareUrl: string, title: string, summary: string) {
  const encUrl = encodeURIComponent(shareUrl);
  const fullText = `${title} — ${summary}`;
  const encText = encodeURIComponent(fullText);
  const encSubject = encodeURIComponent(`[KRUPOCK.COM] ${title}`);
  const encBody = encodeURIComponent(`${fullText}\n\nเปิดดูหรือดาวน์โหลดไฟล์ PDF/Word ได้ที่:\n${shareUrl}`);

  return {
    line: `https://social-plugins.line.me/lineit/share?url=${encUrl}&text=${encText}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encUrl}&quote=${encText}`,
    x: `https://twitter.com/intent/tweet?url=${encUrl}&text=${encText}`,
    email: `mailto:?subject=${encSubject}&body=${encBody}`,
  };
}
